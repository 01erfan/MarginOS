import { afterEach, expect, it, vi } from 'vitest'
import { checkOffer } from './QuoteDesk'
import { normalizeDigits } from './format'
import type { Product } from './api'

afterEach(() => vi.unstubAllGlobals())

it('normalizes Persian and Arabic decimal prices without converting to float', () => {
  expect(normalizeDigits(' ۹۹۹۹۹۹۹۹۹۹۹۹۹۹۹۹٫٩٨ ')).toBe('9999999999999999.98')
})

it.each([['75000', 20, 2], [null, 20, 1], ['0', 10, 2], ['75000', 0, 1]] as const)(
  'uses read-only calculations for cost %s and change %i', async (replacement_cost, change, count) => {
    const fetcher = vi.fn(async () => Response.json({}))
    vi.stubGlobal('fetch', fetcher)
    vi.stubGlobal('localStorage', {getItem: () => 'test'})
    await checkOffer({cost: '70000', replacement_cost} as Product, '68000', '15', change)
    expect(fetcher).toHaveBeenCalledTimes(count)
    expect(fetcher).toHaveBeenCalledWith(expect.stringMatching(/\/api\/pricing\/check$/), expect.objectContaining({
      body: JSON.stringify({cost: '70000', replacement_cost, sale_price: '68000', target_margin_percent: '15'}),
    }))
    if (count === 2) expect(fetcher).toHaveBeenCalledWith(expect.stringContaining(`/api/scenarios?purchase_increase_percent=${change}`), expect.anything())
  },
)
