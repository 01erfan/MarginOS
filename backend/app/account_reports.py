import csv
import io
from datetime import date, datetime, time, timezone
from unicodedata import category, normalize

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .ledger import CHART, ZERO, Journal, Posting
from .models import User


def _csv_text(text: str) -> str:
    for char in normalize('NFKC', text):
        if char in '=+-@\t\r\n':
            return "'" + text
        if not (char.isspace() or category(char) in ('Cc', 'Cf')):
            break
    return text


def create_account_reports_router(authenticated_user, db_session) -> APIRouter:
    router = APIRouter(prefix='/api/accounting')

    def filters(account: str, from_date: date | None = None, to_date: date | None = None,
                snapshot: int | None = Query(None, ge=0, le=2**63 - 1),
                user: User = Depends(authenticated_user), db: Session = Depends(db_session)):
        if account not in CHART:
            raise HTTPException(422, 'حساب نامعتبر است')
        if from_date and to_date and from_date > to_date:
            raise HTTPException(422, 'تاریخ پایان نباید پیش از تاریخ شروع باشد')
        scope = (Journal.tenant_id == user.tenant_id, Posting.account == account)
        if snapshot is None:
            snapshot = db.scalar(select(func.max(Posting.id)).join(Journal).where(*scope)) or 0
        stmt = select(Journal.created_at, Journal.id.label('journal_id'), Journal.description,
                      Posting.id.label('posting_id'), Posting.amount).join_from(Posting, Journal).where(
                          *scope, Posting.id <= snapshot)
        if to_date:
            stmt = stmt.where(Journal.created_at <= datetime.combine(to_date, time.max, timezone.utc))
        stmt = stmt.order_by(Journal.created_at, Journal.id, Posting.id).execution_options(yield_per=512)
        return account, from_date, snapshot, db, stmt

    def report(args, offset=0, limit=0, writer=None):
        account, start, snapshot, db, stmt = args
        opening = debits = credits = ZERO
        count = 0
        rows = []
        if writer:
            writer.writerow(('حساب', 'تاریخ میلادی (UTC)', 'شماره سند', 'شماره سطر', 'شرح',
                             'بدهکار (تومان)', 'بستانکار (تومان)', 'مانده (تومان)'))
        # Sum persisted decimals, not SQLite SUM(NUMERIC), which can lose cents.
        for row in db.execute(stmt):
            ts = row.created_at
            ts = ts.astimezone(timezone.utc) if ts.tzinfo else ts.replace(tzinfo=timezone.utc)
            if start and ts.date() < start:
                opening += row.amount
                continue
            debit, credit = max(ZERO, row.amount), max(ZERO, -row.amount)
            debits += debit
            credits += credit
            if writer or offset <= count < offset + limit:
                stamp = ts.isoformat().replace('+00:00', 'Z')
                dr, cr, balance = (format(n, '.2f') for n in (debit, credit, opening + debits - credits))
                if writer:
                    if not count:
                        writer.writerow((account, '', '', '', 'مانده اول دوره', '', '', format(opening, '.2f')))
                    writer.writerow((account, stamp, row.journal_id, row.posting_id, _csv_text(row.description), dr, cr, balance))
                else:
                    rows.append(dict(created_at=stamp, journal_id=row.journal_id, posting_id=row.posting_id,
                                     description=row.description, debit=dr, credit=cr, balance=balance))
            count += 1
        closing = format(opening + debits - credits, '.2f')
        if writer:
            if not count:
                writer.writerow((account, '', '', '', 'مانده اول دوره', '', '', format(opening, '.2f')))
            writer.writerow((account, '', '', '', 'جمع دوره و مانده پایان دوره', format(debits, '.2f'), format(credits, '.2f'), closing))
        return dict(account=account, snapshot=snapshot, total_count=count, opening_balance=format(opening, '.2f'),
                    total_debit=format(debits, '.2f'), total_credit=format(credits, '.2f'), closing_balance=closing, rows=rows)

    @router.get('/ledger')
    def ledger_page(args=Depends(filters), limit: int = Query(20, ge=1, le=200), offset: int = Query(0, ge=0)):
        return report(args, offset, limit)

    @router.get('/ledger.csv')
    def ledger_csv(args=Depends(filters)):
        output = io.StringIO(newline='')
        report(args, writer=csv.writer(output, quoting=csv.QUOTE_ALL))
        return Response(output.getvalue().encode('utf-8-sig'), media_type='text/csv; charset=utf-8', headers={
            'Content-Disposition': f'attachment; filename="ledger-{args[0]}.csv"', 'Cache-Control': 'no-store'})

    return router
