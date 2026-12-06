
import AICommandPanel from "@/components/AICommandPanel";
import CSVExportButton from "@/components/CSVExportButton";
import prisma from "@/lib/prisma";
import Link from "next/link";

const STATUSES = ["SUCCESS", "FAILED", "PENDING"] as const;
type Status = (typeof STATUSES)[number];

const formatINR = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    q?: string;
    from?: string;
  }>;
}) {
  const params = await searchParams;

  const status = STATUSES.find(
    (s) => s === params.status
  ) as Status | undefined;

  const searchQuery = params.q?.trim();

  const exportParams = new URLSearchParams();

  if (status) exportParams.set("status", status);
  if (searchQuery) exportParams.set("q", searchQuery);
  if (params.from) exportParams.set("from", params.from);

  const exportHref = `/api/transactions/export?${exportParams.toString()}`;

  const validDate =
    params.from &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.from) &&
    !Number.isNaN(
      new Date(`${params.from}T00:00:00`).getTime()
    )
      ? new Date(`${params.from}T00:00:00`)
      : undefined;

  const where = {
    ...(status && { status }),
    ...(validDate && {
      createdAt: {
        gte: validDate,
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

  // Get dashboard statistics and chart data.
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const [
    total,
    successCount,
    failedCount,
    pendingCount,
    revenue,
    allMethods,
    failedTransactions,
    transactions,
  ] = await Promise.all([
    prisma.transaction.count(),

    prisma.transaction.count({
      where: { status: "SUCCESS" },
    }),

    prisma.transaction.count({
      where: { status: "FAILED" },
    }),

    prisma.transaction.count({
      where: { status: "PENDING" },
    }),

    prisma.transaction.aggregate({
      _sum: {
        amount: true,
      },
      where: {
        status: "SUCCESS",
      },
    }),

    prisma.transaction.groupBy({
      by: ["paymentMethod"],
      _count: {
        _all: true,
      },
    }),

    prisma.transaction.findMany({
      where: {
        status: "FAILED",
        createdAt: {
          gte: thirtyDaysAgo,
        },
      },
      select: {
        createdAt: true,
      },
      orderBy: {
        createdAt: "asc",
      },
    }),

    prisma.transaction.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      take: 20,
    }),
  ]);

  const totalRevenue = Number(revenue._sum.amount ?? 0);

  const successRate =
    total > 0
      ? Math.round((successCount / total) * 100)
      : 0;

  const stats = [
    {
      title: "Total Transactions",
      value: total,
      color: "text-blue-600",
      symbol: "↗",
    },
    {
      title: "Successful Payments",
      value: successCount,
      color: "text-green-600",
      symbol: "✓",
    },
    {
      title: "Failed Payments",
      value: failedCount,
      color: "text-red-600",
      symbol: "!",
    },
    {
      title: "Total Revenue",
      value: formatINR(totalRevenue),
      color: "text-purple-600",
      symbol: "₹",
    },
  ];

   // Prepare payment method chart data.
  // Percentages use the "largest remainder" method so they always add up to 100.
  const methodCounts = allMethods.map((item) => ({
    method: item.paymentMethod.replace("_", " "),
    count: item._count._all,
  }));

  const methodTotal = methodCounts.reduce((sum, m) => sum + m.count, 0);

  const exactShares = methodCounts.map((m) =>
    methodTotal > 0 ? (m.count / methodTotal) * 100 : 0
  );

  const roundedShares = exactShares.map(Math.floor);

  let leftover =
    methodTotal > 0
      ? 100 - roundedShares.reduce((a, b) => a + b, 0)
      : 0;

  exactShares
    .map((share, index) => ({ index, remainder: share - Math.floor(share) }))
    .sort((a, b) => b.remainder - a.remainder)
    .forEach(({ index }) => {
      if (leftover > 0) {
        roundedShares[index] += 1;
        leftover -= 1;
      }
    });

  const methodData = methodCounts
    .map((m, index) => ({ ...m, percentage: roundedShares[index] }))
    .sort((a, b) => b.count - a.count);
    
  const maxMethodCount = Math.max(
    ...methodData.map((item) => item.count),
    1
  );

  // Group failed payments by date for the trend chart.
  const trendMap = new Map<string, number>();

  failedTransactions.forEach((transaction) => {
    const date = transaction.createdAt.toISOString().slice(0, 10);

    trendMap.set(date, (trendMap.get(date) ?? 0) + 1);
  });

  const trendData = Array.from(trendMap.entries()).map(
    ([date, count]) => ({
      date,
      label: new Date(`${date}T00:00:00`).toLocaleDateString(
        "en-IN",
        {
          day: "numeric",
          month: "short",
        }
      ),
      count,
    })
  );

  const maxTrendCount = Math.max(
    ...trendData.map((item) => item.count),
    1
  );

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
              className="block rounded-lg bg-blue-50 px-4 py-3 font-semibold text-blue-700"
            >
              ▦ &nbsp; Overview
            </Link>

            <Link
              href="/transactions"
              className="block rounded-lg px-4 py-3 text-slate-500 hover:bg-slate-50"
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
              Dashboard Overview
            </h2>
          </header>

          {/* AI Command Area */}
          <AICommandPanel />

          {/* Statistics */}
          <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => (
              <div
                key={stat.title}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">
                    {stat.title}
                  </p>

                  <span className={`text-xl font-bold ${stat.color}`}>
                    {stat.symbol}
                  </span>
                </div>

                <p className="mt-4 text-2xl font-bold">
                  {stat.value}
                </p>
              </div>
            ))}
          </section>

          {/* Visual Analytics */}
          <section className="mt-8">
            <div className="mb-4">
              <h3 className="text-xl font-bold">
                Visual Analytics
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Insights calculated from your transaction database.
              </p>
            </div>

            <div className="grid gap-5 xl:grid-cols-2">

              {/* Transaction Status Chart */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h4 className="font-bold">
                  Transaction Status Distribution
                </h4>

                <p className="mt-1 text-xs text-slate-500">
                  Overall payment status breakdown
                </p>

                <div className="mt-6 space-y-5">
                  {[
                    {
                      label: "Successful",
                      count: successCount,
                      color: "bg-green-500",
                    },
                    {
                      label: "Failed",
                      count: failedCount,
                      color: "bg-red-500",
                    },
                    {
                      label: "Pending",
                      count: pendingCount,
                      color: "bg-amber-500",
                    },
                  ].map((item) => (
                    <div key={item.label}>
                      <div className="mb-2 flex justify-between text-sm">
                        <span className="font-medium">
                          {item.label}
                        </span>
                        <span className="text-slate-500">
                          {item.count} (
                          {total > 0
                            ?((item.count / total) * 100).toFixed(1)
                            : 0}
                          %)
                        </span>
                      </div>

                      <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${item.color}`}
                          style={{
                            width: `${
                              total > 0
                                ? (item.count / total) * 100
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-6 rounded-lg bg-blue-50 p-4">
                  <p className="text-sm text-blue-700">
                    Overall Payment Success Rate
                  </p>
                  <p className="mt-1 text-2xl font-bold text-blue-900">
                    {successRate}%
                  </p>
                </div>
              </div>

              {/* Payment Method Chart */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h4 className="font-bold">
                  Payment Method Breakdown
                </h4>

                <p className="mt-1 text-xs text-slate-500">
                  Transactions by payment method
                </p>

                {methodData.length > 0 ? (
                  <div className="mt-6 space-y-5">
                    {methodData.map((item) => (
                      <div key={item.method}>
                        <div className="mb-2 flex justify-between text-sm">
                          <span className="font-medium">
                            {item.method}
                          </span>
                          <span className="text-slate-500">
                            {item.count} ({item.percentage}%)
                          </span>
                        </div>

                        <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-500"
                            style={{
                                                            width: `${
                                total > 0
                                  ? (item.count / total) * 100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-6 text-sm text-slate-500">
                    No payment method data available.
                  </p>
                )}
              </div>

              {/* Failed Payment Trend */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
                <h4 className="font-bold">
                  Failed Payment Trend
                </h4>

                <p className="mt-1 text-xs text-slate-500">
                  Failed transactions over the last 30 days
                </p>

                {trendData.length > 0 ? (
                  <div className="mt-6 flex min-h-48 items-end gap-3 overflow-x-auto border-b border-slate-200 pb-2">
                    {trendData.map((item) => (
                      <div
                        key={item.date}
                        className="flex min-w-12 flex-1 flex-col items-center justify-end gap-2"
                      >
                        <span className="text-xs font-semibold text-slate-600">
                          {item.count}
                        </span>

                        <div className="flex h-32 w-full items-end justify-center">
                          <div
                            className="w-full max-w-12 rounded-t-md bg-red-400"
                            style={{
                              height: `${
                                (item.count / maxTrendCount) * 100
                              }%`,
                              minHeight: "8px",
                            }}
                          />
                        </div>

                        <span className="whitespace-nowrap text-xs text-slate-500">
                          {item.label}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-6 rounded-lg bg-slate-50 p-5 text-sm text-slate-500">
                    No failed transactions recorded in the last 30 days.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Transactions Table */}
          <section className="mt-8 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
              <div>
                <h3 className="font-bold">
                  Recent Transactions
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  Live records from your Neon database
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-600">
                  Showing {transactions.length} of {total} records
                </span>

                <CSVExportButton
                  href={exportHref}
                  label="Export CSV ↓"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
                />
              </div>
            </div>

            {/* URL-based Filter Form */}
            <form
              action="/api/logs/search"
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

              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Apply Filters
              </button>

              <Link
                href="/"
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
              >
                Clear
              </Link>
            </form>

            {/* Transactions Table */}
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
