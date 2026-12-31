import { describe, expect, it } from 'vitest'
import { numberFa, toman } from './format'

describe('Persian financial display', () => {
  it('formats Toman values with Persian digits', () => {
    expect(toman(1_000_000)).toBe('۱٬۰۰۰٬۰۰۰ تومان')
  })

  it('keeps missing financial inputs explicitly unknown', () => {
    expect(toman(null)).toBe('نامشخص')
    expect(numberFa(undefined)).toBe('—')
  })

  it('supports fractional quantities for inventory', () => {
    expect(numberFa(2.75, 2)).toBe('۲٫۷۵')
  })
})
