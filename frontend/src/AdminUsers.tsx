import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { numberFa, request } from './api'

type User = { id: number; email: string; role: string; business_name: string; tenant_id: number }
const limit = 25

export default function AdminUsers({ token }: { token: string }) {
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const params = new URLSearchParams({ q: search.trim(), limit: String(limit), offset: String(offset) })
  const query = useQuery({
    queryKey: ['admin-users', params.toString()], gcTime: 0, retry: false,
    queryFn: ({ signal }) => {
      if (localStorage.getItem('marginos-token') !== token) throw new Error('نشست کاربری تغییر کرده است.')
      return request<{ total: number; users: User[] }>(`/api/admin/users?${params}`, { signal, cache: 'no-store' })
    },
  })
  return <section className="panel list-panel" aria-label="فهرست کاربران سامانه">
    <div className="list-toolbar"><label className="search-field">
      <input type="search" aria-label="جست‌وجوی کاربران" placeholder="جست‌وجوی کاربران" value={search} onChange={e => { setSearch(e.target.value); setOffset(0) }} />
    </label></div>
    {query.isError ? <p className="error-banner" role="alert">دریافت فهرست کاربران ناموفق بود.
      <button onClick={() => void query.refetch()}>تلاش دوباره</button></p> : !query.data ?
      <p role="status">در حال دریافت کاربران…</p> : <>
        {query.data.users.length ? <div className="table-wrap"><table><thead><tr>
          <th>شناسهٔ کاربر</th><th>ایمیل</th><th>نقش</th><th>نام کسب‌وکار</th><th>شناسهٔ کسب‌وکار</th>
        </tr></thead><tbody>{query.data.users.map(user => <tr key={user.id}>
          <td>{user.id}</td><td><bdi dir="ltr">{user.email}</bdi></td><td>{user.role === 'Owner' ? 'مالک' : user.role}</td>
          <td>{user.business_name}</td><td>{user.tenant_id}</td>
        </tr>)}</tbody></table></div> : <p role="status">کاربری پیدا نشد.</p>}
        <nav className="table-pagination" aria-label="صفحات کاربران">
          <span>تعداد کاربران: {numberFa(query.data.total)} · صفحهٔ {numberFa(offset / limit + 1)}</span>
          <div><button disabled={!offset} onClick={() => setOffset(offset - limit)}>قبلی</button>
            <button disabled={offset + limit >= query.data.total} onClick={() => setOffset(offset + limit)}>بعدی</button></div>
        </nav>
      </>}
  </section>
}
