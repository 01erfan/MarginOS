import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { numberFa, request, toman } from './api'
import { normalizeDigits } from './format'

const accounts = { cash: 'وجه نقد', equity: 'سرمایه', expense: 'هزینه‌ها' }
type Row = { id: number; account: keyof typeof accounts; side: 'debit' | 'credit'; amount: string }
const initialRows = (): Row[] => [
  { id: 0, account: 'expense', side: 'debit', amount: '' },
  { id: 1, account: 'cash', side: 'credit', amount: '' },
]
const showTotal = (cents: bigint) => toman(`${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`)

export default function VoucherForm() {
  const [description, setDescription] = useState('')
  const [rows, setRows] = useState(initialRows)
  const nextId = useRef(2)
  const client = useQueryClient()
  const post = useMutation({
    mutationFn: (body: { description: string; lines: { account: string; debit: string; credit: string }[] }) =>
      request('/api/accounting/vouchers', { method: 'POST', body: JSON.stringify(body) }),
    retry: false,
    onSuccess: async () => {
      setDescription(''); setRows(initialRows())
      await client.invalidateQueries({ queryKey: ['accounting'] })
    },
  })

  const totals = { debit: 0n, credit: 0n }
  const net = { cash: 0n, equity: 0n, expense: 0n }
  let allPositive = true
  const lines = rows.map(({ account, side, amount }) => {
    const value = normalizeDigits(amount)
    const [whole, fraction = ''] = value.split('.')
    const cents = /^\d{1,16}(\.\d{1,2})?$/.test(value) ? BigInt(whole + fraction.padEnd(2, '0')) : 0n
    if (cents === 0n) allPositive = false
    totals[side] += cents
    net[account] += side === 'debit' ? cents : -cents
    return { account, debit: side === 'debit' ? value : '0', credit: side === 'credit' ? value : '0' }
  })
  const validDescription = description.trim().length >= 3 && /\p{L}/u.test(description)
  const issue = !allPositive ? 'در هر سطر مبلغی مثبت با حداکثر ۱۶ رقم صحیح و دو رقم اعشار وارد کنید.'
    : totals.debit !== totals.credit ? 'جمع بدهکار و بستانکار باید برابر باشد.'
    : !Object.values(net).some(n => n !== 0n) ? 'سند باید ماندهٔ دست‌کم یک حساب را تغییر دهد.'
    : !validDescription ? 'شرح سند باید حداقل سه نویسه و شامل توضیح متنی باشد.' : ''
  function edit(id: number, patch: Partial<Omit<Row, 'id'>>) {
    setRows(old => old.map(row => row.id === id ? { ...row, ...patch } : row))
  }

  return <section className="panel ledger-panel" aria-labelledby="voucher-title">
    <h2 id="voucher-title">سند حسابداری دستی</h2>
    <p>فقط حساب‌های نقد، سرمایه و هزینه مجازند. برای تغییر موجودی کالا یا ماندهٔ مشتری و تأمین‌کننده، از خرید، فروش یا تسویه استفاده کنید.</p>
    <form className="modal-form ledger-form" onChange={() => post.reset()} onSubmit={e => {
      e.preventDefault()
      if (!issue && !post.isPending) post.mutate({ description: description.trim(), lines })
    }}>
      <fieldset disabled={post.isPending}>
        <label>شرح سند دستی<input required minLength={3} maxLength={500} value={description}
          onChange={e => setDescription(e.target.value)} /></label>
        {rows.map((row, i) => <fieldset key={row.id}>
          <legend>سطر {numberFa(i + 1)}</legend>
          <label>حساب<select value={row.account} onChange={e => edit(row.id, { account: e.target.value as Row['account'] })}>
            {Object.entries(accounts).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
          </select></label>
          <label>ستون سند<select value={row.side} onChange={e => edit(row.id, { side: e.target.value as Row['side'] })}>
            <option value="debit">بدهکار</option><option value="credit">بستانکار</option>
          </select></label>
          <label>مبلغ (تومان)<input required dir="ltr" inputMode="decimal" maxLength={19} value={row.amount}
            onChange={e => edit(row.id, { amount: e.target.value })} /></label>
          <button className="button secondary" type="button" disabled={rows.length <= 2} onClick={() => {
            post.reset(); setRows(old => old.filter(r => r.id !== row.id))
          }}>حذف سطر {numberFa(i + 1)}</button>
        </fieldset>)}
        <button className="button secondary" type="button" disabled={rows.length >= 20} onClick={() => {
          const id = nextId.current++
          post.reset(); setRows(old => [...old, { id, account: 'expense', side: 'debit', amount: '' }])
        }}>افزودن سطر</button>
        <p>جمع بدهکار: {showTotal(totals.debit)} · جمع بستانکار: {showTotal(totals.credit)}</p>
        {issue && <small>{issue}</small>}
        <button className="button primary" disabled={!!issue || post.isPending}>{post.isPending ? 'در حال ثبت…' : 'ثبت سند دستی'}</button>
      </fieldset>
    </form>
    {post.isSuccess && <p role="status">سند دستی در دفتر روزنامه ثبت شد.</p>}
    {post.isError && <p className="inline-error" role="alert">خطا در ثبت سند: {post.error.message}</p>}
  </section>
}
