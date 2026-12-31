import { useQuery } from '@tanstack/react-query'
import { request } from './api'

export type PartyKind = 'customer' | 'supplier'
type Contact = { id: number; name: string; phone: string; notes: string }
export const partyLabels = { customer: 'مشتری', supplier: 'تأمین‌کننده' }

export function useContacts(kind: PartyKind, enabled = true) {
  return useQuery({ queryKey: ['contacts', kind], enabled,
    queryFn: ({ signal }) => request<Contact[]>(`/api/contacts/${kind}`, { signal }) })
}

export function selectedContact(id: string, contacts?: Pick<Contact, 'id' | 'name'>[]) {
  return contacts?.find(c => Number.isSafeInteger(c.id) && c.id > 0 && String(c.id) === id)
}

export function settlement(method: 'cash' | 'credit', id: string, contacts?: Pick<Contact, 'id' | 'name'>[]) {
  if (method === 'cash') return { payment_method: method }
  const party = selectedContact(id, contacts)
  if (!party) throw new Error('طرف حساب معتبر انتخاب کنید.')
  return { payment_method: method, contact_id: party.id }
}

export function PartySelect({ kind, query, value, change }: {
  kind: PartyKind; query: ReturnType<typeof useContacts>; value: string; change: (id: string) => void
}) {
  const label = partyLabels[kind]
  return <>
    <label>{label}<select required value={value} disabled={!query.isSuccess || !query.data.length}
      onChange={e => change(e.target.value)}>
      <option value="">انتخاب {label}…</option>
      {query.isSuccess && query.data.map(c => <option key={c.id} value={c.id}>{c.name} · {c.id}</option>)}
    </select></label>
    {query.isPending && <p role="status">در حال دریافت فهرست {label}…</p>}
    {query.isError && <div className="inline-error" role="alert">خطا در دریافت فهرست {label}: {query.error.message} <button type="button" onClick={() => void query.refetch()}>تلاش دوباره</button></div>}
    {query.isSuccess && !query.data.length && <p>ابتدا یک {label} در بخش مخاطبان ثبت کنید.</p>}
  </>
}
