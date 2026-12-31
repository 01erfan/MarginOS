// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import FinancePage from './FinancePage'

const line = { account: 'cash', label: 'حساب صندوق', debit: '12.34', credit: '0', balance: '12.34' }
const summary = { cash: '12.34', receivables: '5', payables: '3', inventory: '2', assets: '19.34', liabilities: '3', equity: '16.34',
  revenue: '6', cogs: '2', expenses: '1', profit: '3', balanced: true, trial_balance: [line], parties: [
    { contact_id: 1, kind: 'customer', name: 'Customer', balance: '12.34' }, { contact_id: 2, kind: 'supplier', name: 'Supplier', balance: '12.34' }] }
const journal = (id: number) => ({ id, source: 'sale', source_id: 99, description: `Journal ${id}`, created_at: '2026-01-01T00:00:00Z', lines: [line] })
const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
  const {pathname, searchParams} = new URL(url)
  if (init?.method === 'POST') return Response.json({ recorded: true })
  if (pathname.endsWith('/summary')) return Response.json(summary)
  if (pathname.endsWith('/ledger')) return Response.json({ snapshot: 0, total_count: 0, opening_balance: '0.00', closing_balance: '0.00', total_debit: '0.00', total_credit: '0.00', rows: [] })
  if (pathname.endsWith('/journals')) return Response.json(searchParams.get('offset') === '0' ? Array.from({length:21}, (_,i) => journal(21-i)) : [journal(1)])
  if (pathname.includes('/contacts/')) return Response.json(pathname.endsWith('/supplier') ? [{ id: 2, name: 'Supplier' }] : [{ id: 1, name: 'Customer' }])
  return new Promise<Response>(() => {})
})
let host: HTMLDivElement, root: ReturnType<typeof createRoot>, client: QueryClient
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
  client = new QueryClient({defaultOptions: {queries: {retry: false, staleTime: Infinity}}})
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.stubGlobal('fetch', fetcher); vi.stubGlobal('ResizeObserver', class {observe() {} disconnect() {}})
  localStorage.setItem('marginos-token', 'test')
})
afterEach(async () => {
  await act(() => root.unmount()); host.remove(); client.clear(); localStorage.clear(); fetcher.mockClear(); vi.restoreAllMocks(); vi.unstubAllGlobals()
})
const mount = (app = false) => act(() => root.render(<QueryClientProvider client={client}>{app ? <App /> : <FinancePage />}</QueryClientProvider>))
const button = (text: string) => [...host.querySelectorAll('button')].find(b => b.textContent === text)!
const field = (text: string) => [...host.querySelectorAll('label')].find(l => l.firstChild?.textContent === text)!.querySelector('input,select') as HTMLInputElement | HTMLSelectElement
const change = async (label: string, value: string) => act(() => {
  const el = field(label)
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
})
const click = (text: string) => act(() => button(text).click())
const waitFor = async (check: () => void) => vi.waitFor(async () => { await act(async () => { await new Promise(r => setTimeout(r, 0)) }); check() })
const posts = () => fetcher.mock.calls.filter(([, init]) => init?.method === 'POST')

it('renders ledger statements, expands posting details and pages without repeating the lookahead row', async () => {
  await mount()
  await waitFor(() => expect(host.querySelectorAll('details')).toHaveLength(20))
  for (const title of ['ترازنامه', 'صورت سود و زیان', 'تراز آزمایشی', 'ماندهٔ طرف حساب‌ها', 'Customer', 'پیش از آن بازسازی نشده‌اند']) expect(host.textContent).toContain(title)
  await act(() => host.querySelector('summary')!.click())
  expect(host.querySelector('details')?.open).toBe(true)
  expect(host.querySelector('details td')?.textContent).toContain('۱۲٫۳۴')
  await click('صفحهٔ بعد'); await waitFor(() => expect(host.querySelector('summary')?.textContent).toContain('Journal 1'))
  expect(button('صفحهٔ بعد').disabled).toBe(true); expect(button('صفحهٔ قبل').disabled).toBe(false)
  expect(fetcher.mock.calls.some(([url]) => url.endsWith('limit=21&offset=20'))).toBe(true)
})

