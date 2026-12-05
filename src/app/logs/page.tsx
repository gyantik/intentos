
import prisma from "@/lib/prisma";
import Link from "next/link";

const formatDate = (date: Date) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);

const statusStyles: Record<string, string> = {
  SUCCESS: "bg-green-100 text-green-700",
  FAILED: "bg-red-100 text-red-700",
  PENDING: "bg-yellow-100 text-yellow-700",
};

export default async function LogsPage() {
  const logs = await prisma.activityLog.findMany({
    orderBy: {
      createdAt: "desc",
    },
    take: 100,
  });

  const totalLogs = await prisma.activityLog.count();

  const successCount = await prisma.activityLog.count({
    where: { status: "SUCCESS" },
  });

  const failedCount = await prisma.activityLog.count({
    where: { status: "FAILED" },
  });

  return (
    <main className="min-h-screen bg-gray-50 p-6 md:p-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Activity Logs
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              Track actions and events performed in IntentOS.
            </p>
          </div>

          <Link
            href="/"
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
          >
            ← Dashboard
          </Link>
        </div>

        <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-3">
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Total Activities</p>
            <p className="mt-2 text-3xl font-bold text-gray-900">
              {totalLogs}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Successful Activities</p>
            <p className="mt-2 text-3xl font-bold text-green-600">
              {successCount}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Failed Activities</p>
            <p className="mt-2 text-3xl font-bold text-red-600">
              {failedCount}
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="border-b border-gray-200 px-6 py-5">
            <h2 className="text-lg font-semibold text-gray-900">
              Recent Activities
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Latest 100 recorded activities
            </p>
          </div>

          {logs.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-lg font-medium text-gray-700">
                No activities yet
              </p>
              <p className="mt-2 text-sm text-gray-500">
                Activities will appear here when actions are recorded.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-500">
                  <tr>
                    <th className="px-6 py-4 font-medium">Action</th>
                    <th className="px-6 py-4 font-medium">Original AI command</th>
                    <th className="px-6 py-4 font-medium">Role</th>
                    <th className="px-6 py-4 font-medium">Requested action</th>
                    <th className="px-6 py-4 font-medium">Permission</th>
                    <th className="px-6 py-4 font-medium">Execution outcome</th>
                    <th className="px-6 py-4 font-medium">Description and details</th>
                    <th className="px-6 py-4 font-medium">Date & Time</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-gray-50">
                      <td className="whitespace-nowrap px-6 py-4 font-medium text-gray-900">
                        {log.action}
                      </td>

                      <td className="min-w-56 px-6 py-4 text-gray-600">
                        {log.originalCommand ?? "—"}
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-gray-600">
                        {log.selectedRole === "ADMIN"
                          ? "Admin"
                          : log.selectedRole === "VIEWER"
                            ? "Viewer"
                            : "—"}
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-gray-600">
                        {log.requestedAction ?? "—"}
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-gray-600">
                        {log.permissionDecision ?? "—"}
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            statusStyles[log.status] ??
                            "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>

                      <td className="min-w-64 px-6 py-4 text-gray-600">
                        <p>{log.description}</p>
                        {log.details && (
                          <p className="mt-1 text-xs text-gray-500">
                            {log.details}
                          </p>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-gray-500">
                        {formatDate(log.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <p className="mt-4 text-xs text-gray-400">
          Showing {logs.length} of {totalLogs} activities.
        </p>
      </div>
    </main>
  );
}
