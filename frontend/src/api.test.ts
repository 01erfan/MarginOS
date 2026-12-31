import { afterEach, expect, it, vi } from 'vitest'
import { request } from './api'

afterEach(() => vi.unstubAllGlobals())

it('shows the affected field for validation failures without echoing the input', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null })
  vi.stubGlobal('fetch', async () => Response.json({ detail: [{ loc: ['body', 'password'], input: 'private' }] }, { status: 422 }))
  await expect(request('/api/auth/register')).rejects.toThrow('مقدار نامعتبر: رمز عبور')
})
