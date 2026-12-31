// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import App from "./App";
import type { Product } from "./api";
import ReorderList from "./ReorderList";

const product = (id: number, quantity: string, min_quantity: string): Product => ({
  id, name: `کالا ${id}`, quantity, min_quantity, unit: "متر", sku: `SKU-${id}`,
  category: "", cost: "120", sale_price: "150", replacement_cost: null,
  replacement_margin_percent: null, target_price: null, pricing_status: "insufficient_data",
});

function list(products: Product[], status: "success" | "pending" | "error" = "success") {
  return renderToStaticMarkup(<ReorderList products={products} status={status} onPurchase={vi.fn()} />);
}

it("includes equality and zero thresholds, prioritizes stockouts, and preserves decimal units", () => {
  const html = list([product(1, "1.025", "1.025"), product(2, "0.001", "1"), product(3, "0", "0"),
    product(4, "999999999999999.999", "999999999999999.998")]);
  expect(html.indexOf("SKU-3")).toBeLessThan(html.indexOf("SKU-2"));
  expect(html.indexOf("SKU-2")).toBeLessThan(html.indexOf("SKU-1"));
  expect(html).toContain("ناموجود");
  expect(html).toContain("زیر حد سفارش");
  expect(html).toContain("در حد سفارش</td>");
  expect(html).toContain("۱٫۰۲۵ متر");
  expect(html).toContain("۰٫۰۰۱ متر");
  expect(html).not.toContain("SKU-4");
});

it("qualifies even an empty result at the 200-product cap", () => {
  const html = list(Array.from({ length: 200 }, (_, i) => product(i, "2", "1")));
  expect(html).toContain("۰ کالا در حد سفارش یا پایین‌تر");
  expect(html).toContain("فقط ۲۰۰ کالای دریافت‌شده");
  expect(html).not.toContain("<table");
  expect(list([])).not.toContain("فقط ۲۰۰");
});

it.each(["pending", "error"] as const)("does not report counts or offer stale actions when %s", status => {
  const html = list([product(1, "0", "1")], status);
  expect(html).toContain(status === "pending" ? 'role="status"' : 'role="alert"');
  expect(html).not.toContain("کالا بررسی شد");
  expect(html).not.toContain("فرم خرید");
});

it("opens the selected purchase draft without writing or carrying selection to ordinary purchases", async () => {
  const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  localStorage.setItem("marginos-token", "test");
  const client = new QueryClient();
  client.setQueryData(["products", ""], [product(1, "0", "1"), product(2, "2", "2")]);
  const host = document.createElement("div");
  const root = createRoot(host);
  const click = async (button: HTMLButtonElement | undefined) => {
    expect(button).toBeDefined();
    await act(() => button!.click());
  };
  const byText = (label: string) => [...host.querySelectorAll("button")].find(b => b.textContent === label);
  try {
    await act(() => root.render(<QueryClientProvider client={client}><App /></QueryClientProvider>));
    await click(byText("موجودی و گردش"));
    await click(host.querySelector<HTMLButtonElement>('[aria-label="فرم خرید کالا 2"]') ?? undefined);
    expect(host.querySelector("select")?.value).toBe("2");
    expect(host.querySelector<HTMLInputElement>('.modal-form input[type="number"]')?.value).toBe("");
    await click(byText("انصراف"));
    await click(byText("خرید"));
    await click(host.querySelector<HTMLButtonElement>(".heading-actions .button.primary") ?? undefined);
    expect(host.querySelector("select")?.value).toBe("");
    expect(fetchMock.mock.calls).not.toEqual([]);
    expect(fetchMock.mock.calls.every(call => !(call as RequestInit[])[1]?.method)).toBe(true);
  } finally {
    await act(() => root.unmount());
    client.clear();
    localStorage.clear();
    vi.unstubAllGlobals();
  }
});
