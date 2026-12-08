#!/usr/bin/env node
/**
 * audit-ui.mjs — dependency-free UI consistency audit for Vue 3 apps.
 *
 * Run it before the redesign (baseline) and after (to prove the result):
 *   node audit-ui.mjs [srcDir] [--json] [--out <file>]
 *
 * srcDir defaults to the first of ./src, ./client/src, ./frontend/src, ./web/src, ./app/src
 * that contains App.vue or main.(js|ts).
 *
 * Reports: current layout (top nav vs sidebar shell), routes, color/spacing/type/radius/shadow
 * literals, z-index usage, sticky/fixed offsets coupled to a header height, breakpoints,
 * emojis in templates. Always exits 0 — it is a measurement, not a gate.
 */
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs'
import { join, relative, basename, extname, resolve } from 'node:path'

// ---------- CLI ----------
const args = process.argv.slice(2)
const flag = (name) => args.includes(name)
const option = (name) => {
  const i = args.indexOf(name)
  return i !== -1 ? args[i + 1] : undefined
}
const positional = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out')

const detectSrc = () => {
  const candidates = ['src', 'client/src', 'frontend/src', 'web/src', 'app/src']
  for (const c of candidates) {
    const dir = resolve(c)
    if (!existsSync(dir)) continue
    const entries = readdirSync(dir)
    if (entries.includes('App.vue') || entries.some((f) => /^main\.(js|ts)$/.test(f))) return dir
  }
  return null
}

const srcDir = positional[0] ? resolve(positional[0]) : detectSrc()
if (!srcDir || !existsSync(srcDir)) {
  console.error('audit-ui: could not find a Vue src directory. Pass it explicitly: node audit-ui.mjs <srcDir>')
  process.exit(0)
}

// ---------- File discovery ----------
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.git', 'coverage', '.vite'])
const STYLE_EXT = new Set(['.css', '.scss', '.less'])
const SCRIPT_EXT = new Set(['.js', '.ts', '.mjs'])
const SCANNED_EXT = new Set(['.vue', ...STYLE_EXT, ...SCRIPT_EXT])

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const full = join(dir, name)
    let st
    try {
      st = statSync(full)
    } catch {
      continue // broken symlink or unreadable entry — skip, don't abort the audit
    }
    if (st.isDirectory()) walk(full, out)
    else if (SCANNED_EXT.has(extname(name))) out.push(full)
  }
  return out
}

const files = walk(srcDir)
const rel = (f) => relative(srcDir, f)

// ---------- Helpers ----------
const lineAt = (text, index) => text.slice(0, index).split('\n').length

// Replace comments with whitespace of equal shape so line numbers stay correct.
const blankOut = (m) => m.replace(/[^\n]/g, ' ')
const stripCssComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, blankOut)
const stripHtmlComments = (html) => html.replace(/<!--[\s\S]*?-->/g, blankOut)

// Extract <style>, <template>, <script> blocks from an SFC with their starting line.
const sfcBlocks = (text, tag) => {
  const re = new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g')
  const blocks = []
  let m
  while ((m = re.exec(text))) {
    const contentStart = m.index + m[0].indexOf('>') + 1
    blocks.push({ content: m[2], startLine: lineAt(text, contentStart), attrs: m[1] || '' })
  }
  return blocks
}

