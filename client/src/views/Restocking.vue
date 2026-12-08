<template>
  <div class="restocking">
    <div class="page-header">
      <h2>{{ t('restocking.title') }}</h2>
      <p>{{ t('restocking.description') }}</p>
    </div>

    <div v-if="loading" class="loading">{{ t('common.loading') }}</div>
    <div v-else-if="error" class="error">{{ error }}</div>
    <div v-else>
      <div v-if="successOrder" class="success-banner" role="status">
        <div>
          <strong>{{ t('restocking.success.title') }}</strong>
          <span class="success-detail">
            {{ t('restocking.success.detail', {
              orderNumber: successOrder.order_number,
              total: money(successOrder.total_cost),
              days: successOrder.lead_time_days
            }) }}
          </span>
        </div>
        <router-link to="/orders" class="success-link">{{ t('restocking.success.viewOrders') }}</router-link>
      </div>

      <div class="card budget-card">
        <div class="card-header">
          <h3 class="card-title">{{ t('restocking.budget.title') }}</h3>
          <div class="budget-value">{{ money(budget) }}</div>
        </div>
        <input
          v-model.number="budget"
          type="range"
          class="budget-slider"
          min="0"
          :max="maxBudget"
          step="500"
          :aria-label="t('restocking.budget.label')"
        />
        <div class="slider-labels">
          <span>{{ t('restocking.budget.min') }}: {{ money(0) }}</span>
          <span>{{ t('restocking.budget.max') }}: {{ money(maxBudget) }}</span>
        </div>
      </div>

      <div class="stats-grid restock-stats">
        <div class="stat-card">
          <div class="stat-label">{{ t('restocking.summary.budget') }}</div>
          <div class="stat-value">{{ money(budget) }}</div>
        </div>
        <div class="stat-card info">
          <div class="stat-label">{{ t('restocking.summary.orderTotal') }}</div>
          <div class="stat-value">{{ money(allocation.totalCost) }}</div>
        </div>
        <div class="stat-card success">
          <div class="stat-label">{{ t('restocking.summary.remaining') }}</div>
          <div class="stat-value">{{ money(allocation.remaining) }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">{{ t('restocking.summary.itemsToRestock') }}</div>
          <div class="stat-value">{{ allocation.itemCount }}</div>
        </div>
        <div class="stat-card warning">
          <div class="stat-label">{{ t('restocking.summary.leadTime') }}</div>
          <div class="stat-value">
            {{ allocation.itemCount > 0 ? t('restocking.summary.days', { count: allocation.leadTimeDays }) : '-' }}
          </div>
          <div v-if="expectedDelivery" class="stat-sub">
            {{ t('restocking.summary.expectedBy', { date: expectedDelivery }) }}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">{{ t('restocking.table.title') }} ({{ allocation.lines.length }})</h3>
          <button
            type="button"
            class="place-order-btn"
            :disabled="allocation.itemCount === 0 || submitting"
            @click="placeOrder"
          >
            {{ submitting ? t('restocking.submitting') : t('restocking.placeOrder') }}
          </button>
        </div>
        <div v-if="submitError" class="error submit-error" role="alert">{{ submitError }}</div>
        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th>{{ t('restocking.table.include') }}</th>
                <th>{{ t('restocking.table.priority') }}</th>
                <th>{{ t('restocking.table.sku') }}</th>
                <th>{{ t('restocking.table.item') }}</th>
                <th>{{ t('restocking.table.trend') }}</th>
                <th>{{ t('restocking.table.needed') }}</th>
                <th>{{ t('restocking.table.recommended') }}</th>
                <th>{{ t('restocking.table.unitCost') }}</th>
                <th>{{ t('restocking.table.lineTotal') }}</th>
                <th>{{ t('restocking.table.leadTime') }}</th>
                <th>{{ t('restocking.table.status') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="line in allocation.lines" :key="line.item_sku">
                <td>
                  <input
                    type="checkbox"
                    :checked="line.status !== 'excluded' && line.status !== 'covered'"
                    :disabled="line.status === 'covered'"
                    :aria-label="t('restocking.table.includeItem', { sku: line.item_sku })"
                    @change="toggleExcluded(line.item_sku)"
                  />
                </td>
                <td>{{ line.priority }}</td>
                <td class="sku-cell"><strong>{{ line.item_sku }}</strong></td>
                <td>{{ translateProductName(line.item_name) }}</td>
                <td>
                  <span :class="['badge', line.trend]">{{ t(`trends.${line.trend}`) }}</span>
                </td>
                <td>
                  {{ line.needed_quantity }}
                  <div class="secondary">
                    {{ t('restocking.table.onHand', { count: line.quantity_on_hand }) }}
                    / {{ t('restocking.table.onOrder', { count: line.quantity_on_order }) }}
                  </div>
                </td>
                <td><strong>{{ line.quantity }}</strong></td>
                <td>{{ moneyDecimals(line.unit_cost) }}</td>
                <td>{{ money(line.lineTotal) }}</td>
                <td>{{ line.lead_time_days }}</td>
                <td>
                  <span :class="['badge', statusClass[line.status]]">
                    {{ t(`restocking.status.${line.status}`) }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, computed, watch, onMounted } from 'vue'
import { api } from '../api'
import { useI18n } from '../composables/useI18n'
import { formatCurrency, formatCurrencyWithDecimals } from '../utils/currency'
import { allocateBudget, totalNeededCost, RESTOCK_STATUS } from '../utils/restock'

// Note: the global filter bar (period/warehouse/category/status) intentionally does not
// apply here. Restock candidates have no warehouse/category/month dimension.
export default {
  name: 'Restocking',
  setup() {
    const { t, currentCurrency, currentLocale, translateProductName } = useI18n()

    const loading = ref(true)
    const error = ref(null)
    const candidates = ref([])
    const budget = ref(0)
    // Replaced (not mutated) on toggle so the allocation computed re-runs.
    const excludedSkus = ref(new Set())
    const submitting = ref(false)
    const submitError = ref(null)
    const successOrder = ref(null)

    const statusClass = {
      [RESTOCK_STATUS.FULL]: 'success',
      [RESTOCK_STATUS.PARTIAL]: 'warning',
      [RESTOCK_STATUS.UNFUNDED]: 'danger',
      [RESTOCK_STATUS.EXCLUDED]: 'neutral',
      [RESTOCK_STATUS.COVERED]: 'info'
    }

    const money = (amount) => formatCurrency(amount, currentCurrency.value)
    const moneyDecimals = (amount) => formatCurrencyWithDecimals(amount, currentCurrency.value, 2)

    // Slider max is the cost of funding every recommendation, rounded up to $1,000.
    const maxBudget = computed(() =>
      Math.max(1000, Math.ceil(totalNeededCost(candidates.value) / 1000) * 1000)
    )

    const allocation = computed(() =>
      allocateBudget(candidates.value, budget.value, excludedSkus.value)
    )

    // Today + lead time; shown only when something is selected.
    const expectedDelivery = computed(() => {
      if (allocation.value.itemCount === 0) return null
      const date = new Date()
      date.setDate(date.getDate() + allocation.value.leadTimeDays)
      if (isNaN(date.getTime())) return null
      return date.toLocaleDateString(currentLocale.value === 'ja' ? 'ja-JP' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    })

    // After an order is placed candidates shrink, so keep the budget within the new max.
    watch(maxBudget, (max) => {
      if (budget.value > max) budget.value = max
    })

    const toggleExcluded = (sku) => {
      const next = new Set(excludedSkus.value)
      if (next.has(sku)) next.delete(sku)
      else next.add(sku)
      excludedSkus.value = next
    }

    // Best-effort refresh after an order attempt. A failure here is shown inline rather
    // than through `error`, which would replace the whole page and hide the success
    // banner of an order that was in fact placed. The budget is kept (not reset to the
    // default) so the slider does not jump; the maxBudget watch clamps it if needed.
    const refreshCandidates = async () => {
      try {
        candidates.value = await api.getRestockCandidates()
      } catch (err) {
        submitError.value = t('restocking.refreshError')
      }
    }

    const placeOrder = async () => {
      if (submitting.value || allocation.value.itemCount === 0) return
      submitting.value = true
      submitError.value = null
      try {
        const items = allocation.value.lines
          .filter((line) => line.quantity > 0)
          .map((line) => ({ item_sku: line.item_sku, quantity: line.quantity }))
        successOrder.value = await api.createRestockOrder({ budget: budget.value, items })
        excludedSkus.value = new Set()
      } catch (err) {
        successOrder.value = null
        submitError.value = err.response?.data?.detail || t('restocking.submitError')
      }
      // Refresh after success (needs shrink by the units now on order) and after a
      // rejection too (e.g. another tab ordered first), so the page catches up with the
      // server. Stay in the submitting state until then to block a stale re-submit.
      await refreshCandidates()
      submitting.value = false
    }

    onMounted(async () => {
      try {
        candidates.value = await api.getRestockCandidates()
        // Default to half the max (nearest $1,000) so the first view is a partial recommendation.
        budget.value = Math.round(maxBudget.value / 2 / 1000) * 1000
      } catch (err) {
        error.value = t('restocking.loadError') + ': ' + err.message
      } finally {
        loading.value = false
      }
    })

    return {
      t,
      translateProductName,
      loading,
      error,
      budget,
      maxBudget,
      allocation,
      expectedDelivery,
      statusClass,
      submitting,
      submitError,
      successOrder,
      money,
      moneyDecimals,
      toggleExcluded,
      placeOrder
    }
  }
}
</script>

<style scoped>
.budget-card {
  margin-bottom: 1.5rem;
}

.budget-value {
  font-size: 1.75rem;
  font-weight: 700;
  color: #0f172a;
  letter-spacing: -0.025em;
}

.budget-slider {
  width: 100%;
  accent-color: #2563eb;
}

.slider-labels {
  display: flex;
  justify-content: space-between;
  margin-top: 0.5rem;
  font-size: 0.813rem;
  color: #64748b;
}

/* Five summary cards: a narrower minimum than the global 280px keeps them on one row
   on desktop instead of wrapping 4 + 1; they still wrap on smaller screens. */
.restock-stats {
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
}

.sku-cell {
  white-space: nowrap;
}

.stat-sub {
  margin-top: 0.375rem;
  font-size: 0.813rem;
  color: #64748b;
}

.secondary {
  font-size: 0.75rem;
  color: #64748b;
}

.badge.neutral {
  background: #e2e8f0;
  color: #475569;
}

.place-order-btn {
  padding: 0.5rem 1.25rem;
  border: none;
  border-radius: 8px;
  background: #0f172a;
  color: white;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.place-order-btn:hover:not(:disabled) {
  background: #1e293b;
}

.place-order-btn:disabled {
  background: #cbd5e1;
  color: #64748b;
  cursor: not-allowed;
}

.submit-error {
  margin-bottom: 1rem;
}

.success-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1.5rem;
  padding: 1rem 1.25rem;
  border-radius: 10px;
  border: 1px solid #a7f3d0;
  background: #d1fae5;
  color: #065f46;
}

.success-detail {
  margin-left: 0.5rem;
}

.success-link {
  color: #065f46;
  font-weight: 600;
  text-decoration: underline;
  white-space: nowrap;
}
</style>
