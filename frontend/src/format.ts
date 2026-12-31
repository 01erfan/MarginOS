const currencyFormat = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 })
export const toman = (value: number | string | null | undefined) => {
  if (value == null || (typeof value === 'string' && !/^-?\d+(\.\d+)?$/.test(value))) return 'نامشخص'
  return `${currencyFormat.format(value as number | Intl.StringNumericLiteral)} تومان`
}
export const numberFa = (value: number | null | undefined, digits = 0) => value == null ? '—' : new Intl.NumberFormat('fa-IR', { maximumFractionDigits: digits }).format(value)
