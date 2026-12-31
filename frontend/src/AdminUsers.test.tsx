// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'

const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
const host = document.createElement('div')
let root: ReturnType<typeof createRoot>
const button = (name: string) => [...host.querySelectorAll('button')].find(b => b.textContent === name)
const pending = () => new Promise<Response>(() => {})
const row = { id: 6, tenant_id: 17, email: 'private@example.com', role: 'Owner', business_name: 'فروشگاه نمونه' }

async function mount(admin: boolean | undefined, directory = (_url: URL): Promise<Response> => pending()) {
  localStorage.setItem('marginos-token', 'first')
  if (admin !== undefined) client.setQueryData(['me'], { role: 'Owner', is_platform_admin: admin })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const requests = vi.fn(directory)
  vi.stubGlobal('fetch', (input: string, options: RequestInit) => {
    const url = new URL(input)
    if (url.pathname !== '/api/admin/users') return pending()
    expect(options.method ?? 'GET').toBe('GET')
    return requests(url)
  })
  root = createRoot(host)
  await act(() => root.render(<QueryClientProvider client={client}><App /></QueryClientProvider>))
  return requests
}

afterEach(async () => {
  await act(() => root.unmount())
  client.clear(); localStorage.clear(); vi.unstubAllGlobals()
})

it.each([undefined, false])('hides the directory and never requests it for pending or owner-only access (%s)', async admin => {
  const requests = await mount(admin)
  expect(button('کاربران سامانه')).toBeUndefined()
  expect(requests).not.toHaveBeenCalled()
})

it('loads only on navigation, drops failed page data, retries and resets pagination on search', async () => {
  let resolve!: (response: Response) => void
  const requests = await mount(true, () => new Promise<Response>(r => { resolve = r }))
  const reply = async (body: unknown, status = 200) => {
    await act(async () => { resolve(Response.json(body, { status })); await new Promise(r => setTimeout(r, 10)) })
  }
  expect(requests).not.toHaveBeenCalled()
  await act(() => button('کاربران سامانه')!.click())
  expect(requests.mock.lastCall?.[0].search).toBe('?q=&limit=25&offset=0')
  expect(host.textContent).toContain('در حال دریافت کاربران')
  await reply({ total: 26, users: [row] })
  expect(host.querySelector('tbody')?.textContent).toContain(row.email)
  expect(button('قبلی')?.disabled).toBe(true)
  await act(() => button('بعدی')!.click())
  expect(requests.mock.lastCall?.[0].searchParams.get('offset')).toBe('25')
  expect(host.textContent).not.toContain(row.email)
  await reply({}, 503)
  expect(host.querySelector('[role=alert]')?.textContent).toContain('دریافت فهرست کاربران ناموفق بود')
  expect(host.querySelector('tbody')).toBeNull()
  await act(() => button('تلاش دوباره')!.click())
  await reply({ total: 26, users: [row] })
  expect(button('بعدی')?.disabled).toBe(true)
  const input = host.querySelector<HTMLInputElement>('input[type=search]')!
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'مینا&رضا')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(Object.fromEntries(requests.mock.lastCall![0].searchParams)).toEqual({ q: 'مینا&رضا', limit: '25', offset: '0' })
  await reply({ total: 0, users: [] })
  expect(host.textContent).toContain('کاربری پیدا نشد')
  expect(host.textContent).not.toContain(row.email)
})

it.each(['logout', 'replace'])('clears directory rows and cache on session %s, ignoring a late response', async change => {
  let finish!: (response: Response) => void
  const requests = await mount(true, () => Promise.resolve(Response.json({ total: 1, users: [row] })))
  await act(() => button('کاربران سامانه')!.click())
  await vi.waitFor(() => expect(host.textContent).toContain(row.email))
  requests.mockImplementationOnce(() => new Promise(r => { finish = r }))
  void client.invalidateQueries({ queryKey: ['admin-users'] })
  await act(() => {
    if (change === 'logout') host.querySelector<HTMLButtonElement>('button[title="خروج"]')!.click()
    else {
      localStorage.setItem('marginos-token', 'second')
      window.dispatchEvent(new StorageEvent('storage', { key: 'marginos-token', newValue: 'second' }))
    }
  })
  await act(async () => { finish(Response.json({ total: 1, users: [row] })) })
  expect(host.textContent).not.toContain(row.email)
  expect(button('کاربران سامانه')).toBeUndefined()
  expect(client.getQueriesData({ queryKey: ['admin-users'] })).toEqual([])
  expect(requests).toHaveBeenCalledTimes(2)
})
