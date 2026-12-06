
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import CSVExportButton from "@/components/CSVExportButton";
import { DEMO_ROLE_HEADER } from "@/lib/demo-role";
import { useDemoRole } from "@/components/DemoRoleProvider";

type Transaction = {
  id: string;
  reference: string;
  customerName: string;
  customerEmail: string;
  amount: string;
  currency: string;
  status: string;
  paymentMethod: string;
  failureReason: string | null;
  createdAt: string;
};

type FailureReason = {
  reason: string;
  count: number;
  amount: number;
  percentage: number;
};

type CommandStep = {
  label: string;
  status: "done" | "warning" | "failed";
  detail?: string;
};

type AIResponse = {
  success: boolean;
  originalCommand: string;
  steps?: CommandStep[];
  navigation: { url: string } | null;
  interpretation: {
    intent: string;
    filters: {
      status: string | null;
      customer: string | null;
      from: string | null;
      to: string | null;
    };
    actions: string[];
    explanation: string;
  };
  results: {
    total: number;
    transactions: Transaction[];
  };
  failureAnalysis: {
    totalFailedPayments: number;
    totalFailedAmount: number;
    mostCommonReasons: string[];
    breakdown: FailureReason[];
  } | null;
  report: {
    available: boolean;
    downloadUrl: string | null;
    filename: string | null;
  };
};

type AIErrorResponse = {
  error: string;
  steps?: CommandStep[];
  needsClarification?: boolean;
  clarification?: {
    question: string;
    options: { label: string; command: string }[];
  };
};

type AIResponsePayload = AIResponse | AIErrorResponse;

const formatINR = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

export default function AICommandPanel() {
  const [command, setCommand] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [response, setResponse] = useState<AIResponse | null>(null);
  const [notice, setNotice] = useState("");
  const [clarification, setClarification] = useState<
    AIErrorResponse["clarification"] | null
  >(null);
  const [steps, setSteps] = useState<CommandStep[]>([]);
  const router = useRouter();
  const { role } = useDemoRole();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setClarification(null);

    if (!command.trim() || loading) return;

    runCommand(command.trim());
  }

  async function runCommand(text: string) {
    if (!text.trim() || loading) return;

    setLoading(true);
    setError("");
    setNotice("");
    setResponse(null);
    setClarification(null);
    setSteps([]);

    try {
      let context:
        | {
            status?: string;
            q?: string;
            from?: string;
            to?: string;
          }
        | undefined;

      if (window.location.pathname === "/transactions") {
        const searchParams = new URLSearchParams(window.location.search);
        const filters: {
          status?: string;
          q?: string;
          from?: string;
          to?: string;
        } = {};

        for (const key of ["status", "q", "from", "to"] as const) {
          const value = searchParams.get(key);
          if (value) {
            filters[key] = value;
          }
        }

        if (Object.keys(filters).length > 0) {
          context = filters;
        }
      }

      const res = await fetch("/api/ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [DEMO_ROLE_HEADER]: role,
        },
        body: JSON.stringify({
          command: text,
          context,
        }),
      });

      const data: AIResponsePayload = await res.json();

      if (Array.isArray(data.steps)) {
        setSteps(data.steps);
      }

      if (!res.ok) {
        if ("clarification" in data && data.clarification) {
          setClarification(data.clarification);
        }

        throw new Error(
          "error" in data ? data.error : "Something went wrong."
        );
      }

      if (!("interpretation" in data)) {
        throw new Error("The AI response was not in the expected format.");
      }

      // Plain searches: control the real app instead of showing a results box.
      if (data.navigation?.url) {
        const f = data.interpretation.filters;
        const applied = [
          f.status && `Status: ${f.status}`,
          f.customer && `Search: ${f.customer}`,
          f.from && `From: ${f.from}`,
          f.to && `To: ${f.to}`,
        ].filter(Boolean);

        setNotice(
          applied.length > 0
            ? `Opened Transactions with ${applied.join(" · ")}`
            : "Opened Transactions"
        );
        router.push(data.navigation.url);
        return;
      }

      setResponse(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to process your command."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl bg-gradient-to-r from-blue-700 to-indigo-700 p-6 text-white shadow-sm md:p-8">
      <p className="text-sm font-medium text-blue-100">
        INTENTOS AI ASSISTANT
      </p>

      <h3 className="mt-3 text-xl font-bold md:text-2xl">
        What would you like to do today?
      </h3>

      <p className="mt-2 text-sm text-blue-100">
        Manage your transactions using simple natural language.
      </p>

      <form
        onSubmit={handleSubmit}
        className="mt-5 flex flex-col gap-3 rounded-xl bg-white p-2 sm:flex-row"
      >
        <input
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          placeholder="Example: Analyze failed payments from November..."
          className="min-w-0 flex-1 px-3 py-3 text-sm text-slate-800 outline-none"
        />

        <button
          type="submit"
          disabled={loading || !command.trim()}
          className="rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Processing..." : "Ask IntentOS →"}
        </button>
      </form>

      {steps.length > 0 && (
        <ol className="mt-4 space-y-2 rounded-lg bg-white/10 p-3">
          {steps.map((step, index) => (
            <li key={`${step.label}-${index}`}>
              <p className="text-sm">
                {step.status === "done"
                  ? "✅"
                  : step.status === "warning"
                    ? "⚠️"
                    : "❌"}{" "}
                {step.label}
              </p>
              {step.detail && (
                <p className="ml-7 text-xs text-slate-200">{step.detail}</p>
              )}
            </li>
          ))}
        </ol>
      )}

      <p className="mt-3 text-xs text-blue-100">
        Try: Analyze failed payments from November and identify the most common failure reason.
      </p>

      {error && (
        <div className="mt-5 rounded-lg bg-red-100 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {clarification && (
        <div className="mt-3">
          <p className="text-sm text-blue-100">{clarification.question}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {clarification.options.map((option) => (
              <button
                key={option.command}
                type="button"
                disabled={loading}
                onClick={() => {
                  setCommand(option.command);
                  setClarification(null);
                  runCommand(option.command);
                }}
                className="rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {notice && (
        <div className="mt-5 rounded-lg bg-green-100 p-4 text-sm text-green-800">
          {notice}
        </div>
      )}

      {response && (
        <div className="mt-6 space-y-5 rounded-xl bg-white p-5 text-slate-900">
          <div>
            <h4 className="text-lg font-bold">AI Command Results</h4>
            <p className="mt-1 text-sm text-slate-500">
              {response.interpretation.explanation}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Intent</p>
              <p className="mt-1 text-sm font-semibold">
                {response.interpretation.intent}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Status filter</p>
              <p className="mt-1 text-sm font-semibold">
                {response.interpretation.filters.status ?? "All"}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Matching transactions</p>
              <p className="mt-1 text-sm font-semibold">
                {response.results.total}
              </p>
            </div>
          </div>

          {response.failureAnalysis && (
            <div className="space-y-4 border-t border-slate-200 pt-5">
              <div>
                <h5 className="text-lg font-bold">
                  Failure Analysis
                </h5>
                <p className="mt-1 text-sm text-slate-500">
                  Calculated from actual transaction records.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-red-100 bg-red-50 p-4">
                  <p className="text-xs font-medium text-red-600">
                    Failed Payments
                  </p>
                  <p className="mt-2 text-2xl font-bold text-red-800">
                    {response.failureAnalysis.totalFailedPayments}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
                  <p className="text-xs font-medium text-amber-700">
                    Total Failed Amount
                  </p>
                  <p className="mt-2 text-2xl font-bold text-amber-800">
                    {formatINR(response.failureAnalysis.totalFailedAmount)}
                  </p>
                </div>

                <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                  <p className="text-xs font-medium text-blue-700">
                    Most Common Reason
                  </p>
                  <p className="mt-2 text-sm font-bold text-blue-900">
                    {response.failureAnalysis.mostCommonReasons.length > 0
                      ? response.failureAnalysis.mostCommonReasons.join(", ")
                      : "No failures found"}
                  </p>
                </div>
              </div>

              <div>
                <h6 className="mb-3 font-semibold">
                  Failure Reason Breakdown
                </h6>

                {response.failureAnalysis.breakdown.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full min-w-[500px] text-left text-sm">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="p-3">Failure Reason</th>
                          <th className="p-3">Count</th>
                          <th className="p-3">Amount</th>
                          <th className="p-3">Percentage</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {response.failureAnalysis.breakdown.map((item) => (
                          <tr key={item.reason}>
                            <td className="p-3 font-medium">
                              {item.reason}
                            </td>
                            <td className="p-3">{item.count}</td>
                            <td className="p-3">
                              {formatINR(item.amount)}
                            </td>
                            <td className="p-3">
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200">
                                  <div
                                    className="h-full rounded-full bg-blue-600"
                                    style={{
                                      width: `${item.percentage}%`,
                                    }}
                                  />
                                </div>
                                <span className="text-xs font-medium">
                                  {item.percentage}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
                    No failed payments found for these filters.
                  </p>
                )}
              </div>
            </div>
          )}

          <div>
            <h5 className="mb-3 font-semibold">
              Matching Transactions
            </h5>

            {response.results.transactions.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="p-3">Reference</th>
                      <th className="p-3">Customer</th>
                      <th className="p-3">Amount</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {response.results.transactions.map((transaction) => (
                      <tr key={transaction.id}>
                        <td className="p-3 font-medium">
                          {transaction.reference}
                        </td>
                        <td className="p-3">
                          {transaction.customerName}
                        </td>
                        <td className="p-3">
                          {formatINR(Number(transaction.amount))}
                        </td>
                        <td className="p-3">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-semibold ${
                              transaction.status === "FAILED"
                                ? "bg-red-100 text-red-700"
                                : transaction.status === "SUCCESS"
                                ? "bg-green-100 text-green-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {transaction.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                No matching transactions found.
              </p>
            )}
          </div>

          {response.report.available && response.report.downloadUrl && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 p-4">
              <div>
                <p className="font-semibold text-green-800">
                  Your report is ready
                </p>
                <p className="mt-1 text-xs text-green-700">
                  {response.report.filename}
                </p>
              </div>

              <CSVExportButton
                href={response.report.downloadUrl}
                label="Download Report ↓"
                originalCommand={response.originalCommand}
                className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800"
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
