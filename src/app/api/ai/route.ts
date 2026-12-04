
import prisma from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

const ALLOWED_STATUSES = ["SUCCESS", "FAILED", "PENDING"];

export async function POST(request: NextRequest) {
  try {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const body = await request.json();
    const command = body.command;

    if (typeof command !== "string" || !command.trim()) {
      return NextResponse.json(
        { error: "Please provide a valid command." },
        { status: 400 }
      );
    }

    const completion = await groq.chat.completions.create({
      model: "openai/gpt-oss-120b",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `
You are the intent understanding engine for IntentOS,
an intelligent transaction management application.

Today's date is ${today}.

Date interpretation rules:
- If the user mentions a month without a year, use the most recent occurrence of that month relative to today's date.
- For a complete month, set "from" to its first day and "to" to its last day.
- Never leave date filters null when the user clearly specifies a month or date range.

Convert the user's command into structured JSON.
Only identify intent. Do not execute actions.

Return JSON using this structure:

{
  "intent": "SEARCH_TRANSACTIONS",
  "filters": {
    "status": null,
    "customer": null,
    "from": null,
    "to": null
  },
  "actions": ["SEARCH"],
  "requiresConfirmation": false,
  "explanation": "Short explanation"
}

Allowed intents:
- SEARCH_TRANSACTIONS
- EXPORT_REPORT
- ANALYZE_FAILURES
- UNKNOWN

Allowed statuses:
- SUCCESS
- FAILED
- PENDING
- null

Rules:
1. Never invent filters.
2. Use YYYY-MM-DD for unambiguous dates.
3. If the user requests a report, include EXPORT in actions.
4. If the user requests failure analysis, use ANALYZE_FAILURES intent and include ANALYZE in actions.
5. If unclear, use UNKNOWN.
6. Never execute payments, refunds, or destructive actions.
7. Return valid JSON only.
          `,
        },
        {
          role: "user",
          content: command.trim(),
        },
      ],
    });

    const content = completion.choices[0]?.message?.content;

    if (!content) {
      throw new Error("Groq returned an empty response.");
    }

    const result = JSON.parse(content);
    const filters = result.filters ?? {};
    const actions = Array.isArray(result.actions) ? result.actions : [];

    const shouldAnalyze =
      result.intent === "ANALYZE_FAILURES" ||
      actions.includes("ANALYZE");

    const shouldExport = actions.includes("EXPORT");

    const where: any = {};

    if (ALLOWED_STATUSES.includes(filters.status)) {
      where.status = filters.status;
    }

    if (
      typeof filters.customer === "string" &&
      filters.customer.trim()
    ) {
      where.OR = [
        {
          customerName: {
            contains: filters.customer.trim(),
            mode: "insensitive",
          },
        },
        {
          customerEmail: {
            contains: filters.customer.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    if (filters.from || filters.to) {
      where.createdAt = {};

      if (filters.from) {
        where.createdAt.gte = new Date(
          `${filters.from}T00:00:00.000Z`
        );
      }

      if (filters.to) {
        const endDate = new Date(
          `${filters.to}T00:00:00.000Z`
        );

        endDate.setUTCDate(endDate.getUTCDate() + 1);
        where.createdAt.lt = endDate;
      }
    }

    // Failure analysis always examines FAILED transactions.
    const analysisWhere = {
      ...where,
      status: "FAILED" as const,
    };

    const queryWhere = shouldAnalyze ? analysisWhere : where;

    const transactions = await prisma.transaction.findMany({
      where: queryWhere,
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
    });

    // Calculate failure statistics directly from the database.
    let failureAnalysis = null;

    if (shouldAnalyze) {
      const [totalFailedPayments, amountResult, groupedReasons] =
        await Promise.all([
          prisma.transaction.count({
            where: analysisWhere,
          }),

          prisma.transaction.aggregate({
            where: analysisWhere,
            _sum: {
              amount: true,
            },
          }),

          prisma.transaction.groupBy({
            by: ["failureReason"],
            where: analysisWhere,
            _count: {
              _all: true,
            },
            _sum: {
              amount: true,
            },
          }),
        ]);

      const totalFailedAmount = Number(
        amountResult._sum.amount ?? 0
      );

      const breakdown = groupedReasons
        .map((group) => ({
          reason: group.failureReason || "Unspecified",
          count: group._count._all,
          amount: Number(group._sum.amount ?? 0),
          percentage:
            totalFailedPayments > 0
              ? Number(
                  (
                    (group._count._all / totalFailedPayments) *
                    100
                  ).toFixed(1)
                )
              : 0,
        }))
        .sort((a, b) => b.count - a.count);

      const highestCount = breakdown[0]?.count ?? 0;

      const mostCommonReasons =
        highestCount > 0
          ? breakdown
              .filter((item) => item.count === highestCount)
              .map((item) => item.reason)
          : [];

      failureAnalysis = {
        totalFailedPayments,
        totalFailedAmount,
        mostCommonReasons,
        breakdown,
      };
    }

    await prisma.activityLog.create({
      data: {
        action: shouldAnalyze
          ? "AI_FAILURE_ANALYSIS"
          : "AI_TRANSACTION_SEARCH",
        description: shouldAnalyze
          ? `AI analyzed ${failureAnalysis?.totalFailedPayments ?? 0} failed payments`
          : `AI searched for ${transactions.length} transactions`,
        status: "SUCCESS",
        entityType: "TRANSACTION",
      },
    });

    // Prepare a download URL if the user requested a report.
    let reportUrl: string | null = null;

    if (shouldExport) {
      const params = new URLSearchParams();

      if (shouldAnalyze) {
        params.set("status", "FAILED");
      } else if (ALLOWED_STATUSES.includes(filters.status)) {
        params.set("status", filters.status);
      }

      if (
        typeof filters.customer === "string" &&
        filters.customer.trim()
      ) {
        params.set("q", filters.customer.trim());
      }

      if (filters.from) {
        params.set("from", filters.from);
      }

      if (filters.to) {
        params.set("to", filters.to);
      }

      reportUrl = `/api/transactions/export?${params.toString()}`;
    }

    return NextResponse.json({
      success: true,
      originalCommand: command,
      interpretation: result,
      results: {
        total: transactions.length,
        transactions,
      },
      failureAnalysis,
      report: shouldExport
        ? {
            available: true,
            downloadUrl: reportUrl,
            filename: "intentos-transactions.csv",
          }
        : {
            available: false,
            downloadUrl: null,
            filename: null,
          },
    });
  } catch (error) {
    console.error("AI intent processing failed:", error);

    return NextResponse.json(
      { error: "Unable to understand the command. Please try again." },
      { status: 500 }
    );
  }
}
