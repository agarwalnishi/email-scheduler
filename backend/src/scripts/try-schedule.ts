import "dotenv/config";
import { prisma } from "../lib/prisma";
import { redis } from "../lib/redis";
import { emailQueue } from "../queue/emailQueue";

async function main() {
  const user = await prisma.user.findUniqueOrThrow({ where: { googleId: "dev-user" } });
  const sender = await prisma.sender.findFirstOrThrow({ where: { userId: user.id } });

  const scheduledAt = new Date(Date.now() + 60_000);

  const campaign = await prisma.campaign.create({
    data: {
      userId: user.id,
      senderId: sender.id,
      subject: "Scheduled test",
      body: "<p>This email waited 20 seconds in the queue.</p>",
      startAt: scheduledAt,
      delayMs: 2000,
      hourlyLimit: 100,
      emails: {
        create: [{ recipient: "friend@example.com", scheduledAt }],
      },
    },
    include: { emails: true },
  });

  const email = campaign.emails[0];
  const delay = scheduledAt.getTime() - Date.now();

  await emailQueue.add("send", { emailId: email.id }, { jobId: email.id, delay });

  console.log(`Scheduled email ${email.id} for ${scheduledAt.toLocaleTimeString()}`);

  await emailQueue.close();
  await redis.quit();
  await prisma.$disconnect();
}

main();