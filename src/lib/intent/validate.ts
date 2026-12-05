// src/lib/intent/validate.ts
//
// The AI (Groq) returns JSON, but AI output can never be trusted blindly:
// it may invent a status, return an impossible date (2026-02-31), or
// describe something IntentOS cannot do. This file is the "gatekeeper".
// Nothing reaches the database or the URL unless it passes through here.

export const ALLOWED_INTENTS = [
  "SEARCH_TRANSACTIONS",
  "EXPORT_REPORT",
  "ANALYZE_FAILURES",
  "UNKNOWN",
] as const;

export const ALLOWED_STATUSES = ["SUCCESS", "FAILED", "PENDING"] as const;
export const ALLOWED_ACTIONS = ["SEARCH", "EXPORT", "ANALYZE"] as const;

export type Intent = (typeof ALLOWED_INTENTS)[number];
export type TransactionStatus = (typeof ALLOWED_STATUSES)[number];
export type ActionName = (typeof ALLOWED_ACTIONS)[number];

export type ValidatedFilters = {
  status?: TransactionStatus;
  customer?: string;
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
};

export type ValidatedIntent = {
  intent: Exclude<Intent, "UNKNOWN">;
  filters: ValidatedFilters;
  actions: ActionName[];
  explanation: string;
};

// "ok: false" means: do NOT run anything, show `reason` to the user instead.
export type ValidationResult =
  | { ok: true; value: ValidatedIntent }
  | { ok: false; reason: string };

const MAX_CUSTOMER_LENGTH = 100;
const MAX_EXPLANATION_LENGTH = 300;

const fail = (reason: string): ValidationResult => ({ ok: false, reason });

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// The AI sometimes sends "", "null" or null for "no value".
// Returns the trimmed string, null when absent, or undefined when the
// value has the wrong type (a number, an object, ...).
function readOptionalString(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.toLowerCase() === "null") return null;
  return trimmed;
}

// Accepts only real calendar dates written as YYYY-MM-DD.
// "2026-02-31" and "banana" are rejected.
function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return false;
  if (date.toISOString().slice(0, 10) !== value) return false; // catches Feb 31

  const year = date.getUTCFullYear();
  return year >= 2000 && year <= 2100;
}

export function validateIntent(raw: unknown): ValidationResult {
  if (!isPlainObject(raw)) {
    return fail("The AI response was not in the expected format.");
  }

  // ---- 1. Intent must be one of our allowed intents ----
  const intent =
    typeof raw.intent === "string" ? raw.intent.trim().toUpperCase() : "";

  if (!(ALLOWED_INTENTS as readonly string[]).includes(intent)) {
    return fail("That request is not something IntentOS can do yet.");
  }

  if (intent === "UNKNOWN") {
    return fail("I couldn't turn that into an action IntentOS supports.");
  }

  // ---- 2. Filters ----
  if (
    raw.filters !== undefined &&
    raw.filters !== null &&
    !isPlainObject(raw.filters)
  ) {
    return fail("The AI returned filters in an unexpected format.");
  }

  const rawFilters = isPlainObject(raw.filters) ? raw.filters : {};
  const filters: ValidatedFilters = {};

  // status: must be exactly SUCCESS, FAILED or PENDING.
  // A made-up status such as "REFUNDED" is rejected, not silently ignored,
  // because ignoring it would return MORE transactions than the user asked for.
  const status = readOptionalString(rawFilters.status);
  if (status === undefined) {
    return fail("The status filter was in an unexpected format.");
  }
  if (status !== null) {
    const upper = status.toUpperCase();
    if (!(ALLOWED_STATUSES as readonly string[]).includes(upper)) {
      return fail(
        `"${status.slice(0, 30)}" is not a supported status. ` +
          "Use success, failed or pending."
      );
    }
    filters.status = upper as TransactionStatus;
  }

  // customer: free text, but limited in length.
  const customer = readOptionalString(rawFilters.customer);
  if (customer === undefined) {
    return fail("The customer filter was in an unexpected format.");
  }
  if (customer !== null) {
    if (customer.length > MAX_CUSTOMER_LENGTH) {
      return fail("The customer name or search text is too long.");
    }
    filters.customer = customer;
  }

  // dates: real YYYY-MM-DD dates only.
  for (const key of ["from", "to"] as const) {
    const value = readOptionalString(rawFilters[key]);
    if (value === undefined) {
      return fail(`The "${key}" date was in an unexpected format.`);
    }
    if (value !== null) {
      if (!isRealDate(value)) {
        return fail(
          `I couldn't understand the ${key} date. Please give a clear date or month.`
        );
      }
      filters[key] = value;
    }
  }

  // Start date after end date: ask, do not guess.
  if (filters.from && filters.to && filters.from > filters.to) {
    return fail("The start date is after the end date. Which did you mean?");
  }

  // ---- 3. Actions: keep only the ones we know, add the ones implied by the intent ----
  const rawActions = Array.isArray(raw.actions) ? raw.actions : [];
  const actions = new Set<ActionName>();

  for (const item of rawActions) {
    if (typeof item !== "string") continue;
    const upper = item.trim().toUpperCase();
    if ((ALLOWED_ACTIONS as readonly string[]).includes(upper)) {
      actions.add(upper as ActionName);
    }
  }

  if (intent === "EXPORT_REPORT") actions.add("EXPORT");
  if (intent === "ANALYZE_FAILURES") actions.add("ANALYZE");
  if (actions.size === 0) actions.add("SEARCH");

  // ---- 4. Explanation: just text for display, so keep it short ----
  const explanation =
    typeof raw.explanation === "string"
      ? raw.explanation.trim().slice(0, MAX_EXPLANATION_LENGTH)
      : "";

  return {
    ok: true,
    value: {
      intent: intent as Exclude<Intent, "UNKNOWN">,
      filters,
      actions: [...actions],
      explanation,
    },
  };
}

// Builds the page URL for validated filters. This uses the SAME URL
// parameters the Transactions page already reads, so the AI sets exactly
// the state a person would set by hand. (The page calls the customer
// filter "q".)
export function buildTransactionsUrl(filters: ValidatedFilters): string {
  const params = new URLSearchParams();

  if (filters.status) params.set("status", filters.status);
  if (filters.customer) params.set("q", filters.customer);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);

  const query = params.toString();
  return query ? `/transactions?${query}` : "/transactions";
}