// Spacing scale from tokens.css, in px.
const SPACING_SCALE_PX = new Set([0, 1, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64])
const SPACING_PROP = /^(padding|margin)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$|^(gap|row-gap|column-gap)$/
const LENGTH_ALL = /(-?\d*\.?\d+)(px|rem|em)\b/g
const HAS_LENGTH = /(\d*\.?\d+)(px|rem|em)\b/
const HEX = /#[0-9a-fA-F]{3,8}\b/g
const FUNC_COLOR = /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\(/g
// Named colors only count in color-bearing properties (so `white-space` etc. never match).
const COLOR_PROP = /color|background|border(?!-(radius|width|style|collapse|spacing))|outline(?!-(offset|width|style))|fill|stroke|shadow/
const NAMED_COLOR = /\b(white|black|red|green|blue|gray|grey|orange|yellow|purple|pink|navy|teal|silver|maroon|olive|lime|aqua|fuchsia|brown|gold|indigo|violet|crimson|tomato|coral|salmon|slategray|slategrey|lightgray|lightgrey|darkgray|darkgrey|whitesmoke|gainsboro)\b/gi
// Emoji proper: default-emoji-presentation characters, or any pictograph forced to emoji
// presentation with VS16. Plain symbols like ©, ™, ↗ or ☰ are not flagged.
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u
// Selectors that usually style the page frame (used to spot hand-made chrome offsets).
const FRAME_TOKEN = /^(main|body|app|layout)$|^(main|app|page|site)-(content|main|body|wrapper|container|layout)$|^(content|main)-(area|wrapper|container)$/i

const toPx = (num, unit) => (unit === 'px' ? num : num * 16)

// ---------- Accumulators ----------
const report = {
  srcDir,
  layout: { kind: 'unknown', evidence: [] },
  entry: null,
  routes: [],
  tokenRefs: 0,
  colorLiterals: [],          // { file, line, value, prop }
  offScaleSpacing: [],        // { file, line, prop, value, px }
  fontSizes: new Map(),       // value -> count
  radii: new Map(),
  shadows: new Map(),
  zIndex: [],                 // { file, line, value, selector }
  chromeOffsets: [],          // { file, line, selector, detail }
  positioned: [],             // { file, line, selector, position, top, zIndex }
  mediaQueries: new Map(),    // prelude -> count
  emojis: [],                 // { file, line, text }
  inlineStyles: 0,
  templateColorLiterals: 0,   // fill="#..." etc. — usually chart colors
  navCandidates: [],          // { file, routerLinks, hasNav, hasHeader, hasAside }
  perFile: new Map()          // file -> { literals, offScale }
}

const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1)
const fileStat = (file) => {
  if (!report.perFile.has(file)) report.perFile.set(file, { literals: 0, offScale: 0 })
  return report.perFile.get(file)
}

// ---------- CSS analysis ----------
// One declaration, attributed to the rule (frame) that owns it.
const analyzeDecl = (file, frame, text, line) => {
  const m = /^(--[\w-]+|[a-zA-Z-]+)\s*:\s*([\s\S]+)$/.exec(text)
  if (!m) return // nested selector fragments, @include, $vars, etc.
  const prop = m[1].toLowerCase()
  // Normalize whitespace and drop !important so `z-index: 10 !important` is still a literal.
  const value = m[2].replace(/\s+/g, ' ').replace(/\s*!important\s*$/i, '').trim()
  const selector = frame.selector
  frame.decls[prop] = { value, line }

  // Custom property definitions ARE the token layer — never count them as literals.
  if (prop.startsWith('--')) return

  const literals = [...(value.match(HEX) || []), ...(value.match(FUNC_COLOR) || []).map((f) => f + '…)')]
  if (COLOR_PROP.test(prop) && !value.includes('url(')) literals.push(...(value.match(NAMED_COLOR) || []))
  for (const v of literals) {
    report.colorLiterals.push({ file, line, value: v.toLowerCase(), prop })
    fileStat(file).literals++
  }

  if (SPACING_PROP.test(prop)) {
    for (const l of value.matchAll(LENGTH_ALL)) {
      const px = Math.round(Math.abs(toPx(parseFloat(l[1]), l[2])) * 100) / 100
      if (!SPACING_SCALE_PX.has(Math.round(px)) || Math.abs(px - Math.round(px)) > 0.05) {
        report.offScaleSpacing.push({ file, line, prop, value: l[0], px })
        fileStat(file).offScale++
      }
    }
  }

  if (prop === 'font-size' && !value.includes('var(')) bump(report.fontSizes, value)
  if (prop === 'border-radius' && !value.includes('var(')) bump(report.radii, value)
  if (prop === 'box-shadow' && !value.includes('var(') && value !== 'none') bump(report.shadows, value)
  if (prop === 'z-index' && /^-?\d+$/.test(value)) report.zIndex.push({ file, line, value: Number(value), selector })

  // Heights compensating for a fixed header: calc(100vh - 70px)
  if (/100d?vh\s*-\s*\d/.test(value)) {
    report.chromeOffsets.push({ file, line, selector, detail: `${prop}: ${value} (viewport minus fixed chrome)` })
  }
}

