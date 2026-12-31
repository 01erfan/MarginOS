import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import App, { assistantHistory } from "./App";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([
  [undefined, "در حال بررسی اتصال…"],
  ["unhealthy", "خطا در اتصال به سامانه"],
  ["ok", "سامانه پاسخ‌گو است"],
] as const)("renders the current workspace, date and health (%s)", (status, label) => {
  vi.useFakeTimers();
  const today = new Date(2026, 11, 31, 12);
  vi.setSystemTime(today);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => key === "marginos-token" ? "test-token" : "Old shop",
  });
  const client = new QueryClient();
  client.setQueryData(["me"], { business_name: "Current shop" });
  if (status) client.setQueryData(["health"], { status });
  const html = renderToStaticMarkup(<QueryClientProvider client={client}><App /></QueryClientProvider>);
  expect(html).toContain("Current shop");
  expect(html).not.toContain("Old shop");
  expect(html).toContain(today.toLocaleDateString("fa-IR-u-ca-persian", { dateStyle: "long" }));
  expect(html).toContain(label);
  client.clear();
});

it("sends the newest six exchanges within API limits without changing the transcript", () => {
  const answer = "𐐀".repeat(4001);
  const messages = Array.from({ length: 7 }, (_, i) => [
    { role: "user" as const, content: `question ${i}` },
    { role: "assistant" as const, content: answer, sources: ["inventory"] },
  ]).flat();
  const history = assistantHistory(messages);
  expect(history).toHaveLength(12);
  expect(history[0]).toEqual({ role: "user", content: "question 1" });
  expect(history.at(-2)?.content).toBe("question 6");
  expect(history.at(-1)).toEqual({ role: "assistant", content: "𐐀".repeat(4000) });
  expect(messages).toHaveLength(14);
  expect(messages.at(-1)?.content).toBe(answer);
});
