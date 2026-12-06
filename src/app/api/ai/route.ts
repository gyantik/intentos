import {
  validateIntent,
  buildTransactionsUrl,
  type ValidatedFilters,
} from "@/lib/intent/validate";
import prisma from "@/lib/prisma";
import {
  DEMO_ROLE_HEADER,
  parseDemoRole,
  type DemoRole,
} from "@/lib/demo-role";
import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

type Step = {
  label: string;
  status: "done" | "warning" | "failed";
  detail?: string;
};

function readExplanation(value: unknown): string {
  if (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "explanation" in value &&
    typeof value.explanation === "string"
  ) {
    return value.explanation.trim().slice(0, 300);
  }

  return "";
}

function appendStepSummary(details: string, steps: Step[]): string {
  const summary = steps
    .map(({ label, status }) => `${label}: ${status}`)
    .join(" → ");

  return `${details}; Steps: ${summary}`;
}

export async function POST(request: NextRequest) {
  let selectedRole: DemoRole = "VIEWER";
  let originalCommand: string | null = null;
  let requestedAction = "AI_COMMAND";
  let permissionDecision: "ALLOWED" | "DENIED" = "ALLOWED";
  const steps: Step[] = [];

  try {
    selectedRole = parseDemoRole(request.headers.get(DEMO_ROLE_HEADER));

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const body = await request.json();
    const rawContext: unknown = body.context;
    let contextFilters: ValidatedFilters | undefined;

    if (
      typeof rawContext === "object" &&
      rawContext !== null &&
      !Array.isArray(rawContext)
    ) {
      const context = rawContext as Record<string, unknown>;
      const contextValidation = validateIntent({
        intent: "SEARCH_TRANSACTIONS",
        filters: {
          status: context.status,
          customer: context.q,
          from: context.from,
          to: context.to,
        },
      });

      if (contextValidation.ok) {
        contextFilters = contextValidation.value.filters;
      }
    }

    if (contextFilters) {
      steps.push({
        label: "Use current page filters",
        status: "done",
        detail: JSON.stringify(contextFilters),
      });
    }

    const command = body.command;

    if (typeof command !== "string" || !command.trim()) {
      return NextResponse.json(
        { error: "Please provide a valid command.", steps },
        { status: 400 }
      );
    }

    originalCommand = command.trim();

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

${contextFilters && Object.keys(contextFilters).length > 0
  ? `The user is currently viewing a page filtered by: ${JSON.stringify(contextFilters)}.
If the user refers to 'these', 'them', 'this', 'those', 'same' or 'current' results
(for example 'analyse these failures', 'export this'), start from these filters and
change only what the user explicitly asks to change. If the user's command does not
refer to the current results, ignore these filters.`
  : ""}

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

    // The AI's answer is only a suggestion. Parse it safely, then validate it.
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      parsed = null; // invalid JSON is handled by the validator below
    }

    steps.push({
      label: "Understand command",
      status: "done",
      detail: readExplanation(parsed),
    });

    const validation = validateIntent(parsed);

    if (!validation.ok) {
      steps.push({
        label: "Validate AI output",
        status: "failed",
        detail: validation.reason,
      });

      // Do NOT query the database. Record the refusal and ask the user to rephrase.
      await prisma.activityLog.create({
        data: {
          action: "AI_COMMAND_REJECTED",
          description: `AI did not act on "${command.trim().slice(0, 80)}": ${validation.reason}`,
          status: "FAILED",
          entityType: "TRANSACTION",
          originalCommand,
          selectedRole,
          requestedAction,
          permissionDecision,
          details: appendStepSummary(validation.reason, steps),
        },
      });

      return NextResponse.json(
        {
          error: `${validation.reason} Try something like: "Show failed payments from November".`,
                    needsClarification: true,
          clarification: {
            question: `${validation.reason} What would you like to do?`,
            options: [
              { label: "Show failed payments", command: "Show failed payments" },
              { label: "Show pending payments", command: "Show pending payments" },
              { label: "Show successful payments", command: "Show successful payments" },
              { label: "Analyze failed payments", command: "Analyze failed payments" },
              ...(selectedRole === "ADMIN"
                ? [{ label: "Export failed payments", command: "Export failed payments" }]
                : []),
            ],
          },
          steps,
        },
        { status: 422 }
      );
    }

    const { intent, filters, actions, explanation } = validation.value;
    steps.push({ label: "Validate AI output", status: "done" });

    const shouldAnalyze =
      intent === "ANALYZE_FAILURES" || actions.includes("ANALYZE");

    const shouldExport = actions.includes("EXPORT");
    requestedAction = shouldExport
      ? "EXPORT_REPORT"
      : shouldAnalyze
        ? "ANALYZE_FAILURES"
        : "SEARCH_TRANSACTIONS";

    if (shouldExport && selectedRole !== "ADMIN") {
      permissionDecision = "DENIED";
      const denialMessage =
        "Permission denied: CSV export is available only in the simulated Admin role.";
      steps.push({
        label: "Check permission",
        status: "failed",
        detail: denialMessage,
      });

      await prisma.activityLog.create({
        data: {
          action: "AI_EXPORT_DENIED",
          description: "Viewer role is not permitted to export CSV reports",
          status: "FAILED",
          entityType: "REPORT",
          originalCommand,
          selectedRole,
          requestedAction,
          permissionDecision,
          details: appendStepSummary(
            `Filters: ${JSON.stringify(filters)}`,
            steps
          ),
        },
      });

      return NextResponse.json(
        {
          error: denialMessage,
          steps,
        },
        { status: 403 }
      );
    }

    steps.push({ label: "Check permission", status: "done" });

    // Plain searches and analysis navigate to /transactions; exports do not.
    const shouldNavigate = !shouldExport;
    const navigationUrl = shouldAnalyze
      ? buildTransactionsUrl({ ...filters, status: "FAILED" })
      : buildTransactionsUrl(filters);

    // Same shape the panel already expects, built from VALIDATED values.
    const interpretation = {
      intent,
      filters: {
        status: filters.status ?? null,
        customer: filters.customer ?? null,
        from: filters.from ?? null,
        to: filters.to ?? null,
      },
      actions,
      explanation,
    };

    const where: any = {};

    if (filters.status) {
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

    let reportUrl: string | null = null;

    if (shouldExport) {
      const params = new URLSearchParams();

      if (shouldAnalyze) {
        params.set("status", "FAILED");
      } else if (filters.status) {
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

    if (shouldAnalyze) {
      steps.push({ label: "Run analysis", status: "done" });
    }
    if (shouldExport) {
      steps.push({ label: "Prepare report", status: "done" });
    }
    if (!shouldAnalyze && !shouldExport) {
      steps.push({ label: "Apply filters", status: "done" });
    }

    steps.push(
      transactions.length > 0
        ? {
            label: "Verify results",
            status: "done",
            detail: `${transactions.length} transactions found`,
          }
        : {
            label: "Verify results",
            status: "warning",
            detail: "0 found, try widening the dates",
          }
    );

    const auditDetails = [
      filters.status && `Status: ${filters.status}`,
      filters.customer && `Customer: ${filters.customer}`,
      filters.from && `From: ${filters.from}`,
      filters.to && `To: ${filters.to}`,
      `Transactions matched: ${transactions.length}`,
    ]
      .filter(Boolean)
      .join("; ");

    await prisma.activityLog.create({
      data: {
        action: shouldExport
          ? "AI_EXPORT_PREPARED"
          : shouldAnalyze
            ? "AI_FAILURE_ANALYSIS"
            : "AI_TRANSACTION_SEARCH",
        description: shouldExport
          ? `AI prepared a report for ${transactions.length} transactions`
          : shouldAnalyze
            ? `AI analyzed ${failureAnalysis?.totalFailedPayments ?? 0} failed payments`
            : `AI searched for ${transactions.length} transactions`,
        status: "SUCCESS",
        entityType: shouldExport ? "REPORT" : "TRANSACTION",
        originalCommand,
        selectedRole,
        requestedAction,
        permissionDecision,
        details: appendStepSummary(auditDetails, steps),
      },
    });

    return NextResponse.json({
      success: true,
      originalCommand: command,
      interpretation,
      steps,
      navigation: shouldNavigate
        ? {
            url: shouldAnalyze
              ? `${navigationUrl}${navigationUrl.includes("?") ? "&" : "?"}analyze=1`
              : navigationUrl,
          }
        : null,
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

    if (originalCommand) {
      try {
        await prisma.activityLog.create({
          data: {
            action: "AI_COMMAND_FAILED",
            description: "AI command execution failed",
            status: "FAILED",
            entityType:
              requestedAction === "EXPORT_REPORT" ? "REPORT" : "TRANSACTION",
            originalCommand,
            selectedRole,
            requestedAction,
            permissionDecision,
            details: "AI command failed; inspect server logs for details.",
          },
        });
      } catch (auditError) {
        console.error("Failed to record AI command failure:", auditError);
      }
    }

    return NextResponse.json(
      {
        error: "Unable to understand the command. Please try again.",
        steps,
      },
      { status: 500 }
    );
  }
}