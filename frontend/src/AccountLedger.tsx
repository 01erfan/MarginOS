import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { API, numberFa, request, toman } from './api'

const accounts = {
  cash: 'وجه نقد', ar: 'حساب‌های دریافتنی', inventory: 'موجودی کالا', ap: 'حساب‌های پرداختنی',
  equity: 'سرمایه', sales: 'درآمد فروش', cogs: 'بهای تمام‌شده کالای فروش‌رفته', expense: 'هزینه‌ها',
}
type Report = {
  snapshot: number; total_count: number; opening_balance: string; closing_balance: string; total_debit: string; total_credit: string
  rows: { posting_id: number; journal_id: number; created_at: string; description: string; debit: string; credit: string; balance: string }[]
}
const size = 20
const path = '/api/accounting/ledger'

export default function AccountLedger() {
  const [account, setAccount] = useState('cash')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState<{ offset: number; snapshot?: number }>({ offset: 0 })
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const client = useQueryClient()
  const valid = !from || !to || from <= to
  const params = new URLSearchParams({ account })
  if (from) params.set('from_date', from)
  if (to) params.set('to_date', to)
  if (page.snapshot !== undefined) params.set('snapshot', String(page.snapshot))
  const query = useQuery({ queryKey: ['accounting', 'ledger', params.toString(), page.offset], enabled: valid,
    queryFn: ({ signal }) => request<Report>(`${path}?${params}&limit=${size}&offset=${page.offset}`, { signal }) })
  const data = valid ? query.data : undefined
  function resetPage() { setPage({ offset: 0 }); setDownloadError('') }

  async function download() {
    if (!data || downloading) return
    setDownloading(true); setDownloadError('')
    try {
      const token = localStorage.getItem('marginos-token')
      if (!token) throw new Error('برای دریافت فایل وارد حساب شوید.')
      const filters = new URLSearchParams(params)
      filters.set('snapshot', String(data.snapshot))
      const response = await fetch(`${API}${path}.csv?${filters}`, { headers: { Authorization: `Bearer ${token}` } })
      if (!response.ok) throw new Error(`خطا در دریافت فایل (${numberFa(response.status)})`)
      const blob = await response.blob()
      if (token !== localStorage.getItem('marginos-token')) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url; link.download = `ledger-${account}.csv`; link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) { setDownloadError(error instanceof TypeError ? 'ارتباط با سرور برقرار نشد.' : String(error instanceof Error ? error.message : error)) }
    finally { setDownloading(false) }
  }

  return <section className="panel ledger-panel" dir="rtl" aria-label="دفتر کل حساب">
    <h2>دفتر کل حساب</h2>
    <p>تاریخ‌ها میلادی و بر اساس ساعت جهانی (UTC) هستند. هر دو روز ابتدا و انتها در گزارش می‌آیند. تاریخ خالی یعنی بدون محدودیت.</p>
    <div className="modal-form ledger-form"><fieldset disabled={downloading}><legend>محدوده گزارش</legend>
      <label>حساب<select value={account} onChange={e => { setAccount(e.target.value); resetPage() }}>
        {Object.entries(accounts).map(([code, label]) => <option key={code} value={code}>{label} ({code})</option>)}</select></label>
      <label>از تاریخ میلادی<input type="date" dir="ltr" lang="en-CA" value={from} onChange={e => { setFrom(e.target.value); resetPage() }} /></label>
      <label>تا تاریخ میلادی<input type="date" dir="ltr" lang="en-CA" value={to} onChange={e => { setTo(e.target.value); resetPage() }} /></label>
    </fieldset></div>
    {!valid ? <p role="alert">تاریخ پایان نباید پیش از تاریخ شروع باشد.</p> : query.isError ?
      <p role="alert">دریافت گزارش ناموفق بود: {query.error.message} <button onClick={() => void query.refetch()}>تلاش دوباره</button></p> : !data ?
      <p role="status">در حال دریافت دفتر کل…</p> : <>
        <p>مبالغ به تومان است. ماندهٔ مثبت بدهکار و ماندهٔ منفی بستانکار است.</p>
        <dl>{[['مانده اول دوره', data.opening_balance], ['جمع بدهکار دوره', data.total_debit], ['جمع بستانکار دوره', data.total_credit], ['مانده پایان دوره', data.closing_balance]].map(([label, value]) =>
          <div className="settings-row" key={label}><dt>{label}</dt><dd>{toman(value)}</dd></div>)}</dl>
        {data.rows.length ? <div className="table-wrap"><table><thead><tr>
          {['تاریخ و ساعت میلادی (UTC)', 'شماره سند', 'شرح', 'بدهکار', 'بستانکار', 'مانده پس از ثبت'].map(label => <th key={label}>{label}</th>)}
        </tr></thead><tbody>{data.rows.map(r => <tr key={r.posting_id}>
          <td><time dir="ltr" dateTime={r.created_at}>{r.created_at.slice(0, 19).replace('T', ' ')}</time></td><td>{numberFa(r.journal_id)}</td>
          <td>{r.description}</td><td>{toman(r.debit)}</td><td>{toman(r.credit)}</td><td>{toman(r.balance)}</td>
        </tr>)}</tbody></table></div> : <p>در این بازه گردشی برای حساب ثبت نشده است.</p>}
        <nav className="ledger-pages" aria-label="صفحات دفتر کل">
          <button className="button secondary" disabled={!page.offset} onClick={() => setPage({ offset: page.offset - size, snapshot: data.snapshot })}>صفحهٔ قبل</button>
          <span>صفحهٔ {numberFa(page.offset / size + 1)} از {numberFa(Math.max(1, Math.ceil(data.total_count / size)))}</span>
          <button className="button secondary" disabled={page.offset + size >= data.total_count} onClick={() => setPage({ offset: page.offset + size, snapshot: data.snapshot })}>صفحهٔ بعد</button>
        </nav>
        <button className="button secondary" disabled={downloading} onClick={() => { resetPage(); void client.invalidateQueries({ queryKey: ['accounting', 'ledger'] }) }}>تازه‌سازی گزارش</button>
        <button className="button secondary" disabled={downloading} onClick={() => void download()}>{downloading ? 'در حال دریافت…' : 'دریافت CSV کل دوره'}</button>
      </>}
    {downloadError && <p role="alert" className="inline-error">{downloadError}</p>}
  </section>
}
