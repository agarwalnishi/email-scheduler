import "dotenv/config";
import { Worker, DelayedError } from "bullmq";
import nodemailer from "nodemailer";
import { redis } from "./lib/redis";
import { prisma } from "./lib/prisma";
import { createTransport } from "./lib/mailer";
import { tryTakeSlot, nextSlotTime, claimLimitAlert } from "./lib/rateLimiter";
import { EMAIL_QUEUE, EmailJobData } from "./queue/emailQueue";
import { requeueMissingJobs } from "./recovery"; // NEW
import { ensureEmailIndex, syncEmailsToSearch } from "./lib/search";
import { notifyRateLimitHit } from "./lib/slack";

const worker = new Worker<EmailJobData>(
  EMAIL_QUEUE,
  async (job, token) => {
    const emailId = job.data.emailId;

    const claimed = await prisma.email.updateMany({
      where: { id: emailId, status: "SCHEDULED" },
      data: { status: "SENDING", attempts: { increment: 1 } },
    });

    if (claimed.count === 0) {
      console.log(`Email ${emailId} already handled, skipping`);
      return;
    }

    const email = await prisma.email.findUniqueOrThrow({
      where: { id: emailId },
      include: { campaign: { include: { sender: true } } },
    });

    const { campaign } = email;
    const slot = await tryTakeSlot(campaign.senderId, campaign.hourlyLimit);

    if (!slot.allowed) {
      const nextTime = await nextSlotTime(campaign.senderId, slot.window, campaign.delayMs);

      await prisma.email.update({
        where: { id: emailId },
        data: {
          status: "SCHEDULED",
          scheduledAt: new Date(nextTime),
          attempts: { decrement: 1 },
        },
      });

      await job.moveToDelayed(nextTime, token);

      console.log(
        `Limit of ${slot.limit} reached for ${campaign.sender.email}, ` +
          `moved ${email.recipient} to ${new Date(nextTime).toLocaleTimeString()}`,
      );
            if (await claimLimitAlert(campaign.senderId, slot.window)) {
        void notifyRateLimitHit({
          userId: campaign.userId,
          senderEmail: campaign.sender.email,
          limit: slot.limit,
          resumesAt: new Date(nextTime),
        });
      }
      
            await syncEmailsToSearch([emailId]);

      throw new DelayedError();
    }

    try {
      const transporter = createTransport(campaign.sender.email, campaign.sender.smtpPass);

      const info = await transporter.sendMail({
        from: campaign.sender.email,
        to: email.recipient,
        subject: campaign.subject,
        html: campaign.body,
      });

      await prisma.email.update({
        where: { id: emailId },
        data: {
          status: "SENT",
          sentAt: new Date(),
          messageId: info.messageId,
          previewUrl: nodemailer.getTestMessageUrl(info) || null,
        },
      });

      console.log(`Sent to ${email.recipient}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const maxAttempts = job.opts.attempts ?? 1;
      const isLastAttempt = job.attemptsMade + 1 >= maxAttempts;

      await prisma.email.update({
        where: { id: emailId },
        data: {
          status: isLastAttempt ? "FAILED" : "SCHEDULED",
          error: message,
        },
      });

      throw err;
    }
  },
  {
    connection: redis,
    concurrency: Number(process.env.WORKER_CONCURRENCY ?? 5),
    limiter: {
      // NEW
      max: 1,
      duration: Number(process.env.MIN_SEND_GAP_MS ?? 1000),
    },
  },
);

worker.on("failed", (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});

worker.on("completed", (job) => {
  void syncEmailsToSearch([job.data.emailId]);
});

worker.on("failed", (job) => {
  if (job) void syncEmailsToSearch([job.data.emailId]);
});

void ensureEmailIndex();

// NEW: run the recovery check once at startup
requeueMissingJobs()
  .then(({ checked, requeued, stuck }) => {
    console.log(`Recovery: checked ${checked} scheduled emails, re-queued ${requeued}`);
    if (stuck > 0) {
      console.warn(`Warning: ${stuck} emails stuck in SENDING, check them manually`);
    }
  })
  .catch((err) => console.error("Recovery check failed:", err));

console.log("Worker started, waiting for jobs...");