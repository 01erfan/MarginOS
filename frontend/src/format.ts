export const toman = (value: number | string | null | undefined) => value == null ? 'نامشخص' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(Number(value))} تومان`
export const numberFa = (value: number | null | undefined, digits = 0) => value == null ? '—' : new Intl.NumberFormat('fa-IR', { maximumFractionDigits: digits }).format(value)
