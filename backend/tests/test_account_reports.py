import codecs
import csv
import io
from datetime import datetime, timezone
from decimal import Decimal

import pytest
from fastapi import FastAPI, Header, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.account_reports import create_account_reports_router
from app.ledger import Journal, Posting
from app.models import Base, Tenant, User


def insert(db, tenant, stamp, description, *amounts):
    j = Journal(tenant_id=tenant, created_at=datetime.fromisoformat(stamp).replace(tzinfo=timezone.utc),
                description=description, source='test')
    db.add(j)
    db.flush()
    amounts = list(map(Decimal, amounts))
    db.add_all(Posting(journal_id=j.id, account='cash', amount=a) for a in amounts)
    db.add(Posting(journal_id=j.id, account='equity', amount=-sum(amounts)))


@pytest.fixture
def reports():
    engine = create_engine('sqlite://', poolclass=StaticPool, connect_args={'check_same_thread': False})
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Tenant(id=1, name='one'), Tenant(id=2, name='two')])
        db.flush()
        insert(db, 1, '2026-01-01T23:59:59.999999', 'opening', '-12.10')
        insert(db, 1, '2026-01-02T00:00:00', '  =1+1,"نقد"\nادامه', '3.11', '-0.02')
        insert(db, 1, '2026-01-02T00:00:00', '\t+1', '0.01')
        insert(db, 1, '2026-01-02T23:59:59.999999', '@end', '-5.00')
        insert(db, 1, '2026-01-03T00:00:00', 'later', '20.00')
        insert(db, 2, '2026-01-01', 'other opening', '1000.00')
        insert(db, 2, '2026-01-02', 'other period', '999.00')
        db.commit()

    def auth(authorization: str = Header('')):
        if authorization != 'Bearer test':
            raise HTTPException(401)
        return User(tenant_id=1)

    def session():
        with Session(engine) as db:
            yield db

    app = FastAPI()
    app.include_router(create_account_reports_router(auth, session))
    with TestClient(app, headers={'Authorization': 'Bearer test'}) as client:
        yield client, engine
    engine.dispose()


PATH = '/api/accounting/ledger'
DAY = {'account': 'cash', 'from_date': '2026-01-02', 'to_date': '2026-01-02'}


def test_period_and_stable_paging(reports):
    client, engine = reports
    first = client.get(PATH, params={**DAY, 'limit': 2, 'tenant_id': 2}).json()
    assert (first['opening_balance'], first['total_debit'], first['total_credit'], first['closing_balance'],
            first['total_count']) == ('-12.10', '3.12', '5.02', '-14.00', 4)
    assert [r['balance'] for r in first['rows']] == ['-8.99', '-9.01']
    assert first['rows'][0]['created_at'] == '2026-01-02T00:00:00Z'
    with Session(engine) as db:
        insert(db, 1, '2026-01-01', 'new prior entry', '700.00')
        insert(db, 1, '2026-01-02', 'backdated', '300.00')
        db.commit()
    second = client.get(PATH, params={**DAY, 'snapshot': first['snapshot'], 'offset': 2, 'limit': 2}).json()
    assert [r['balance'] for r in second['rows']] == ['-9.00', '-14.00']
    assert second['rows'][-1]['created_at'] == '2026-01-02T23:59:59.999999Z'
    assert first['rows'][-1]['posting_id'] < second['rows'][0]['posting_id']
    assert second['total_count'] == 4
    assert client.get(PATH, params=DAY).json()['closing_balance'] == '986.00'


def test_csv_matches_period(reports):
    client, _ = reports
    response = client.get(PATH + '.csv', params={**DAY, 'offset': 2, 'limit': 1})
    assert response.content.startswith(codecs.BOM_UTF8)
    assert 'attachment' in response.headers['content-disposition']
    rows = list(csv.reader(io.StringIO(response.content.decode('utf-8-sig'), newline='')))
    assert all(len(row) == 8 for row in rows)
    assert rows[1][-1] == '-12.10'
    assert [r[4] for r in rows[2:-1]] == ["'  =1+1,\"نقد\"\nادامه"] * 2 + ["'\t+1", "'@end"]
    assert rows[-1][-3:] == ['3.12', '5.02', '-14.00']


def test_empty_and_unbounded(reports):
    client, _ = reports
    empty = client.get(PATH, params={'account': 'cash', 'from_date': '2026-01-04'}).json()
    assert empty['rows'] == [] and empty['total_debit'] == empty['total_credit'] == '0.00'
    assert empty['opening_balance'] == empty['closing_balance'] == '6.00'
    equity = client.get(PATH, params={'account': 'equity'}).json()
    assert equity['opening_balance'] == '0.00' and equity['closing_balance'] == '-6.00'


def test_exact_large_running_balance(reports):
    client, engine = reports
    with Session(engine) as db:
        insert(db, 1, '2026-01-04', 'large', '9007199254740992.00')
        insert(db, 1, '2026-01-04', 'cent', '0.01')
        db.commit()
    report = client.get(PATH, params={'account': 'cash', 'from_date': '2026-01-04'}).json()
    assert report['total_debit'] == '9007199254740992.01'
    assert report['rows'][-1]['balance'] == report['closing_balance'] == '9007199254740998.01'


@pytest.mark.parametrize('endpoint', [PATH, PATH + '.csv'])
def test_access_and_validation(reports, endpoint):
    client, _ = reports
    assert client.get(endpoint, params=DAY, headers={'Authorization': ''}).status_code == 401
    for invalid in ({'account': 'invalid'}, {'from_date': '2026-02-30'}, {'to_date': '2026-01-01'}):
        assert client.get(endpoint, params={**DAY, **invalid}).status_code == 422
    if endpoint == PATH:
        for invalid in ({'offset': -1}, {'limit': 201}, {'limit': 0}):
            assert client.get(endpoint, params={**DAY, **invalid}).status_code == 422
