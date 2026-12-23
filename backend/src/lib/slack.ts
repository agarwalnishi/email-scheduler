import { prisma } from "./prisma";

type RateLimitAlert = {
  userId: string;
  senderEmail: string;
  limit: number;
  resumesAt: Date;
};

export async function notifyRateLimitHit(alert: RateLimitAlert) {
  try {
    const integration = await prisma.slackIntegration.findUnique({
      where: { userId: alert.userId },
    });

    if (!integration) return;

    const resumes = alert.resumesAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    const text =
      `:warning: *Hourly limit reached* for \`${alert.senderEmail}\` ` +
      `(${alert.limit} emails per hour). The remaining emails were rescheduled ` +
      `and will resume at ${resumes}.`;

    const res = await fetch(integration.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });

    if (!res.ok) {
      console.error(`Slack webhook returned ${res.status}`);
      if ([403, 404, 410].includes(res.status)) {
        await prisma.slackIntegration.delete({ where: { userId: alert.userId } });
        console.log("Slack webhook was revoked, removed the integration");
      }
    }
  } catch (err) {
    console.error("Slack notification failed:", err instanceof Error ? err.message : err);
  }
}