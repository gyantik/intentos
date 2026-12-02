
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

const STATUSES = ["SUCCESS", "FAILED", "PENDING"] as const;

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;

    const rawStatus = params.get("status") ?? "";
    const q = params.get("q")?.trim() ?? "";
    const from = params.get("from") ?? "";

    const status = STATUSES.find((s) => s === rawStatus);

    const validFrom =
      /^\d{4}-\d{2}-\d{2}$/.test(from) &&
      !isNaN(new Date(`${from}T00:00:00`).getTime())
        ? from
        : "";

    const filters = [
      status ? `Status: ${status}` : "",
      q ? `Search: ${q}` : "",
      validFrom ? `From: ${validFrom}` : "",
    ].filter(Boolean);

    await prisma.activityLog.create({
      data: {
        action: "TRANSACTION_SEARCH",
        description:
          filters.length > 0
            ? `Searched transactions (${filters.join(", ")})`
            : "Viewed all transactions",
        status: "SUCCESS",
        entityType: "TRANSACTION",
      },
    });

    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/";
    redirectUrl.search = "";

    if (status) redirectUrl.searchParams.set("status", status);
    if (q) redirectUrl.searchParams.set("q", q);
    if (validFrom) redirectUrl.searchParams.set("from", validFrom);

    return NextResponse.redirect(redirectUrl);
  } catch (error) {
    console.error("Search logging failed:", error);

    return NextResponse.json(
      { error: "Failed to record transaction search" },
      { status: 500 }
    );
  }
}
