import { Queue } from "bullmq";
import { redis } from "../lib/redis";

export const EMAIL_QUEUE = "email-send";

export type EmailJobData = {
  emailId: string;
};

export const emailQueue = new Queue<EmailJobData>(EMAIL_QUEUE, {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  },
});