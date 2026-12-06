import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

type TransactionStatus = "SUCCESS" | "FAILED" | "PENDING";

type GeneratedTransaction = {
  reference: string;
  customerName: string;
  customerEmail: string;
  amount: number;
  status: TransactionStatus;
  paymentMethod: (typeof PAYMENT_METHODS)[number];
  failureReason?: (typeof FAILURE_REASONS)[number];
  createdAt: Date;
};

const PAYMENT_METHODS = ["UPI", "CARD", "NET_BANKING"] as const;

const FIRST_NAMES = [
  "Aarav",
  "Aditi",
  "Arjun",
  "Diya",
  "Ishaan",
  "Kavya",
  "Meera",
  "Nikhil",
  "Pooja",
  "Riya",
  "Sanjay",
  "Tara",
] as const;

const LAST_NAMES = [
  "Agarwal",
  "Bansal",
  "Chatterjee",
  "Desai",
  "Iyer",
  "Joshi",
  "Kapoor",
  "Menon",
  "Patel",
  "Reddy",
  "Shah",
  "Trivedi",
] as const;

const FAILURE_REASONS = [
  "Insufficient funds",
  "Payment gateway timeout",
  "Bank declined transaction",
  "Card expired",
  "Suspected fraud",
  "Bank server unavailable",
] as const;

function createRandom(seed: number) {
  let state = seed >>> 0;

  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function pick<T>(values: readonly T[], random: () => number): T {
  const value = values[Math.floor(random() * values.length)];
  if (value === undefined) {
    throw new Error("Cannot select from an empty list.");
  }
  return value;
}

function generateTransactions(): GeneratedTransaction[] {
  const count = 120;
  const random = createRandom(20261206);
  const statuses: TransactionStatus[] = [
    ...Array.from({ length: 84 }, () => "SUCCESS" as const),
    ...Array.from({ length: 24 }, () => "FAILED" as const),
    ...Array.from({ length: 12 }, () => "PENDING" as const),
  ];

  for (let index = statuses.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    const currentStatus = statuses[index];
    const swapStatus = statuses[swapIndex];
    if (currentStatus === undefined || swapStatus === undefined) {
      throw new Error("Generated status list is incomplete.");
    }
    statuses[index] = swapStatus;
    statuses[swapIndex] = currentStatus;
  }

  const startDate = Date.UTC(2026, 9, 1);
  const daysInRange =
    (Date.UTC(2026, 11, 6) - startDate) / (24 * 60 * 60 * 1000);

  return Array.from({ length: count }, (_, index) => {
    const status = statuses[index];
    if (status === undefined) {
      throw new Error("Generated transaction status is missing.");
    }

    const firstName = pick(FIRST_NAMES, random);
    const lastName = pick(LAST_NAMES, random);
    const dayOffset = Math.floor(((index + random()) / count) * daysInRange);

    return {
      reference: `TXN-${1001 + index}`,
      customerName: `${firstName} ${lastName}`,
      customerEmail: `${firstName.toLowerCase()}.${lastName.toLowerCase()}${index + 1}@example.com`,
      amount: Math.floor(random() * (25000 - 150 + 1)) + 150,
      status,
      paymentMethod: pick(PAYMENT_METHODS, random),
      ...(status === "FAILED"
        ? { failureReason: pick(FAILURE_REASONS, random) }
        : {}),
      createdAt: new Date(startDate + dayOffset * 24 * 60 * 60 * 1000),
    };
  });
}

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

  const generatedTransactions = generateTransactions();

  await Promise.all(
    generatedTransactions.map((transaction) =>
      prisma.transaction.upsert({
        where: { reference: transaction.reference },
        update: {
          customerName: transaction.customerName,
          customerEmail: transaction.customerEmail,
          amount: transaction.amount,
          status: transaction.status,
          paymentMethod: transaction.paymentMethod,
          failureReason: transaction.failureReason ?? null,
          createdAt: transaction.createdAt,
        },
        create: transaction,
      })
    )
  );

  console.log(
    `Successfully added ${result.count} original transactions and seeded ${generatedTransactions.length} generated transactions.`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });