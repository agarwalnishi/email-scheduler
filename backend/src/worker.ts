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
    const email = await prisma.email.findUnique({
      where: { id: job.data.emailId },
      include: { campaign: { include: { sender: true } } },
    });

    if (!email) {
      console.log(`Email ${job.data.emailId} not found, skipping`);
      return;
    }

    const { sender } = email.campaign;
    const transporter = createTransport(sender.email, sender.smtpPass);

    const info = await transporter.sendMail({
      from: sender.email,
      to: email.recipient,
      subject: email.campaign.subject,
      html: email.campaign.body,
    });

    await prisma.email.update({
      where: { id: email.id },
      data: {
        status: "SENT",
        sentAt: new Date(),
        messageId: info.messageId,
        previewUrl: nodemailer.getTestMessageUrl(info) || null,
      },
    });

    console.log(`Sent to ${email.recipient}`);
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