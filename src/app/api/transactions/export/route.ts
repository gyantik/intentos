
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

const STATUSES = ["SUCCESS", "FAILED", "PENDING"] as const;

function parseDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (
    isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return undefined;
  }

  return date;
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;

    const rawStatus = searchParams.get("status");
    const q = searchParams.get("q")?.trim();
    const from = parseDate(searchParams.get("from"));
    const to = parseDate(searchParams.get("to"));

    const status = STATUSES.find((s) => s === rawStatus);

    const dateFilter: {
      gte?: Date;
      lt?: Date;
    } = {};

    if (from) {
      dateFilter.gte = from;
    }

    if (to) {
      const endDate = new Date(to);
      endDate.setUTCDate(endDate.getUTCDate() + 1);
      dateFilter.lt = endDate;
    }

    const where = {
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              {
                customerName: {
                  contains: q,
                  mode: "insensitive" as const,
                },
              },
              {
                customerEmail: {
                  contains: q,
                  mode: "insensitive" as const,
                },
              },
              {
                reference: {
                  contains: q,
                  mode: "insensitive" as const,
                },
              },
            ],
          }
        : {}),
      ...(Object.keys(dateFilter).length > 0
        ? { createdAt: dateFilter }
        : {}),
    };

    const transactions = await prisma.transaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    await prisma.activityLog.create({
      data: {
        action: "CSV_EXPORT",
        description: `Exported ${transactions.length} transactions to CSV`,
        status: "SUCCESS",
        entityType: "TRANSACTION",
      },
    });

    const escapeCSV = (value: unknown) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const headers = [
      "Reference",
      "Customer Name",
      "Customer Email",
      "Amount",
      "Currency",
      "Status",
      "Payment Method",
      "Failure Reason",
      "Created At",
    ];

    const rows = transactions.map((transaction) => [
      transaction.reference,
      transaction.customerName,
      transaction.customerEmail,
      transaction.amount.toString(),
      transaction.currency,
      transaction.status,
      transaction.paymentMethod,
      transaction.failureReason ?? "",
      transaction.createdAt.toISOString(),
    ]);

    const csv = [
      headers.map(escapeCSV).join(","),
      ...rows.map((row) => row.map(escapeCSV).join(",")),
    ].join("\r\n");

    return new NextResponse("\uFEFF" + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="intentos-transactions.csv"',
      },
    });
  } catch (error) {
    console.error("CSV export failed:", error);

    return NextResponse.json(
      { error: "Failed to export transactions" },
      { status: 500 }
    );
  }
}
