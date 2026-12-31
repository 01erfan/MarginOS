from decimal import Decimal

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.ledger import Journal, Posting, summary
from app.models import Base, Tenant
from app.vouchers import VoucherCreate, create_voucher


@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        session.add_all([Tenant(id=1, name="A"), Tenant(id=2, name="B")])
        session.commit()
        yield session
    engine.dispose()


def test_split_voucher_is_balanced_scoped_and_rollbackable(db):
    data = VoucherCreate(description="  Record expenses  ", lines=[
        {"account": "expense", "debit": "19.99"}, {"account": "cash", "debit": "0.02"},
        {"account": "equity", "credit": "20.01"}])
    journal = create_voucher(db, 1, data)
    assert journal.source == "voucher" and journal.description == "Record expenses"
    assert journal.source_id is None and journal.tenant_id == 1
    assert db.scalars(select(Posting.amount).where(Posting.journal_id == journal.id)
                      .order_by(Posting.id)).all() == [Decimal("19.99"), Decimal("0.02"), Decimal("-20.01")]
    assert summary(db, 1)["balanced"] and summary(db, 2)["cash"] == 0
    db.rollback()
    assert not db.scalars(select(Journal)).all() and not db.scalars(select(Posting)).all()


@pytest.mark.parametrize("line", [
    *({"account": account, "debit": "1"} for account in ("ar", "ap", "inventory", "sales", "cogs", "other")),
    *({"account": "cash", "debit": amount} for amount in ("0", "-1", "0.001", "NaN", "Infinity", "1e17")),
    {"account": "cash", "debit": 1, "credit": 1}, {"account": "cash", "credit": 1, "contact_id": 42},
])
def test_rejects_control_accounts_party_and_invalid_amounts(line):
    with pytest.raises(ValueError):
        VoucherCreate(description="Manual voucher", lines=[line, {"account": "equity", "credit": 1}])


@pytest.mark.parametrize("description,count", [("    ", 2), ("...", 2), ("Memo", 1), ("Memo", 21)])
def test_validates_description_and_line_count(description, count):
    with pytest.raises(ValueError):
        VoucherCreate(description=description, lines=[{"account": "cash", "debit": 1}] * count)


@pytest.mark.parametrize("extra", [
    [{"account": "expense", "credit": "0.99"}],
    [{"account": "cash", "credit": "1.00"}, {"account": "expense", "debit": "1.00"},
     {"account": "expense", "credit": "1.00"}],
])
def test_rejects_unbalanced_and_zero_effect_before_writes(db, extra):
    data = VoucherCreate(description="Adjustment", lines=[{"account": "cash", "debit": "1.00"}, *extra])
    with pytest.raises(ValueError):
        create_voucher(db, 1, data)
    assert not db.scalars(select(Journal)).all() and not db.scalars(select(Posting)).all()


def test_voucher_route_persists_only_valid_journals(client):
    auth = client.post("/api/auth/register", json={"business_name": "Voucher tests", "email": "voucher@example.com",
                                                  "password": "Voucher-tests-2026!"})
    assert auth.status_code == 201
    headers = {"Authorization": f"Bearer {auth.json()['access_token']}"}
    url = "/api/accounting/vouchers"
    body = {"description": "Owner deposit", "lines": [{"account": "cash", "debit": "1.23", "credit": "0"},
                                                       {"account": "equity", "debit": "0", "credit": "1.23"}]}
    result = client.post(url, headers=headers, json=body)
    assert result.status_code == 201
    body["lines"][0]["debit"] = "1.24"
    assert client.post(url, headers=headers, json=body).status_code == 422
    body["lines"][0] = {"account": "ar", "debit": "1.23", "contact_id": 1}
    assert client.post(url, headers=headers, json=body).status_code == 422
    journals = client.get("/api/accounting/journals", headers=headers).json()
    assert [(row["id"], row["source"]) for row in journals] == [(result.json()["id"], "voucher")]
    assert client.get("/api/accounting/summary", headers=headers).json()["cash"] == "1.23"
