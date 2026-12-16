import { randomUUID } from "node:crypto";
import sanitizeHtml from "sanitize-html";
import { prisma } from "../lib/prisma";
import { emailQueue } from "../queue/emailQueue";
import type { CreateCampaignInput } from "../validation/campaign";
import { syncEmailsToSearch } from "../lib/search";

const CHUNK_SIZE = 500;

export async function scheduleCampaign(userId: string, input: CreateCampaignInput) {
  const sender = await prisma.sender.findFirst({
    where: { id: input.senderId, userId },
  });
  if (!sender) throw new Error("SENDER_NOT_FOUND");

  const recipients = [...new Set(input.recipients.map((r) => r.trim().toLowerCase()))];

  const delayMs = input.delaySeconds * 1000;
  const startMs = Math.max(input.startAt?.getTime() ?? Date.now(), Date.now());
  const campaignId = randomUUID();

  const emails = recipients.map((recipient, i) => ({
    id: randomUUID(),
    campaignId,
    recipient,
    scheduledAt: new Date(startMs + i * delayMs),
  }));

  await prisma.$transaction([
    prisma.campaign.create({
      data: {
        id: campaignId,
        userId,
        senderId: sender.id,
        subject: input.subject,
        body: sanitizeHtml(input.body),
        startAt: new Date(startMs),
        delayMs,
        hourlyLimit: input.hourlyLimit,
      },
    }),
    prisma.email.createMany({ data: emails }),
  ]);

  for (let i = 0; i < emails.length; i += CHUNK_SIZE) {
    const chunk = emails.slice(i, i + CHUNK_SIZE);
    await emailQueue.addBulk(
      chunk.map((e) => ({
        name: "send",
        data: { emailId: e.id },
        opts: {
          jobId: e.id,
          delay: Math.max(0, e.scheduledAt.getTime() - Date.now()),
        },
      })),
    );
  }

    await syncEmailsToSearch(emails.map((e) => e.id));
    
  return {
    campaignId,
    count: emails.length,
    firstSendAt: emails[0].scheduledAt,
    lastSendAt: emails[emails.length - 1].scheduledAt,
  };
}