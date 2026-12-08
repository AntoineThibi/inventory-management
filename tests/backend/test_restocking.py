"""
Tests for restocking API endpoints and the demand forecast cost fields they rely on.
"""
from datetime import datetime, timedelta

import pytest

from mock_data import restock_orders


VALID_TRENDS = ["increasing", "stable", "decreasing"]
TREND_RANK = {"increasing": 0, "stable": 1, "decreasing": 2}


@pytest.fixture(autouse=True)
def reset_restock_orders():
    """Restock orders live in memory; clear them so every test starts from no orders."""
    restock_orders.clear()
    yield
    restock_orders.clear()


def get_candidate(client, sku):
    candidates = client.get("/api/restocking/candidates").json()
    return next(c for c in candidates if c["item_sku"] == sku)


class TestDemandCostFields:
    """Test suite for the unit cost and lead time fields on demand forecasts."""

    def test_demand_forecast_cost_fields_types(self, client):
        """Test that every forecast has a positive unit cost and lead time."""
        response = client.get("/api/demand")
        assert response.status_code == 200

        for forecast in response.json():
            assert isinstance(forecast["unit_cost"], (int, float))
            assert isinstance(forecast["lead_time_days"], int)
            assert forecast["unit_cost"] > 0
            assert forecast["lead_time_days"] > 0

    def test_demand_forecast_cost_matches_inventory(self, client):
        """Test that forecast SKUs also stocked in inventory use the inventory unit cost."""
        forecasts = client.get("/api/demand").json()
        inventory = client.get("/api/inventory").json()
        inventory_costs = {item["sku"]: item["unit_cost"] for item in inventory}

        shared = [f for f in forecasts if f["item_sku"] in inventory_costs]
        assert len(shared) > 0
        for forecast in shared:
            assert abs(forecast["unit_cost"] - inventory_costs[forecast["item_sku"]]) < 0.01


class TestRestockCandidatesEndpoints:
    """Test suite for GET /api/restocking/candidates."""

    def test_get_all_restock_candidates(self, client):
        """Test getting restock candidates: one per demand forecast."""
        response = client.get("/api/restocking/candidates")
        assert response.status_code == 200

        data = response.json()
        assert isinstance(data, list)
        assert len(data) == len(client.get("/api/demand").json())

        first = data[0]
        for field in [
            "priority", "item_sku", "item_name", "trend", "current_demand",
            "forecasted_demand", "growth_percent", "quantity_on_hand",
            "quantity_on_order", "needed_quantity", "unit_cost",
            "lead_time_days", "needed_cost",
        ]:
            assert field in first

    def test_restock_candidates_types(self, client):
        """Test candidate numeric fields have proper types and ranges."""
        data = client.get("/api/restocking/candidates").json()

        for candidate in data:
            assert candidate["trend"].lower() in VALID_TRENDS
            assert isinstance(candidate["needed_quantity"], int)
            assert isinstance(candidate["quantity_on_hand"], int)
            assert isinstance(candidate["quantity_on_order"], int)
            assert isinstance(candidate["lead_time_days"], int)
            assert candidate["needed_quantity"] >= 0
            assert candidate["unit_cost"] > 0

    def test_restock_candidates_priority_order(self, client):
        """Test candidates are ranked by trend, then by growth (highest first)."""
        data = client.get("/api/restocking/candidates").json()

        assert [c["priority"] for c in data] == list(range(1, len(data) + 1))

        for previous, current in zip(data, data[1:]):
            prev_rank = TREND_RANK[previous["trend"].lower()]
            curr_rank = TREND_RANK[current["trend"].lower()]
            assert prev_rank <= curr_rank
            if prev_rank == curr_rank:
                assert previous["growth_percent"] >= current["growth_percent"]

    def test_restock_candidates_growth_calculation(self, client):
        """Test growth_percent is the forecast change relative to current demand."""
        data = client.get("/api/restocking/candidates").json()

        for candidate in data:
            current = candidate["current_demand"]
            expected = (candidate["forecasted_demand"] - current) / current * 100
            assert abs(candidate["growth_percent"] - expected) < 0.01

    def test_restock_candidates_needed_quantity_calculation(self, client):
        """Test needed quantity is forecast minus stock on hand minus units on order."""
        data = client.get("/api/restocking/candidates").json()

        for candidate in data:
            expected = max(
                0,
                candidate["forecasted_demand"]
                - candidate["quantity_on_hand"]
                - candidate["quantity_on_order"],
            )
            assert candidate["needed_quantity"] == expected
            assert abs(candidate["needed_cost"] - expected * candidate["unit_cost"]) < 0.01

    def test_restock_candidates_on_hand_from_inventory(self, client):
        """Test stock on hand is summed from inventory across warehouses."""
        inventory = client.get("/api/inventory").json()
        data = client.get("/api/restocking/candidates").json()

        for candidate in data:
            expected = sum(
                item["quantity_on_hand"] for item in inventory if item["sku"] == candidate["item_sku"]
            )
            assert candidate["quantity_on_hand"] == expected

    def test_restock_candidates_covered_by_stock(self, client):
        """Test an item with more stock than forecasted demand needs no restock."""
        candidate = get_candidate(client, "PSU-501")

        assert candidate["quantity_on_hand"] >= candidate["forecasted_demand"]
        assert candidate["needed_quantity"] == 0
        assert candidate["needed_cost"] == 0

    def test_restock_candidates_subtract_units_on_order(self, client):
        """Test submitting an order reduces that item's needed quantity."""
        before = get_candidate(client, "WDG-001")

        response = client.post("/api/restocking/orders", json={
            "budget": 10000,
            "items": [{"item_sku": "WDG-001", "quantity": 100}],
        })
        assert response.status_code == 201

        after = get_candidate(client, "WDG-001")
        assert after["quantity_on_order"] == before["quantity_on_order"] + 100
        assert after["needed_quantity"] == before["needed_quantity"] - 100


class TestRestockOrdersEndpoints:
    """Test suite for GET/POST /api/restocking/orders."""

    def test_get_restock_orders_empty(self, client):
        """Test the order list is empty before any order is submitted."""
        response = client.get("/api/restocking/orders")
        assert response.status_code == 200
        assert response.json() == []

    def test_create_restock_order(self, client):
        """Test submitting a restock order returns the created order."""
        response = client.post("/api/restocking/orders", json={
            "budget": 10000,
            "items": [
                {"item_sku": "WDG-001", "quantity": 100},
                {"item_sku": "BRG-102", "quantity": 10},
            ],
        })
        assert response.status_code == 201

        order = response.json()
        assert order["id"] == "1"
        assert order["status"] == "Submitted"
        assert order["budget"] == 10000
        assert order["order_number"] == f"RST-{datetime.now().year}-0001"
        assert len(order["items"]) == 2

        for line in order["items"]:
            for field in ["item_sku", "item_name", "quantity", "unit_cost", "lead_time_days", "line_total"]:
                assert field in line

    def test_create_restock_order_cost_calculation(self, client):
        """Test prices come from forecast data and totals add up."""
        forecasts = {f["item_sku"]: f for f in client.get("/api/demand").json()}

        order = client.post("/api/restocking/orders", json={
            "budget": 10000,
            # unit_cost sent by the client must be ignored in favour of server data
            "items": [{"item_sku": "WDG-001", "quantity": 100, "unit_cost": 0.01}],
        }).json()

        line = order["items"][0]
        assert line["unit_cost"] == forecasts["WDG-001"]["unit_cost"]
        assert line["item_name"] == forecasts["WDG-001"]["item_name"]
        assert abs(line["line_total"] - 100 * forecasts["WDG-001"]["unit_cost"]) < 0.01
        assert abs(order["total_cost"] - line["line_total"]) < 0.01

    def test_create_restock_order_lead_time_calculation(self, client):
        """Test order lead time is the slowest item's and sets expected delivery."""
        forecasts = {f["item_sku"]: f for f in client.get("/api/demand").json()}

        order = client.post("/api/restocking/orders", json={
            "budget": 10000,
            "items": [
                {"item_sku": "FLT-405", "quantity": 10},
                {"item_sku": "MTR-304", "quantity": 1},
            ],
        }).json()

        expected_lead = max(forecasts["FLT-405"]["lead_time_days"], forecasts["MTR-304"]["lead_time_days"])
        assert order["lead_time_days"] == expected_lead

        submitted = datetime.fromisoformat(order["submitted_date"])
        expected_delivery = datetime.fromisoformat(order["expected_delivery"])
        assert expected_delivery - submitted == timedelta(days=expected_lead)

    def test_create_restock_order_exact_budget(self, client):
        """Test an order whose total exactly equals the budget is accepted."""
        # 3 x $8.75 = $26.25: exact cents boundary
        response = client.post("/api/restocking/orders", json={
            "budget": 26.25,
            "items": [{"item_sku": "GSK-203", "quantity": 3}],
        })
        assert response.status_code == 201
        assert response.json()["total_cost"] == 26.25

    def test_create_restock_order_over_budget(self, client):
        """Test an order over budget is rejected and not stored."""
        response = client.post("/api/restocking/orders", json={
            "budget": 26.24,
            "items": [{"item_sku": "GSK-203", "quantity": 3}],
        })
        assert response.status_code == 400
        assert "exceeds budget" in response.json()["detail"].lower()
        assert client.get("/api/restocking/orders").json() == []

    def test_create_restock_order_unknown_sku(self, client):
        """Test an order with an item not in the demand forecast is rejected."""
        response = client.post("/api/restocking/orders", json={
            "budget": 10000,
            "items": [{"item_sku": "NOPE-999", "quantity": 1}],
        })
        assert response.status_code == 400
        assert "NOPE-999" in response.json()["detail"]

    def test_create_restock_order_duplicate_sku(self, client):
        """Test an order listing the same SKU twice is rejected."""
        response = client.post("/api/restocking/orders", json={
            "budget": 10000,
            "items": [
                {"item_sku": "WDG-001", "quantity": 1},
                {"item_sku": "WDG-001", "quantity": 2},
            ],
        })
        assert response.status_code == 400
        assert "duplicate" in response.json()["detail"].lower()

    def test_create_restock_order_exceeds_needed_quantity(self, client):
        """Test ordering more than the still-needed quantity is rejected and not stored."""
        needed = get_candidate(client, "WDG-001")["needed_quantity"]

        response = client.post("/api/restocking/orders", json={
            "budget": 100000,
            "items": [{"item_sku": "WDG-001", "quantity": needed + 1}],
        })
        assert response.status_code == 400
        assert "WDG-001" in response.json()["detail"]
        assert client.get("/api/restocking/orders").json() == []

    def test_create_restock_order_resubmit_rejected(self, client):
        """Test re-submitting an order that is already covered (stale page) is rejected."""
        needed = get_candidate(client, "WDG-001")["needed_quantity"]
        payload = {"budget": 100000, "items": [{"item_sku": "WDG-001", "quantity": needed}]}

        assert client.post("/api/restocking/orders", json=payload).status_code == 201
        response = client.post("/api/restocking/orders", json=payload)
        assert response.status_code == 400
        assert "still needed" in response.json()["detail"]
        assert len(client.get("/api/restocking/orders").json()) == 1

    def test_create_restock_order_covered_item_rejected(self, client):
        """Test an item already covered by stock on hand cannot be ordered."""
        assert get_candidate(client, "PSU-501")["needed_quantity"] == 0

        response = client.post("/api/restocking/orders", json={
            "budget": 1000,
            "items": [{"item_sku": "PSU-501", "quantity": 1}],
        })
        assert response.status_code == 400

    @pytest.mark.parametrize("payload", [
        {"budget": 1000, "items": []},
        {"budget": 1000, "items": [{"item_sku": "WDG-001", "quantity": 0}]},
        {"budget": 1000, "items": [{"item_sku": "WDG-001", "quantity": -5}]},
        {"budget": 0, "items": [{"item_sku": "WDG-001", "quantity": 1}]},
        {"items": [{"item_sku": "WDG-001", "quantity": 1}]},
    ])
    def test_create_restock_order_invalid_payload(self, client, payload):
        """Test malformed orders fail validation and are not stored."""
        response = client.post("/api/restocking/orders", json=payload)
        assert response.status_code == 422
        assert client.get("/api/restocking/orders").json() == []

    def test_get_restock_orders_newest_first(self, client):
        """Test submitted orders are listed newest first with sequential numbers."""
        for sku in ["WDG-001", "GSK-203", "FLT-405"]:
            response = client.post("/api/restocking/orders", json={
                "budget": 1000,
                "items": [{"item_sku": sku, "quantity": 1}],
            })
            assert response.status_code == 201

        data = client.get("/api/restocking/orders").json()
        assert [o["id"] for o in data] == ["3", "2", "1"]
        assert data[0]["items"][0]["item_sku"] == "FLT-405"
        assert data[-1]["order_number"].endswith("-0001")
