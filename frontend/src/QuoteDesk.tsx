import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Product, request, toman } from './api'
import './quote-desk.css'

type Quote = { historical_profit: string; replacement_profit: string | null; target_price: string; status: Product['pricing_status']; reason: string }
type Scenario = { after_profit: string; change: string }
const statuses = { safe: 'حاشیه هدف تأمین می‌شود', warning: 'زیر حاشیه هدف', critical: 'زیان جایگزینی', insufficient_data: 'هزینه جایگزینی نامشخص' }

export function normalizeDigits(text: string) {
  return text.trim().replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632)).replace(/٫/g, '.')
}

export async function checkOffer(product: Product, price: string, margin: string, increase: number, signal?: AbortSignal) {
  const body = JSON.stringify({cost: product.cost, replacement_cost: product.replacement_cost,
    sale_price: price, target_margin_percent: margin})
  const options = {method: 'POST', body, signal}
  const [quote, scenario] = await Promise.all([
    request<Quote>('/api/pricing/check', options),
    product.replacement_cost !== null && increase > 0
      ? request<Scenario>(`/api/scenarios?purchase_increase_percent=${increase}`, options) : null,
  ])
  return {quote, scenario}
}

export function QuoteDesk({ product, products, select }: { product: Product; products: Product[]; select: (id: number) => void }) {
  const [price, setPrice] = useState(product.sale_price)
  const [margin, setMargin] = useState('15')
  const [increase, setIncrease] = useState(20)
  const [submitted, setSubmitted] = useState(false)
  const valid = /^\d{1,16}(\.\d{1,2})?$/.test(normalizeDigits(price)) && /^\d{1,2}(\.\d{1,2})?$/.test(normalizeDigits(margin))
  const result = useQuery({queryKey: ['offer-preview', product.id, product.cost, product.replacement_cost, price, margin, increase],
    queryFn: ({signal}) => checkOffer(product, normalizeDigits(price), normalizeDigits(margin), increase, signal),
    enabled: submitted && valid, retry: false})
  return <section className="panel quote-desk" aria-labelledby="quote-heading">
    <span className="section-kicker">پیش از معامله</span>
    <h2 id="quote-heading">میز مذاکرهٔ فروش</h2>
    <p>قیمت نهایی پیشنهادی مشتری را برای یک واحد وارد کنید؛ این بررسی نه فاکتور می‌سازد و نه موجودی را تغییر می‌دهد.</p>
    <form onSubmit={e => {e.preventDefault(); if (valid) {setSubmitted(true); if (result.isError) void result.refetch()}}}>
      <div className="quote-fields">
        <label>کالای مورد مذاکره<select value={product.id} onChange={e => select(Number(e.target.value))}>
          {products.map(p => <option key={p.id} value={p.id}>{p.name}{p.sku && ` · ${p.sku}`}</option>)}
        </select></label>
        <label>قیمت نهایی هر {product.unit} پس از تخفیف (تومان)<input required inputMode="decimal" dir="ltr" value={price} onChange={e=>{setSubmitted(false);setPrice(e.target.value)}} /></label>
        <label>حاشیه سود هدف (درصد)<input required inputMode="decimal" dir="ltr" value={margin} onChange={e=>{setSubmitted(false);setMargin(e.target.value)}} /></label>
        <label>افزایش فرضی هزینهٔ جایگزینی<select disabled={product.replacement_cost===null} value={increase} onChange={e=>{setSubmitted(false);setIncrease(Number(e.target.value))}}>
          <option value={0}>بدون افزایش</option><option value={10}>۱۰ درصد</option><option value={20}>۲۰ درصد</option><option value={30}>۳۰ درصد</option>
        </select></label>
      </div>
      {!valid && <small>قیمت غیرمنفی و حاشیهٔ هدف کمتر از ۱۰۰ درصد وارد کنید؛ حداکثر دو رقم اعشار.</small>}
      <button className="button primary" disabled={!valid || (submitted && result.isFetching)}>بررسی پیشنهاد</button>
    </form>
    <div aria-live="polite">{submitted && (result.isFetching ? <p>در حال محاسبه…</p> : result.isError ? <p role="alert">{result.error.message}</p> : result.data && <>
      <h3 className={result.data.quote.status==='critical'?'negative':undefined}>{statuses[result.data.quote.status]}</h3>
      <p>{result.data.quote.reason}</p>
      <dl>
        <div><dt>سود تاریخی هر واحد</dt><dd>{toman(result.data.quote.historical_profit)}</dd></div>
        <div><dt>سود جایگزینی هر واحد</dt><dd>{toman(result.data.quote.replacement_profit)}</dd></div>
        <div><dt>قیمت هدف با بهای {product.replacement_cost===null?'تاریخی':'جایگزینی'}</dt><dd>{toman(result.data.quote.target_price)}</dd></div>
        {result.data.scenario && <div><dt>سود جایگزینی با افزایش {increase.toLocaleString('fa-IR')}٪ هزینه</dt><dd>{toman(result.data.scenario.after_profit)}</dd></div>}
      </dl>
      {result.data.scenario && <small>فرض سناریو: قیمت پیشنهادی فروش ثابت می‌ماند. تغییر سود هر واحد: <bdi>{toman(result.data.scenario.change)}</bdi>.</small>}
    </>)}</div>
  </section>
}
