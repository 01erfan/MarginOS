from datetime import datetime

import pytest

from app.models import Product, Sale


@pytest.fixture
def api(client):
    response = client.post("/api/auth/register", json={"business_name": "Test shop",
        "email": "owner@example.com", "password": "test-password"})
    assert response.status_code == 201
    client.headers.update({"Authorization": f"Bearer {response.json()['access_token']}"})
    return client


@pytest.fixture
def product(api):
    response = api.post("/api/products", json={"name": "Cable", "sku": "A1", "unit": "m",
        "category": "Wire", "quantity": "10.125", "min_quantity": "2.250", "cost": "5.67",
        "replacement_cost": "8.50", "sale_price": "10.00"})
    assert response.status_code == 201
    return response.json()


def test_patch_only_changes_supplied_fields(api, product):
    url = f"/api/products/{product['id']}"
    updated = api.patch(url, json={"sku": "A2"})
    assert updated.status_code == 200
    assert updated.json() == {**product, "sku": "A2"}
    for invalid in ({"quantity": "1", "sku": "ignored"}, {"name": None}, {"cost": None}):
        assert api.patch(url, json=invalid).status_code == 422
    assert api.get("/api/products").json() == [updated.json()]
    cleared = api.patch(url, json={"replacement_cost": None})
    assert cleared.status_code == 200
    assert cleared.json()["replacement_cost"] is None
    assert cleared.json()["pricing_status"] == "insufficient_data"


def test_unrepresentable_input_never_changes_inventory(api, product):
    product_id = product["id"]
    for field, value in (("quantity", "0.0001"), ("min_quantity", "1.2345"), ("cost", "2.345"),
                         ("replacement_cost", "1.001"), ("sale_price", "10000000000000000")):
        assert api.post("/api/products", json={"name": "Invalid", field: value}).status_code == 422
        if field != "quantity":
            assert api.patch(f"/api/products/{product_id}", json={field: value}).status_code == 422
    for route, fields in (("sales", {"sale_price": "2.345"}), ("sales", {"discount": "0.001"}),
                          ("sales", {"quantity": "1.2345"}), ("purchases", {"quantity": "0.0001"}),
                          ("purchases", {"unit_cost": "0.001"})):
        payload = {"product_id": product_id, "quantity": 1,
                   "sale_price" if route == "sales" else "unit_cost": 10, **fields}
        assert api.post(f"/api/{route}", json=payload).status_code == 422
    assert api.get("/api/products").json() == [product]
    assert api.get("/api/sales").json() == []
    assert [m["kind"] for m in api.get("/api/inventory/movements").json()] == ["opening"]


def test_sale_status_uses_discounted_price_and_replacement_data(api, product):
    # Two units: target total 20.00, replacement total 17.00.
    for discount, status in (("0", "safe"), ("0.01", "warning"), ("3.00", "warning"),
                             ("3.01", "critical"), ("0", "insufficient_data")):
        if status == "insufficient_data":
            assert api.patch(f"/api/products/{product['id']}", json={"replacement_cost": None}).status_code == 200
        response = api.post("/api/sales", json={"product_id": product["id"], "sale_price": "10.00",
            "quantity": 2, "discount": discount})
        assert response.status_code == 201
        assert response.json()["pricing_status"] == status


def test_scenario_distinguishes_unknown_and_zero_replacement_cost(api):
    payload = {"cost": "5", "sale_price": "10"}
    assert api.post("/api/scenarios", json=payload).status_code == 422
    result = api.post("/api/scenarios", json={**payload, "replacement_cost": "0"})
    assert result.status_code == 200
    assert result.json()["after_profit"] == "10.00"


def test_daily_limit_counts_complete_days_with_per_sale_rounding(api, product):
    with api.test_session_factory() as db:
        owner = db.get(Product, product["id"]).tenant_id
        for day, count in ((1, 1), (2, 1), (3, 201)):
            db.add_all([Sale(tenant_id=owner, product_id=product["id"], quantity="0.500",
                sale_price="2.01", discount="1.00", historical_cost=0, created_at=datetime(2026, 1, day))
                for _ in range(count)])
        db.commit()
    response = api.get("/api/analytics/sales-daily", params={"limit": 2})
    assert response.status_code == 200
    assert response.json() == [{"date": "2026-01-02", "net_revenue": "0.01"},
                               {"date": "2026-01-03", "net_revenue": "2.01"}]
