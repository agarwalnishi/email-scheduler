import "dotenv/config";
import { prisma } from "../lib/prisma";
import { redis } from "../lib/redis";
import { emailQueue } from "../queue/emailQueue";

async function main() {
  const sent = await prisma.email.findFirstOrThrow({ where: { status: "SENT" } });

  await emailQueue.add(
    "send",
    { emailId: sent.id },
    { jobId: `duplicate-test-${Date.now()}` },
  );

  console.log(`Queued a duplicate job for already-sent email ${sent.id}`);

  await emailQueue.close();
  await redis.quit();
  await prisma.$disconnect();
}

main();