
import prisma from "@/lib/prisma";
import Link from "next/link";
import CSVExportButton from "@/components/CSVExportButton";
import AICommandPanel from "@/components/AICommandPanel";

const STATUSES = ["SUCCESS", "FAILED", "PENDING"] as const;
type Status = (typeof STATUSES)[number];

const formatINR = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    q?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const params = await searchParams;

  const status = STATUSES.find(
    (s) => s === params.status
  ) as Status | undefined;

  const searchQuery = params.q?.trim();

  const validDate =
    params.from &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.from) &&
    !Number.isNaN(
      new Date(`${params.from}T00:00:00`).getTime()
    )
      ? new Date(`${params.from}T00:00:00`)
      : undefined;

  const validTo =
    params.to &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.to) &&
    !Number.isNaN(new Date(`${params.to}T00:00:00`).getTime())
      ? new Date(`${params.to}T00:00:00`)
      : undefined;

  // "to" is inclusive of the whole day, so query for dates strictly before the next day.
  const endOfTo = validTo
    ? new Date(validTo.getTime() + 24 * 60 * 60 * 1000)
    : undefined;

  const where = {
    ...(status && { status }),
    ...((validDate || endOfTo) && {
      createdAt: {
        ...(validDate && { gte: validDate }),
        ...(endOfTo && { lt: endOfTo }),
      },
    }),
    ...(searchQuery && {
      OR: [
        {
          reference: {
            contains: searchQuery,
            mode: "insensitive" as const,
          },
        },
        {
          customerName: {
            contains: searchQuery,
            mode: "insensitive" as const,
          },
        },
      ],
    }),
  };

  const exportParams = new URLSearchParams();

  if (status) exportParams.set("status", status);
  if (searchQuery) exportParams.set("q", searchQuery);
  if (params.from) exportParams.set("from", params.from);
  if (params.to) exportParams.set("to", params.to);

  const exportHref =
    `/api/transactions/export?${exportParams.toString()}`;

  const [total, transactions] = await Promise.all([
    prisma.transaction.count({ where }),

    prisma.transaction.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
    }),
  ]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="flex min-h-screen">

        {/* Sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-6 md:block">
          <h1 className="text-2xl font-bold tracking-tight text-blue-700">
            IntentOS<span className="text-slate-900">.</span>
          </h1>

          <p className="mt-2 text-xs text-slate-400">
            INTELLIGENT PAYMENT MANAGEMENT
          </p>

          <nav className="mt-10 space-y-2">
            <Link
              href="/"
              className="block rounded-lg px-4 py-3 text-slate-500 hover:bg-slate-50"
            >
              ▦ &nbsp; Overview
            </Link>

            <Link
              href="/transactions"
              className="block rounded-lg bg-blue-50 px-4 py-3 font-semibold text-blue-700"
            >
              ⇄ &nbsp; Transactions
            </Link>

            <Link
              href="/logs"
              className="block rounded-lg px-4 py-3 text-slate-500 hover:bg-slate-50"
            >
              ◷ &nbsp; Activity Logs
            </Link>
          </nav>

          <div className="mt-16 rounded-xl bg-slate-50 p-4">
            <p className="text-sm font-semibold">AI Assistant</p>
            <p className="mt-1 text-xs text-slate-500">
              Your AI-powered transaction assistant is ready.
            </p>
            <span className="mt-3 inline-block rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
              AI Active
            </span>
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 p-5 md:p-10">
          <header>
            <p className="text-sm text-slate-500">
              Payment Management
            </p>

            <h2 className="mt-1 text-2xl font-bold md:text-3xl">
              Transactions
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              View and manage transaction records from your database.
            </p>
          </header>

          <AICommandPanel />

          {/* Transaction Summary */}
          <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Matching Transactions
            </p>

            <p className="mt-2 text-3xl font-bold">
              {total}
            </p>

            <p className="mt-1 text-xs text-slate-400">
              Showing the latest {transactions.length} records, up to 100
            </p>
          </section>

          {/* Transactions Table */}
          <section className="mt-8 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
              <div>
                <h3 className="font-bold">
                  All Transactions
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  Records fetched directly from your Neon database
                </p>
              </div>

              <CSVExportButton
                href={exportHref}
                label="Export CSV ↓"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
              />
            </div>

            {/* Filters */}
            <form
              action="/transactions"
              method="GET"
              className="flex flex-wrap gap-3 border-b border-slate-200 p-5"
            >
              <select
                name="status"
                defaultValue={status ?? ""}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">All statuses</option>
                <option value="SUCCESS">Success</option>
                <option value="FAILED">Failed</option>
                <option value="PENDING">Pending</option>
              </select>

              <input
                name="q"
                defaultValue={params.q ?? ""}
                placeholder="Search reference or customer"
                className="min-w-[180px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />

              <input
                type="date"
                name="from"
                defaultValue={params.from ?? ""}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />

              <input type="date" name="to" defaultValue={params.to ?? ""} aria-label="To date" title="To date" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />

              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Apply Filters
              </button>

              <Link
                href="/transactions"
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
              >
                Clear
              </Link>
            </form>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Reference</th>
                    <th className="px-5 py-4">Customer</th>
                    <th className="px-5 py-4">Amount</th>
                    <th className="px-5 py-4">Method</th>
                    <th className="px-5 py-4">Date</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Failure Reason</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {transactions.map((transaction) => (
                    <tr
                      key={transaction.id}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-5 py-4 font-medium text-blue-700">
                        <Link
                          href={`/transactions/${transaction.id}`}
                          className="hover:underline"
                        >
                          {transaction.reference}
                        </Link>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium">
                          {transaction.customerName}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          {transaction.customerEmail}
                        </p>
                      </td>

                      <td className="px-5 py-4 font-semibold">
                        {formatINR(Number(transaction.amount))}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {transaction.paymentMethod.replace("_", " ")}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {transaction.createdAt.toLocaleDateString("en-IN")}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            transaction.status === "SUCCESS"
                              ? "bg-green-100 text-green-700"
                              : transaction.status === "FAILED"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {transaction.status}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-500">
                        {transaction.failureReason ?? "—"}
                      </td>
                    </tr>
                  ))}

                  {transactions.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-10 text-center text-slate-500"
                      >
                        No transactions found. Try changing your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <footer className="mt-8 text-center text-xs text-slate-400">
            IntentOS · Intelligent Payment Management
          </footer>
        </main>
      </div>
    </div>
  );
}
