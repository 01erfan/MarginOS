import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { numberFa, request, toman } from './api'
import './sales-trend.css'

type Daily = { date: string; net_revenue: string }
const dateLabel = new Intl.DateTimeFormat('fa-IR', {day:'numeric', month:'short', timeZone:'UTC'})
const axisLabel = new Intl.NumberFormat('fa-IR', {notation:'compact', maximumFractionDigits:2})
const dayMs = 86_400_000

export function salesWindow(rows: Daily[], days: 7 | 30, today: string) {
  const amounts = new Map(rows.map(row => [row.date, row.net_revenue]))
  const end = Date.parse(today + 'T00:00:00Z')
  return Array.from({length:days}, (_, i) => {
    const time = end - (days - 1 - i) * dayMs
    const date = new Date(time).toISOString().slice(0,10)
    return {date, label:dateLabel.format(time), amount:amounts.get(date) ?? '0.00', recorded:amounts.has(date)}
  })
}

export function SalesTrend() {
  const [days, setDays] = useState<7 | 30>(7)
  const [selected, select] = useState('')
  const today = new Date().toISOString().slice(0,10)
  // The last 30 recorded days cover every possible sale within 30 calendar days.
  const query = useQuery({queryKey:['sales-daily', today], queryFn: ({signal}) =>
    request<Daily[]>('/api/analytics/sales-daily?limit=30', {signal})})
  const points = salesWindow(query.data ?? [], days, today)
  const active = points.find(p => p.date === selected) ?? points[points.length - 1]
  const peak = Math.max(...points.map(p => Number(p.amount)))
  const step = peak > 0 ? 10 ** Math.floor(Math.log10(peak)) : 1
  const ceiling = Math.max(1, Math.ceil(peak / step) * step)
  const hasInvoices = points.some(p => p.recorded)
  return <article className="panel chart-panel sales-trend" aria-label="روند فروش روزانه">
    <header><div><span className="section-kicker">نبض فروش</span><h2>روند فروش روزانه</h2></div>
      <div className="trend-period" role="group" aria-label="بازهٔ نمایش فروش">{([7,30] as const).map(n =>
        <button type="button" key={n} aria-pressed={n === days} onClick={() => {setDays(n); select('')}}>{numberFa(n)} روز</button>)}</div>
    </header>
    {query.isError ? <p role="alert">دریافت آمار فروش ناموفق بود. <button onClick={() => void query.refetch()}>تلاش دوباره</button></p> :
      query.isPending ? <p role="status">در حال دریافت فروش روزانه…</p> : <>
        <p className="trend-range">{points[0].label} تا {points.at(-1)?.label} · فروش پس از تخفیف، به تومان</p>
        {!hasInvoices ? <p className="trend-empty">در این بازه فاکتور فروشی ثبت نشده است.</p> : <>
          <div className="trend-plot" dir="ltr"><div className="trend-axis" aria-hidden="true">{[ceiling,ceiling/2,0].map(n=><span key={n}>{axisLabel.format(n)}</span>)}</div>
            <div className="trend-columns" role="group" aria-label="فروش هر روز؛ برای جزئیات یک روز را انتخاب کنید" style={{gridTemplateColumns:`repeat(${days},minmax(0,1fr))`}}>
              {points.map(p => <button type="button" key={p.date} aria-label={`${p.label}، ${toman(p.amount)}`} aria-pressed={p.date===active.date}
                onFocus={() => select(p.date)} onPointerEnter={e => {if(e.pointerType==='mouse') select(p.date)}} onClick={() => select(p.date)}>
                <i aria-hidden="true" style={{height:`${100*Number(p.amount)/ceiling}%`}} />
              </button>)}
            </div>
          </div>
          <div className="trend-ticks" dir="ltr" aria-hidden="true">{[points[0],points[Math.floor(days/2)],points[days-1]].map(p=><bdi key={p.date}>{p.label}</bdi>)}</div>
          <div className="trend-readout"><span>{active.label}{!active.recorded && ' · بدون فاکتور'}</span><strong><bdi>{toman(active.amount)}</bdi></strong></div>
          <details><summary>جدول مبالغ روزانه</summary><div className="trend-table"><table><thead><tr><th>تاریخ</th><th>فروش خالص</th></tr></thead><tbody>{points.slice().reverse().map(p=><tr key={p.date}><th scope="row">{p.label}</th><td>{toman(p.amount)}</td></tr>)}</tbody></table></div></details>
        </>}
        <small>مبنای روزها: ساعت جهانی (UTC)، مطابق تاریخ ثبت فاکتور.</small>
      </>}
  </article>
}
