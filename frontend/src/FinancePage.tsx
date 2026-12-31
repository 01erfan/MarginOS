import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { numberFa, request, toman } from './api'
import { PartyKind, PartySelect, partyLabels, selectedContact, useContacts } from './AccountingContacts'
import { normalizeDigits } from './format'
import './finance.css'
import VoucherForm from './VoucherForm'
import AccountLedger from './AccountLedger'

type Line = { account: string; label: string; debit: string; credit: string }
type Journal = { id: number; source: string; source_id: number | null; description: string; created_at: string; lines: Line[] }
const amounts = {
  cash: 'نقد و بانک', receivables: 'مطالبات مشتریان', inventory: 'موجودی کالا', assets: 'جمع دارایی‌ها',
  payables: 'بدهی به تأمین‌کنندگان', liabilities: 'جمع بدهی‌ها', equity: 'حقوق مالکانه (شامل سود و زیان)',
  revenue: 'درآمد فروش', cogs: 'بهای تمام‌شدهٔ کالای فروش‌رفته', expenses: 'هزینه‌ها و تعدیلات', profit: 'سود یا زیان خالص',
}
type Summary = Record<keyof typeof amounts, string> & { balanced: boolean; trial_balance: (Line & { balance: string })[];
  parties: { contact_id: number; name: string; kind: PartyKind; balance: string }[] }
const kinds = { receipt: 'دریافت از مشتری', payment: 'پرداخت به تأمین‌کننده', expense: 'ثبت هزینه', capital: 'آوردهٔ مالک' }
type Kind = keyof typeof kinds
const sources: Record<string, string> = { ...kinds, sale: 'فروش', purchase: 'خرید', opening_cutover: 'افتتاحیه', opening_stock: 'موجودی اولیه', voucher: 'سند دستی' }
const pageSize = 20

function Lines({ rows, trial = false }: { rows: (Line & { balance?: string })[]; trial?: boolean }) {
  return <div className="table-wrap"><table><thead><tr><th>حساب</th><th>بدهکار</th><th>بستانکار</th>{trial && <th>مانده</th>}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={`${r.account}-${i}`}><th scope="row">{r.label} <small dir="ltr">{r.account}</small></th>
      <td>{toman(r.debit)}</td><td>{toman(r.credit)}</td>{trial && <td>{toman(r.balance)}</td>}</tr>)}</tbody></table></div>
}

function Statements({ data }: { data: Summary }) {
  const statement = (title: string, keys: (keyof typeof amounts)[]) => <section className="panel ledger-panel"><h2>{title}</h2>
    <dl>{keys.map(key => <div className="settings-row" key={key}><dt>{amounts[key]}</dt><dd>{toman(data[key])}</dd></div>)}</dl></section>
  return <>
    <div className="ledger-statements">
      {statement('ترازنامه', ['cash', 'receivables', 'inventory', 'assets', 'payables', 'liabilities', 'equity'])}
      {statement('صورت سود و زیان', ['revenue', 'cogs', 'expenses', 'profit'])}
    </div>
    <section className="panel ledger-panel"><h2>تراز آزمایشی</h2>
      <p className={data.balanced ? 'positive' : 'negative'}>{data.balanced ? 'جمع بدهکار و بستانکار برابر است.' : 'هشدار: جمع بدهکار و بستانکار برابر نیست.'}</p>
      {data.trial_balance.length ? <Lines rows={data.trial_balance} trial /> : <p>گردش حسابی ثبت نشده است.</p>}
    </section>
    <section className="panel ledger-panel"><h2>ماندهٔ طرف حساب‌ها</h2>
      {data.parties.length ? <div className="table-wrap"><table><thead><tr><th>نام</th><th>نوع</th><th>مانده</th></tr></thead>
        <tbody>{data.parties.map(p => <tr key={p.contact_id}><th scope="row">{p.name} · {numberFa(p.contact_id)}</th>
          <td>{partyLabels[p.kind]}</td><td>{toman(p.balance)}</td></tr>)}</tbody></table></div> : <p>مانده‌ای برای طرف حساب‌ها ثبت نشده است.</p>}
    </section>
  </>
}