// Rule-level checks once all of a rule's declarations are known.
const finalizeRule = (file, frame) => {
  const { decls, selector } = frame
  const position = decls.position?.value
  if (position === 'sticky' || position === 'fixed') {
    const top = decls.top?.value
    report.positioned.push({
      file,
      line: decls.position.line,
      selector,
      position,
      top: top ?? '—',
      zIndex: decls['z-index']?.value ?? '—'
    })
    // A non-zero literal top on sticky/fixed chrome almost always equals a header height.
    if (top && !top.includes('var(') && /[1-9]/.test(top) && HAS_LENGTH.test(top)) {
      report.chromeOffsets.push({ file, line: decls.top.line, selector, detail: `${position}; top: ${top}` })
    }
  }

  // Page frame pushed down/right by hand to clear a fixed header or sidebar.
  const frameLike = selector.split(/[\s.#>+~,:[\]()]+/).some((t) => FRAME_TOKEN.test(t))
  if (frameLike && position !== 'fixed') {
    for (const p of ['padding-top', 'margin-top', 'padding-left', 'margin-left']) {
      const v = decls[p]?.value
      if (!v || v.includes('var(')) continue
      const m = v.match(/(\d*\.?\d+)(px|rem)/)
      if (m && toPx(parseFloat(m[1]), m[2]) >= 56) {
        report.chromeOffsets.push({ file, line: decls[p].line, selector, detail: `${p}: ${v} (possible fixed-chrome compensation)` })
      }
    }
  }
}

// Brace-depth tokenizer instead of regexes, so SCSS/native nesting, multi-line selector lists
// and declarations that follow a nested block are all attributed to the right rule.
const analyzeCss = (file, rawCss, startLine) => {
  const css = stripCssComments(rawCss)
  report.tokenRefs += (css.match(/var\(--/g) || []).length

  const lineOf = (index) => startLine - 1 + lineAt(css, index)
  const stack = [{ selector: '(root)', decls: {} }]
  let buf = ''
  let bufStart = 0
  let parens = 0
  let quote = null

  const flush = (handler) => {
    const lead = buf.length - buf.trimStart().length
    const text = buf.trim()
    const line = lineOf(bufStart + lead)
    buf = ''
    if (text) handler(text, line)
  }

  for (let i = 0; i < css.length; i++) {
    const ch = css[i]
    if (!buf) bufStart = i
    if (quote) {
      if (ch === quote && css[i - 1] !== '\\') quote = null
      buf += ch
      continue
    }
    if (ch === '"' || ch === "'") quote = ch
    else if (ch === '(') parens++
    else if (ch === ')') parens = Math.max(0, parens - 1)

    // Braces/semicolons inside url(...), strings or calc() never split.
    if (parens === 0 && !quote && (ch === '{' || ch === ';' || ch === '}')) {
      if (ch === '{') {
        let prelude = '(anonymous)'
        flush((text) => (prelude = text.replace(/\s+/g, ' ')))
        if (/^@media\b/i.test(prelude)) bump(report.mediaQueries, prelude.replace(/^@media\s*/i, ''))
        stack.push({ selector: prelude, decls: {} })
      } else if (ch === ';') {
        flush((text, line) => analyzeDecl(file, stack[stack.length - 1], text, line))
      } else {
        // A last declaration may omit its semicolon.
        flush((text, line) => analyzeDecl(file, stack[stack.length - 1], text, line))
        if (stack.length > 1) finalizeRule(file, stack.pop())
      }
      continue
    }
    buf += ch
  }
}

// ---------- Template analysis ----------
const analyzeTemplate = (file, rawTpl, startLine) => {
  const tpl = stripHtmlComments(rawTpl)
  const routerLinks = (tpl.match(/<router-link\b|<RouterLink\b/g) || []).length
  const hasNav = /<nav\b/.test(tpl)
  const hasHeader = /<header\b/.test(tpl)
  // Only an <aside> that actually holds navigation counts as a sidebar (not a filter panel).
  const hasAside =
    /<(AppSidebar|app-sidebar|AppShell|app-shell)\b/.test(tpl) ||
    /<aside\b[\s\S]*?(<nav\b|<router-link\b|<RouterLink\b)[\s\S]*?<\/aside>/.test(tpl)
  if (routerLinks >= 3 || hasNav || hasAside) report.navCandidates.push({ file, routerLinks, hasNav, hasHeader, hasAside })

  report.inlineStyles += (tpl.match(/\sstyle="/g) || []).length
  report.templateColorLiterals += (tpl.match(/(fill|stroke|stop-color|color)="#[0-9a-fA-F]{3,8}"/g) || []).length

  tpl.split('\n').forEach((text, i) => {
    if (EMOJI.test(text)) report.emojis.push({ file, line: startLine + i, text: text.trim().slice(0, 80) })
  })
}

// ---------- Script analysis ----------
const analyzeScript = (file, code) => {
  // Routes may live next to createRouter() or in a separate routes module.
  if (/createRouter\s*\(/.test(code) || /rout/i.test(basename(file))) {
    for (const m of code.matchAll(/path:\s*['"`]([^'"`]+)['"`]/g)) {
      if (!report.routes.includes(m[1])) report.routes.push(m[1])
    }
  }
  if (/^main\.(js|ts)$/.test(basename(file))) {
    const styles = [...code.matchAll(/import\s+['"]([^'"]+\.(css|scss|less))['"]/g)].map((m) => m[1])
    report.entry = { file, styleImports: styles }
  }
}

// ---------- Run ----------
for (const full of files) {
  const file = rel(full)
  const ext = extname(full)
  const text = readFileSync(full, 'utf8')
  if (ext === '.vue') {
    for (const b of sfcBlocks(text, 'style')) analyzeCss(file, b.content, b.startLine)
    // Templates can nest <template v-slot>; take the outermost block by first/last tag.
    const open = text.indexOf('<template')
    const close = text.lastIndexOf('</template>')
    if (open !== -1 && close !== -1) {
      const contentStart = text.indexOf('>', open) + 1
      analyzeTemplate(file, text.slice(contentStart, close), lineAt(text, contentStart))
    }
    for (const b of sfcBlocks(text, 'script')) analyzeScript(file, b.content)
  } else if (STYLE_EXT.has(ext)) {
    analyzeCss(file, text, 1)
  } else if (SCRIPT_EXT.has(ext)) {
    analyzeScript(file, text)
  }
}

// ---------- Layout verdict ----------
const app = report.navCandidates.find((c) => basename(c.file) === 'App.vue')
const shellUsed = report.navCandidates.some((c) => c.hasAside)
if (shellUsed) {
  report.layout.kind = 'sidebar'
  report.layout.evidence.push('an <aside>/AppSidebar/AppShell element renders the navigation')
} else if (report.navCandidates.some((c) => c.hasHeader && c.routerLinks >= 3)) {
  report.layout.kind = 'top-nav'
  const c = report.navCandidates.find((x) => x.hasHeader && x.routerLinks >= 3)
  report.layout.evidence.push(`${c.file}: <header> with ${c.routerLinks} router-links`)
} else if (app) {
  report.layout.evidence.push(`App.vue has ${app.routerLinks} router-links`)
}

// ---------- Output ----------
const distinctColors = new Map()
for (const c of report.colorLiterals) bump(distinctColors, c.value)
const sortDesc = (map) => [...map.entries()].sort((a, b) => b[1] - a[1])
const zUnique = [...new Set(report.zIndex.map((z) => z.value))].sort((a, b) => a - b)

const summary = {
  layout: report.layout.kind,
  colorLiterals: report.colorLiterals.length,
  distinctColors: distinctColors.size,
  tokenRefs: report.tokenRefs,
  offScaleSpacing: report.offScaleSpacing.length,
  distinctFontSizes: report.fontSizes.size,
  distinctRadii: report.radii.size,
  distinctShadows: report.shadows.size,
  zIndexLiterals: report.zIndex.length,
  chromeOffsets: report.chromeOffsets.length,
  mediaQueries: [...report.mediaQueries.values()].reduce((a, b) => a + b, 0),
  emojis: report.emojis.length,
  inlineStyles: report.inlineStyles,
  templateColorLiterals: report.templateColorLiterals
}

if (flag('--json')) {
  const json = JSON.stringify(
    {
      summary,
      ...report,
      fontSizes: Object.fromEntries(report.fontSizes),
      radii: Object.fromEntries(report.radii),
      shadows: Object.fromEntries(report.shadows),
      mediaQueries: Object.fromEntries(report.mediaQueries),
      perFile: Object.fromEntries(report.perFile),
      distinctColors: Object.fromEntries(distinctColors)
    },
    null,
    2
  )
  if (option('--out')) writeFileSync(option('--out'), json)
  else console.log(json)
} else {
  renderMarkdown()
}

// No process.exit() after printing: on a pipe, stdout is flushed asynchronously and exiting
// early truncates large reports (observed at 64KB with --json | consumer).
function renderMarkdown() {
const L = []
const row = (...cells) => L.push(`| ${cells.join(' | ')} |`)
L.push(`# UI audit — ${srcDir}`, '')
L.push(`**Layout:** ${report.layout.kind}${report.layout.evidence.length ? ` (${report.layout.evidence.join('; ')})` : ''}`)
L.push(`**Routes:** ${report.routes.length ? report.routes.join(', ') : 'none found'}`)
L.push(`**Entry styles:** ${report.entry ? `${report.entry.file} imports ${report.entry.styleImports.join(', ') || 'no stylesheets'}` : 'main.js/ts not found'}`)
L.push('')
L.push('## Scorecard', '')
row('Metric', 'Value', 'Target after redesign')
row('---', '---', '---')
row('Color literals in styles (custom-property definitions excluded)', `${summary.colorLiterals} (${summary.distinctColors} distinct)`, '0 outside tokens.css')
row('Token references `var(--…)`', summary.tokenRefs, 'most declarations')
row('Off-scale spacing (padding/margin/gap)', summary.offScaleSpacing, '0')
row('Distinct literal font sizes', summary.distinctFontSizes, '0 (use --text-*)')
row('Distinct literal radii', summary.distinctRadii, '0 (use --radius-*)')
row('Distinct literal shadows', summary.distinctShadows, '0 (use --shadow-*)')
row('z-index literals', `${summary.zIndexLiterals} (values: ${zUnique.join(', ') || '—'})`, '0 (use --z-*)')
row('Header-coupled offsets', summary.chromeOffsets, '0')
row('Media queries', summary.mediaQueries, '≥ 1 per layout-bearing view')
row('Emojis in templates', summary.emojis, '0')
row('Static inline `style=""`', summary.inlineStyles, 'minimal')
row('SVG/template color attributes (chart palettes)', summary.templateColorLiterals, 'informational')
L.push('')

if (report.chromeOffsets.length) {
  L.push('## Header-coupled offsets — fix these when the top nav goes away', '')
  for (const c of report.chromeOffsets) L.push(`- \`${c.file}:${c.line}\` \`${c.selector}\` → ${c.detail}`)
  L.push('')
}

if (report.positioned.length) {
  L.push('## Sticky / fixed elements', '')
  row('Location', 'Selector', 'Position', 'top', 'z-index')
  row('---', '---', '---', '---', '---')
  for (const p of report.positioned) row(`\`${p.file}:${p.line}\``, `\`${p.selector}\``, p.position, p.top, p.zIndex)
  L.push('')
}

if (report.navCandidates.length) {
  L.push('## Navigation candidates', '')
  for (const c of report.navCandidates) {
    L.push(`- \`${c.file}\`: ${c.routerLinks} router-links${c.hasNav ? ', <nav>' : ''}${c.hasHeader ? ', <header>' : ''}${c.hasAside ? ', sidebar shell' : ''}`)
  }
  L.push('')
}

const hotspots = [...report.perFile.entries()]
  .map(([file, s]) => ({ file, ...s, total: s.literals + s.offScale }))
  .filter((h) => h.total > 0)
  .sort((a, b) => b.total - a.total)
if (hotspots.length) {
  L.push('## Hotspots (restyle in this order of impact)', '')
  row('File', 'Color literals', 'Off-scale spacing')
  row('---', '---', '---')
  for (const h of hotspots.slice(0, 20)) row(`\`${h.file}\``, h.literals, h.offScale)
  L.push('')
}

if (distinctColors.size) {
  L.push('## Most-used color literals (map each to a token)', '')
  L.push(sortDesc(distinctColors).slice(0, 25).map(([c, n]) => `\`${c}\`×${n}`).join(' · '), '')
}

if (report.offScaleSpacing.length) {
  L.push('## Off-scale spacing (first 40)', '')
  for (const s of report.offScaleSpacing.slice(0, 40)) L.push(`- \`${s.file}:${s.line}\` ${s.prop}: ${s.value} (${s.px}px)`)
  L.push('')
}

const listMap = (title, map) => {
  if (!map.size) return
  L.push(`## ${title}`, '', sortDesc(map).map(([v, n]) => `\`${v}\`×${n}`).join(' · '), '')
}
listMap('Literal font sizes', report.fontSizes)
listMap('Literal radii', report.radii)
listMap('Literal shadows', report.shadows)

if (report.zIndex.length) {
  L.push('## z-index map', '')
  for (const z of [...report.zIndex].sort((a, b) => a.value - b.value)) L.push(`- ${z.value} — \`${z.file}:${z.line}\` \`${z.selector}\``)
  L.push('')
}

if (report.emojis.length) {
  L.push('## Emojis in templates', '')
  for (const e of report.emojis) L.push(`- \`${e.file}:${e.line}\` ${e.text}`)
  L.push('')
}

const out = L.join('\n')
if (option('--out')) {
  writeFileSync(option('--out'), out)
  console.log(`audit-ui: report written to ${option('--out')}`)
  console.log(JSON.stringify(summary))
} else {
  console.log(out)
}
}
