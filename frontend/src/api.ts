export { numberFa, toman } from './format'
export const API = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'
export type Product = { id: number; sku: string; name: string; category: string; unit: string; quantity: string; min_quantity: string; cost: string; replacement_cost: string | null; sale_price: string; replacement_margin_percent: string | null; target_price: string | null; pricing_status: 'safe' | 'warning' | 'critical' | 'insufficient_data' }
export type CriticalProduct = { id: number; name: string; quantity: string; sale_price: string; replacement_cost: string }
export type Dashboard = { sales_total: string; historical_profit: string; replacement_profit: string | null; replacement_priced_sales: number; inventory_value: string; low_stock_count: number; critical_products: { id: number; name: string; quantity: string; sale_price: string; replacement_cost: string }[]; product_count: number; sale_count: number }
export type SaleResult = { id: number; product: string; historical_profit: string; replacement_profit: string | null; net_revenue: string; created_at?: string }
export type InventoryMovement = { id: number; product_id: number; kind: string; quantity: string; unit_cost: string; reference: string; created_at: string }

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('marginos-token')
  const response = await fetch(`${API}${path}`, { ...options, headers: {
    'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers,
  } })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.detail ?? `خطای ارتباط با سرور (${response.status})`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}
