import "dotenv/config";
import { Worker } from "bullmq";
import nodemailer from "nodemailer";
import { redis } from "./lib/redis";
import { prisma } from "./lib/prisma";
import { createTransport } from "./lib/mailer";
import { EMAIL_QUEUE, EmailJobData } from "./queue/emailQueue";

const worker = new Worker<EmailJobData>(
  EMAIL_QUEUE,
  async (job) => {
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

    try {
      const { sender } = email.campaign;
      const transporter = createTransport(sender.email, sender.smtpPass);

      const info = await transporter.sendMail({
        from: sender.email,
        to: email.recipient,
        subject: email.campaign.subject,
        html: email.campaign.body,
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
  },
);

worker.on("failed", (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});

console.log("Worker started, waiting for jobs...");