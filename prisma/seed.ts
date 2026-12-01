import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

async function main() {
  const transactions = [
    {
      reference: "TXN1001",
      customerName: "Rahul Sharma",
      customerEmail: "rahul@example.com",
      amount: 2500,
      status: "SUCCESS" as const,
      paymentMethod: "UPI",
      createdAt: new Date("2026-11-02"),
    },
    {
      reference: "TXN1002",
      customerName: "Priya Singh",
      customerEmail: "priya@example.com",
      amount: 4500,
      status: "FAILED" as const,
      paymentMethod: "CARD",
      failureReason: "Insufficient funds",
      createdAt: new Date("2026-11-05"),
    },
    {
      reference: "TXN1003",
      customerName: "Amit Kumar",
      customerEmail: "amit@example.com",
      amount: 1200,
      status: "SUCCESS" as const,
      paymentMethod: "UPI",
      createdAt: new Date("2026-11-10"),
    },
    {
      reference: "TXN1004",
      customerName: "Sneha Verma",
      customerEmail: "sneha@example.com",
      amount: 3200,
      status: "PENDING" as const,
      paymentMethod: "NET_BANKING",
      createdAt: new Date("2026-11-12"),
    },
    {
      reference: "TXN1005",
      customerName: "Rohit Das",
      customerEmail: "rohit@example.com",
      amount: 5500,
      status: "FAILED" as const,
      paymentMethod: "CARD",
      failureReason: "Payment gateway timeout",
      createdAt: new Date("2026-11-15"),
    },
    {
      reference: "TXN1006",
      customerName: "Ananya Roy",
      customerEmail: "ananya@example.com",
      amount: 1800,
      status: "SUCCESS" as const,
      paymentMethod: "UPI",
      createdAt: new Date("2026-11-20"),
    },
    {
      reference: "TXN1007",
      customerName: "Vikas Gupta",
      customerEmail: "vikas@example.com",
      amount: 6200,
      status: "FAILED" as const,
      paymentMethod: "NET_BANKING",
      failureReason: "Bank declined transaction",
      createdAt: new Date("2026-11-25"),
    },
    {
      reference: "TXN1008",
      customerName: "Neha Kumari",
      customerEmail: "neha@example.com",
      amount: 900,
      status: "PENDING" as const,
      paymentMethod: "UPI",
      createdAt: new Date("2026-11-28"),
    },
  ];

  const result = await prisma.transaction.createMany({
    data: transactions,
    skipDuplicates: true,
  });

  console.log(`Successfully added ${result.count} transactions.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });