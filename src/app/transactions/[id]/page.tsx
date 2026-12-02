import prisma from "@/lib/prisma";
import Link from "next/link";
import { notFound } from "next/navigation";

const formatINR = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);

const formatDate = (d: Date) =>
  d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

const STATUS_STYLE: Record<string, string> = {
  SUCCESS: "bg-green-100 text-green-700",
  FAILED: "bg-red-100 text-red-700",
  PENDING: "bg-amber-100 text-amber-700",
};

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function Card({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm ${className}`}
    >
      {title && <h3 className="text-lg font-bold text-slate-900">{title}</h3>}
      {children}
    </section>
  );
}

export default async function TransactionDetails({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const transaction = await prisma.transaction.findUnique({ where: { id } });
  if (!transaction) notFound();

  const isFailed = transaction.status === "FAILED";
  const dayBefore = new Date(transaction.createdAt.getTime() - 86400000);

  const [customerHistory, sameReasonCount, sameReasonRecent] =
    await Promise.all([
      prisma.transaction.findMany({
        where: {
          customerEmail: transaction.customerEmail,
          id: { not: transaction.id },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      isFailed && transaction.failureReason
        ? prisma.transaction.count({
            where: {
              failureReason: transaction.failureReason,
              id: { not: transaction.id },
            },
          })
        : Promise.resolve(0),
      isFailed && transaction.failureReason
        ? prisma.transaction.count({
            where: {
              failureReason: transaction.failureReason,
              id: { not: transaction.id },
              createdAt: { gte: dayBefore },
            },
          })
        : Promise.resolve(0),
    ]);

  return (
    <main className="min-h-screen bg-slate-50 p-5 md:p-10">
      <div className="mx-auto max-w-4xl">
        <Link href="/" className="text-sm font-medium text-blue-700 hover:underline">
          ← Back to Dashboard
        </Link>

        <div className="mt-6">
          <p className="text-sm text-slate-500">Payment Management</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Transaction Details
          </h1>
        </div>

        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-slate-500">Transaction Reference</p>
              <h2 className="mt-2 text-xl font-bold text-slate-900">
                {transaction.reference}
              </h2>
            </div>
            <span
              className={`rounded-full px-4 py-2 text-sm font-semibold ${STATUS_STYLE[transaction.status]}`}
            >
              {transaction.status}
            </span>
          </div>
          <div className="mt-8 border-t border-slate-100 pt-6">
            <p className="text-sm text-slate-500">Transaction Amount</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {formatINR(Number(transaction.amount))}
            </p>
          </div>
        </Card>

        {isFailed && (
          <Card className="!border-red-200 !bg-red-50">
            <h3 className="text-lg font-bold text-red-700">Root Cause</h3>
            <p className="mt-3 text-sm text-red-800">
              {transaction.failureReason ??
                "No failure reason has been recorded for this transaction."}
            </p>
            {transaction.failureReason && (
              <p className="mt-3 text-sm text-red-700">
                {sameReasonCount} other transaction
                {sameReasonCount === 1 ? "" : "s"} failed for the same reason
                {sameReasonRecent > 0 &&
                  `, ${sameReasonRecent} within the 24 hours before this one`}
                .
              </p>
            )}
          </Card>
        )}

        <Card title="Customer Information">
          <div className="mt-5 grid gap-6 sm:grid-cols-2">
            <Field label="Customer Name" value={transaction.customerName} />
            <Field label="Email Address" value={transaction.customerEmail} />
          </div>
        </Card>

        <Card title="Payment Information">
          <div className="mt-5 grid gap-6 sm:grid-cols-2">
            <Field
              label="Payment Method"
              value={transaction.paymentMethod.replaceAll("_", " ")}
            />
            <Field label="Currency" value={transaction.currency} />
            <Field label="Created At" value={formatDate(transaction.createdAt)} />
            <Field label="Last Updated" value={formatDate(transaction.updatedAt)} />
          </div>
        </Card>

        <Card title="Related Events: Same Customer">
          {customerHistory.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              No other transactions for this customer.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {customerHistory.map((t) => (
                <li key={t.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <Link
                      href={`/transactions/${t.id}`}
                      className="font-medium text-blue-700 hover:underline"
                    >
                      {t.reference}
                    </Link>
                    <p className="mt-1 text-xs text-slate-400">
                      {formatDate(t.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold">
                      {formatINR(Number(t.amount))}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLE[t.status]}`}
                    >
                      {t.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <footer className="mt-8 text-center text-xs text-slate-400">
          IntentOS · Intelligent Payment Management
        </footer>
      </div>
    </main>
  );
}