
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET() {
  try {
    const logs = await prisma.activityLog.findMany({
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
    });

    return NextResponse.json(logs);
  } catch (error) {
    console.error("Failed to fetch activity logs:", error);

    return NextResponse.json(
      { error: "Failed to fetch activity logs" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const { action, description, status, entityType, entityId } = body;

    if (
      typeof action !== "string" ||
      !action.trim() ||
      typeof description !== "string" ||
      !description.trim()
    ) {
      return NextResponse.json(
        { error: "Action and description are required" },
        { status: 400 }
      );
    }

    const validStatuses = ["SUCCESS", "FAILED", "PENDING"];

    const log = await prisma.activityLog.create({
      data: {
        action: action.trim(),
        description: description.trim(),
        status: validStatuses.includes(status) ? status : "SUCCESS",
        entityType:
          typeof entityType === "string" ? entityType : null,
        entityId:
          typeof entityId === "string" ? entityId : null,
      },
    });

    return NextResponse.json(log, { status: 201 });
  } catch (error) {
    console.error("Failed to create activity log:", error);

    return NextResponse.json(
      { error: "Failed to create activity log" },
      { status: 500 }
    );
  }
}
 