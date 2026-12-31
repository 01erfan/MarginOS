import { expect, it } from 'vitest'
import { salesWindow } from './SalesTrend'

it('renders consecutive UTC days and preserves the exact daily revenue from the server', () => {
  const pts = salesWindow([{date:'2025-12-31',net_revenue:'9999999999999999.99'}, {date:'2026-01-03',net_revenue:'0.00'}, {date:'2025-12-01',net_revenue:'5.00'}],7,'2026-01-03')
  expect(pts).toHaveLength(7)
  expect(pts[0].date).toBe('2025-12-28')
  expect(pts[3].amount).toBe('9999999999999999.99')
  expect(pts[5]).toMatchObject({amount:'0.00',recorded:false})
  expect(pts[6]).toMatchObject({amount:'0.00',recorded:true})
})

it('does not insert a sale in an empty 30-day window', () => {
  const pts = salesWindow([],30,'2024-03-01')
  expect(pts).toHaveLength(30)
  expect(pts[28].date).toBe('2024-02-29')
  expect(pts.some(p=>p.recorded)).toBe(false)
})
