from uuid import uuid4


def account(client, email: str):
    response = client.post("/api/auth/register", json={"business_name": "فروشگاه آزمایشی", "email": f"{uuid4().hex}-{email}",
        "password": "Secure-pass-2026!"})
    assert response.status_code == 201
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_tenant_isolation_and_sale_inventory(client):
    first = account(client, "first-test@example.com")
    second = account(client, "second-test@example.com")
    product = client.post("/api/products", headers=first, json={"name": "کالای محرمانه", "quantity": 3,
        "cost": "10000000", "replacement_cost": "11500000", "sale_price": "11000000"})
    assert product.status_code == 201
    assert client.get("/api/products", headers=second).json() == []
    sale = client.post("/api/sales", headers=first, json={"product_id": product.json()["id"],
        "quantity": 1, "sale_price": "11000000"})
    assert sale.status_code == 201
    assert sale.json()["historical_profit"] == "1000000.00"
    assert sale.json()["replacement_profit"] == "-500000.00"
    assert client.get("/api/products", headers=first).json()[0]["quantity"] == "2.000"


def test_sale_cannot_reference_another_tenants_product(client):
    first = account(client, "owner-a@example.com")
    second = account(client, "owner-b@example.com")
    product = client.post("/api/products", headers=first, json={"name": "کالای A", "quantity": 1})
    result = client.post("/api/sales", headers=second, json={"product_id": product.json()["id"],
        "quantity": 1, "sale_price": 10})
    assert result.status_code == 404


def test_purchase_updates_weighted_cost_and_pricing_is_server_computed(client):
    headers = account(client, "purchase-test@example.com")
    product = client.post("/api/products", headers=headers, json={"name": "کالای وزن‌دار", "quantity": "2",
        "sku": "CABLE-42", "cost": "10", "replacement_cost": "10", "sale_price": "20"})
    purchase = client.post("/api/purchases", headers=headers, json={"product_id": product.json()["id"],
        "quantity": "2", "unit_cost": "14"})
    assert purchase.status_code == 201
    assert purchase.json()["weighted_average_cost"] == "12.00"
    assert purchase.json()["stock"] == "4.000"
    updated = client.get("/api/products", headers=headers, params={"q": "CABLE-42"})
    assert len(updated.json()) == 1
    assert updated.json()[0]["cost"] == "12.00"
    assert updated.json()[0]["target_price"] == "16.47"


def test_health_checks_database_connection(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_pricing_check_and_scenario_use_decimal_strings(client):
    headers = account(client, "pricing-test@example.com")
    payload = {"cost": "10000000", "replacement_cost": "11500000", "sale_price": "11000000",
        "target_margin_percent": "15"}
    pricing = client.post("/api/pricing/check", headers=headers, json=payload)
    assert pricing.status_code == 200
    assert pricing.json()["historical_profit"] == "1000000.00"
    assert pricing.json()["replacement_profit"] == "-500000.00"
    assert pricing.json()["target_price"] == "13529411.76"
    result = client.post("/api/scenarios?purchase_increase_percent=20", headers=headers, json=payload)
    assert result.status_code == 200
    assert result.json()["after_profit"] == "-2800000.00"