function CashForm({ firstPage, parties }: { firstPage: () => void; parties: Summary['parties'] }) {
  const [kind, setKind] = useState<Kind>('receipt')
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [contactId, setContactId] = useState('')
  const partyKind = kind === 'payment' ? 'supplier' : 'customer'
  const needsParty = kind === 'receipt' || kind === 'payment'
  const contacts = useContacts(partyKind, needsParty)
  const party = needsParty && contacts.isSuccess ? selectedContact(contactId, contacts.data) : undefined
  const value = normalizeDigits(amount)
  const balance = party && parties.find(p => p.contact_id === party.id && p.kind === partyKind)?.balance
  const validAmount = /^\d{1,16}(\.\d{1,2})?$/.test(value) && /[1-9]/.test(value)
  // Compare in minor units without converting ledger amounts to floating point.
  const cents = (s: string) => BigInt(s.replace(/\.\d*$/, '')) * 100n + BigInt((s.split('.')[1] ?? '').padEnd(2, '0'))
  const covered = !!balance && /^\d+(\.\d{1,2})?$/.test(balance) && validAmount && cents(value) <= cents(balance)
  const valid = validAmount && description.trim() && (!needsParty || (party && covered))
  const client = useQueryClient()
  const post = useMutation({ mutationFn: (body: { kind: Kind; amount: string; description: string; contact_id?: number }) =>
    request('/api/accounting/cash', { method: 'POST', body: JSON.stringify(body) }), retry: false,
    onSuccess: async () => {
      setAmount(''); setDescription(''); setContactId(''); firstPage()
      await client.invalidateQueries({ queryKey: ['accounting'] })
    } })
  return <section className="panel ledger-panel"><h2>ثبت سند نقدی</h2>
    <form className="modal-form ledger-form" onChange={() => { if (!post.isPending) post.reset() }} onSubmit={e => {
      e.preventDefault()
      if (!valid || post.isPending) return
      if (!window.confirm([kinds[kind], toman(value), party && `${party.name} · ${party.id}`, description.trim(), 'این سند ثبت شود؟'].filter(Boolean).join('\n'))) return
      post.mutate({ kind, amount: value, description: description.trim(), ...(party && { contact_id: party.id }) })
    }}><fieldset disabled={post.isPending}>
      <label>نوع سند<select value={kind} onChange={e => { setKind(e.target.value as Kind); setContactId('') }}>
        {Object.entries(kinds).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      {needsParty && <PartySelect kind={partyKind} query={contacts} value={contactId} change={setContactId} />}
      {party && <p>ماندهٔ قابل تسویه: {toman(balance)}{validAmount && !covered && '؛ مبلغ واردشده با این مانده قابل تسویه نیست.'}</p>}
      <label>مبلغ (تومان)<input required dir="ltr" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label>
      <small>مبلغ مثبت با حداکثر دو رقم اعشار وارد کنید.</small>
      <label>شرح سند<input required value={description} onChange={e => setDescription(e.target.value)} /></label>
      <button className="button primary" disabled={!valid || post.isPending}>{post.isPending ? 'در حال ثبت…' : 'بررسی و ثبت سند'}</button>
    </fieldset></form>
    {post.isSuccess && <p role="status">سند نقدی ثبت شد.</p>}
    {post.isError && <p className="inline-error" role="alert">خطا در ثبت سند: {post.error.message}</p>}
  </section>
}

export default function FinancePage() {
  const [offset, setOffset] = useState(0)
  const summary = useQuery({ queryKey: ['accounting', 'summary'], queryFn: ({ signal }) => request<Summary>('/api/accounting/summary', { signal }) })
  // One lookahead row distinguishes a full final page from one with more entries.
  const journals = useQuery({ queryKey: ['accounting', 'journals', offset], queryFn: ({ signal }) =>
    request<Journal[]>(`/api/accounting/journals?limit=${pageSize + 1}&offset=${offset}`, { signal }) })
  return <div className="stack-layout">
    <aside className="report-note">محدودهٔ دفتر: موجودی کالا در زمان راه‌اندازی حسابداری به‌عنوان موجودی اول دوره ثبت شده است. فروش، خرید، دریافت و پرداخت‌های پیش از آن بازسازی نشده‌اند؛ این صورت‌ها تاریخچهٔ کامل کسب‌وکار نیستند.</aside>
    {summary.isPending ? <p role="status">در حال دریافت صورت‌های مالی…</p> : summary.isError ?
      <div className="inline-error" role="alert">دریافت صورت‌های مالی این کسب‌وکار ناموفق بود: {summary.error.message} <button onClick={() => void summary.refetch()}>تلاش دوباره</button></div> :
      <><Statements data={summary.data} /><CashForm parties={summary.data.parties} firstPage={() => setOffset(0)} /><VoucherForm /></>}
    <section className="panel ledger-panel"><h2>دفتر روزنامه</h2>
      {journals.isPending ? <p role="status">در حال دریافت اسناد…</p> : journals.isError ?
        <div className="inline-error" role="alert">دریافت اسناد این کسب‌وکار ناموفق بود: {journals.error.message} <button onClick={() => void journals.refetch()}>تلاش دوباره</button></div> :
        journals.data.length ? journals.data.slice(0, pageSize).map(j => <details key={j.id}>
          <summary>سند {numberFa(j.id)} · {sources[j.source] ?? j.source}{j.source_id != null && ` ${numberFa(j.source_id)}`} · {j.description}
            {' · '}<time dateTime={j.created_at}>{new Date(j.created_at).toLocaleString('fa-IR')}</time></summary><Lines rows={j.lines} /></details>) : <p>سندی در این صفحه نیست.</p>}
      <nav className="ledger-pages" aria-label="صفحات دفتر روزنامه">
        <button className="button secondary" disabled={!offset} onClick={() => setOffset(n => Math.max(0, n - pageSize))}>صفحهٔ قبل</button>
        <span>صفحهٔ {numberFa(offset / pageSize + 1)}</span>
        <button className="button secondary" disabled={!journals.isSuccess || journals.data.length <= pageSize} onClick={() => setOffset(n => n + pageSize)}>صفحهٔ بعد</button>
      </nav>
    </section>
    {summary.isSuccess && <AccountLedger />}
  </div>
}
