import { prisma } from "./lib/prisma";
import { emailQueue } from "./queue/emailQueue";

export async function requeueMissingJobs() {
  const scheduled = await prisma.email.findMany({
    where: { status: "SCHEDULED" },
    select: { id: true, scheduledAt: true },
  });

  let requeued = 0;

  for (const email of scheduled) {
    const job = await emailQueue.getJob(email.id);
    const state = job ? await job.getState() : null;

    if (!job || state === "completed" || state === "failed") {
      if (job) await job.remove();

      await emailQueue.add(
        "send",
        { emailId: email.id },
        {
          jobId: email.id,
          delay: Math.max(0, email.scheduledAt.getTime() - Date.now()),
        },
      );
      requeued++;
    }
  }

    const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000);
  const stuck = await prisma.email.count({
    where: { status: "SENDING", scheduledAt: { lt: fiveMinutesAgo } },
  });

  return { checked: scheduled.length, requeued, stuck };
}