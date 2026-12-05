import { validateIntent, buildTransactionsUrl } from "./validate";

const cases: [string, unknown][] = [
  ["good", { intent: "SEARCH_TRANSACTIONS", filters: { status: "FAILED", from: "2026-11-01", to: "2026-11-30" } }],
  ["unknown", { intent: "UNKNOWN", filters: {} }],
  ["bad status", { intent: "SEARCH_TRANSACTIONS", filters: { status: "REFUNDED" } }],
  ["Feb 31", { intent: "SEARCH_TRANSACTIONS", filters: { from: "2026-02-31" } }],
  ["backwards", { intent: "SEARCH_TRANSACTIONS", filters: { from: "2026-11-20", to: "2026-11-10" } }],
  ["garbage", "hello"],
];

for (const [name, input] of cases) {
  const r = validateIntent(input);
  console.log(name.padEnd(12), r.ok ? "OK   " + buildTransactionsUrl(r.value.filters) : "STOP " + r.reason);
}