it.each(['receipt','payment','expense','capital'])('only sends confirmed %s with the applicable contact and refreshes the ledger', async kind => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  await mount(); await waitFor(() => expect(button('بررسی و ثبت سند')).toBeTruthy())
  await change('نوع سند', kind); await change('مبلغ (تومان)', '۱۲٫۳۴'); await change('شرح سند', '  آزمون  ')
  if (kind === 'receipt' || kind === 'payment') {
    expect(button('بررسی و ثبت سند').disabled).toBe(true)
    const id = kind === 'payment' ? '2' : '1'
    await waitFor(() => expect(host.querySelector(`option[value="${id}"]`)).not.toBeNull())
    await change(kind === 'payment' ? 'تأمین‌کننده' : 'مشتری', id)
    await change('مبلغ (تومان)', '12.35'); expect(button('بررسی و ثبت سند').disabled).toBe(true)
    await change('مبلغ (تومان)', '۱۲٫۳۴')
  }
  await click('بررسی و ثبت سند'); expect(posts()).toHaveLength(0); expect(confirm).toHaveBeenCalledTimes(1)
  await click('بررسی و ثبت سند'); await waitFor(() => expect(host.textContent).toContain('سند نقدی ثبت شد.'))
  expect(posts()).toHaveLength(1)
  expect(posts()[0][0]).toMatch(/\/api\/accounting\/cash$/)
  expect(JSON.parse(posts()[0][1]!.body as string)).toEqual({ kind, amount: '12.34', description: 'آزمون', ...(kind === 'payment' ? {contact_id: 2} : kind === 'receipt' ? {contact_id: 1} : {}) })
  for (const path of ['summary','journals']) expect(fetcher.mock.calls.filter(([url]) => url.includes(`/accounting/${path}`))).toHaveLength(2)
})

it('shows loading, then tenant errors without substituting zero balances or enabling cash writes', async () => {
  let deny!: (value: Response) => void
  fetcher.mockImplementationOnce(() => new Promise(resolve => { deny = resolve }))
  await mount(); expect(host.textContent).toContain('در حال دریافت صورت‌های مالی')
  deny(Response.json({ detail: 'Access denied' }, { status: 403 }))
  await waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('Access denied'))
  expect(host.querySelector('dl,form')).toBeNull(); expect(posts()).toHaveLength(0)
})

it.each([['فروش','مشتری','customer','1','sales'], ['خرید','تأمین‌کننده','supplier','2','purchases']])('sends credit and cash %s invoices without retaining stale parties', async (page, label, kind, id, endpoint) => {
  client.setQueryData(['products',''], [{id: 9, name:'نمونه', sale_price:'10', cost:'7', quantity:'2'}])
  const invalidation = vi.spyOn(client, 'invalidateQueries')
  await mount(true); await click(page)
  for (const method of ['credit','cash']) {
    await act(() => host.querySelector<HTMLButtonElement>('.heading-actions .button.primary')!.click())
    await change('کالا','9'); await change(page === 'فروش' ? 'تعداد' : 'تعداد خرید','1')
    await change('روش تسویه','credit')
    expect(button('ثبت اطلاعات').disabled).toBe(true)
    await waitFor(() => expect(host.querySelector(`option[value="${id}"]`)).not.toBeNull()); await change(label,id)
    if (method === 'cash') await change('روش تسویه','cash')
    await click('ثبت اطلاعات'); await waitFor(() => expect(host.querySelector('.modal-form')).toBeNull())
    const [url, init] = posts().at(-1)!
    expect(url).toMatch(new RegExp(`/api/${endpoint}$`)); const body = JSON.parse(init!.body as string)
    expect(body.payment_method).toBe(method); expect(body.contact_id).toBe(method === 'credit' ? Number(id) : undefined)
  }
  expect(fetcher.mock.calls.some(([url]) => url.endsWith(`/api/contacts/${kind}`))).toBe(true)
  expect(invalidation).toHaveBeenCalledWith({queryKey:['accounting']})
})
