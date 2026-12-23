import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, createStateToken, verifyStateToken } from "../lib/auth";

const FRONTEND_URL = process.env.FRONTEND_URL ?? "http://localhost:3000";

type SlackOAuthResponse = {
  ok: boolean;
  error?: string;
  team?: { name?: string };
  incoming_webhook?: { url: string; channel?: string };
};

export const slackRouter = Router();

slackRouter.get("/connect", requireAuth, (req, res) => {
  const params = new URLSearchParams({
    client_id: process.env.SLACK_CLIENT_ID ?? "",
    scope: "incoming-webhook",
    redirect_uri: process.env.SLACK_REDIRECT_URI ?? "",
    state: createStateToken(req.userId!, "slack"),
  });

  res.redirect(`https://slack.com/oauth/v2/authorize?${params}`);
});

slackRouter.get("/callback", async (req, res) => {
  const { code, state, error } = req.query;

  if (typeof error === "string") {
    res.redirect(`${FRONTEND_URL}/dashboard?slack=cancelled`);
    return;
  }

  const userId = typeof state === "string" ? verifyStateToken(state, "slack") : null;

  if (typeof code !== "string" || !userId) {
    res.redirect(`${FRONTEND_URL}/dashboard?slack=invalid_state`);
    return;
  }

  try {
    const response = await fetch("https://slack.com/api/oauth.v2.access", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.SLACK_CLIENT_ID ?? "",
        client_secret: process.env.SLACK_CLIENT_SECRET ?? "",
        code,
        redirect_uri: process.env.SLACK_REDIRECT_URI ?? "",
      }),
    });

    const data = (await response.json()) as SlackOAuthResponse;

    if (!data.ok || !data.incoming_webhook?.url) {
      throw new Error(data.error ?? "Slack did not return a webhook");
    }

    const details = {
      webhookUrl: data.incoming_webhook.url,
      channel: data.incoming_webhook.channel ?? null,
      teamName: data.team?.name ?? null,
    };

    await prisma.slackIntegration.upsert({
      where: { userId },
      update: details,
      create: { userId, ...details },
    });

    res.redirect(`${FRONTEND_URL}/dashboard?slack=connected`);
  } catch (err) {
    console.error("Slack connect failed:", err);
    res.redirect(`${FRONTEND_URL}/dashboard?slack=failed`);
  }
});

slackRouter.get("/status", requireAuth, async (req, res) => {
  const integration = await prisma.slackIntegration.findUnique({
    where: { userId: req.userId! },
    select: { channel: true, teamName: true },
  });

  res.json({
    connected: Boolean(integration),
    channel: integration?.channel ?? null,
    teamName: integration?.teamName ?? null,
  });
});

slackRouter.delete("/", requireAuth, async (req, res) => {
  await prisma.slackIntegration.deleteMany({ where: { userId: req.userId! } });
  res.json({ connected: false });
});