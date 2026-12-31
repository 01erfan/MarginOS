from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal as D
from threading import Barrier

import pytest
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.ledger import journals, post, record_cash, summary
from app.models import Base, Contact, Tenant


@pytest.fixture
def engine(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'ledger.db'}")
    Base.metadata.create_all(engine)
    with Session(engine) as db, db.begin():
        db.add_all([Tenant(id=1, name="A"), Tenant(id=2, name="B")])
        db.flush()
        db.add_all([Contact(id=i, tenant_id=t, kind=k, name=str(i))
                    for i, t, k in [(1, 1, "customer"), (2, 1, "supplier"), (3, 2, "customer")]])
    yield engine
    engine.dispose()


def test_accounting_cycle_and_pagination(engine):
    with Session(engine) as db:
        record_cash(db, 1, "capital", D("100"), None, "capital")
        post(db, 1, "purchase", 1, "purchase", [("inventory", D("75"), None), ("ap", D("-75"), 2)])
        post(db, 1, "sale", 1, "sale", [("ar", D("48.25"), 1), ("sales", D("-48.25"), None),
             ("cogs", D("30"), None), ("inventory", D("-30"), None)])
        record_cash(db, 1, "payment", D("25"), 2, "partial payment")
        record_cash(db, 1, "receipt", D("18.25"), 1, "partial receipt")
        record_cash(db, 1, "expense", D("2.50"), None, "expense")
        record_cash(db, 2, "capital", D("10"), None, "other tenant")
        result = summary(db, 1)
        assert {k: v for k, v in result.items() if k not in ("parties", "trial_balance")} == {
            "cash": D("90.75"), "inventory": D(45), "receivables": D(30), "payables": D(50),
            "revenue": D("48.25"), "cogs": D(30), "expenses": D("2.50"), "profit": D("15.75"),
            "assets": D("165.75"), "liabilities": D(50), "equity": D("115.75"), "balanced": True}
        assert [(p["contact_id"], p["balance"]) for p in result["parties"]] == [(1, D(30)), (2, D(50))]
        cash = next(b for b in result["trial_balance"] if b["account"] == "cash")
        assert (cash["debit"], cash["credit"], cash["balance"]) == (D("118.25"), D("27.50"), D("90.75"))
        page = journals(db, 1, limit=2, offset=2)
        assert [j["source"] for j in page] == ["payment", "sale"]
        assert [(p["account"], p["debit"], p["credit"]) for p in page[1]["lines"]] == [
            ("ar", D("48.25"), 0), ("sales", 0, D("48.25")), ("cogs", D(30), 0), ("inventory", 0, D(30))]
        db.rollback()
        assert journals(db, 1, 100, 0) == []
        assert journals(db, 2, 100, 0) == []


def test_rejects_invalid_or_inexact_postings(engine):
    with Session(engine) as db:
        for lines in ([('cash', D(1), None)], [('ar', D(1), None), ('sales', D(-1), None)],
                      [('ar', D(1), 2), ('sales', D(-1), None)], [('ar', D(1), 3), ('sales', D(-1), None)],
                      [('other', D(1), None)], [('cash', D(1), 1)], [('cash', D("NaN"), None)],
                      [('cash', D("Infinity"), None)]):
            with pytest.raises(ValueError):
                post(db, 1, "test", 1, "", lines)
        for value in (D("0.001"), D("1e16"), D("9999999999999999.99")):
            with pytest.raises(ValueError):
                post(db, 1, "test", 1, "", [('cash', value, None), ('equity', -value, None)])
        for kind, amount, contact in [("income", 1, None), ("expense", 0, None), ("capital", -1, None),
                                      ("receipt", 1, 3), ("payment", 1, 1), ("capital", 1, 1)]:
            with pytest.raises(ValueError):
                record_cash(db, 1, kind, D(amount), contact, "")
        assert post(db, 1, "sale", 1, "", [("cash", D(0), None)]) is None
        assert journals(db, 1, 10, 0) == []
        lines = [("cash", D("0.01"), None), ("equity", D("-0.01"), None), ("expense", D("0"), None)]
        post(db, 1, "opening", 1, "", lines)
        post(db, 2, "opening", 1, "", lines)
        assert len(journals(db, 1, 10, 0)[0]["lines"]) == 2
        with pytest.raises(IntegrityError):
            post(db, 1, "opening", 1, "", lines)


@pytest.mark.parametrize('kind,account,party,sign', [('receipt', 'ar', 1, 1), ('payment', 'ap', 2, -1)])
def test_concurrent_settlements(engine, kind, account, party, sign):
    with Session(engine) as db, db.begin():
        post(db, 1, "test", 1, "", [(account, D(10 * sign), party), ("equity", D(-10 * sign), None)])
    start = Barrier(2)

    def attempt():
        with Session(engine) as db:
            start.wait(timeout=5)
            try:
                record_cash(db, 1, kind, D("6.01"), party, "")
            except ValueError:
                return False
            db.commit()
            return True

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(attempt) for _ in range(2)]
        assert sorted(f.result(timeout=15) for f in futures) == [False, True]
    with Session(engine) as db:
        result = summary(db, 1)
        assert next(p['balance'] for p in result['parties'] if p['contact_id'] == party) == D("3.99")
