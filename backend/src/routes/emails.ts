import { Router } from "express";
import { toPreview } from "../lib/preview";
import { z } from "zod";
import { Prisma, EmailStatus } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { searchEmails, syncEmailsToSearch } from "../lib/search";

export const emailsRouter = Router();

const TAB_STATUSES: Record<"scheduled" | "sent", EmailStatus[]> = {
  scheduled: ["SCHEDULED", "SENDING"],
  sent: ["SENT", "FAILED"],
};

const listQuerySchema = z.object({
  tab: z.enum(["scheduled", "sent"]),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

const starSchema = z.object({ starred: z.boolean() });

async function getDevUserId() {
  const user = await prisma.user.findUnique({ where: { googleId: "dev-user" } });
  return user?.id ?? null;
}

emailsRouter.get("/", async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query", details: parsed.error.issues });
    return;
  }

  const userId = await getDevUserId();
  if (!userId) {
    res.status(500).json({ error: "Run npm run seed first" });
    return;
  }

  const { tab, page, pageSize } = parsed.data;

  const where: Prisma.EmailWhereInput = {
    status: { in: TAB_STATUSES[tab] },
    campaign: { userId },
  };

  const orderBy: Prisma.EmailOrderByWithRelationInput[] =
    tab === "scheduled"
      ? [{ scheduledAt: "asc" }]
      : [{ sentAt: { sort: "desc", nulls: "last" } }, { scheduledAt: "desc" }];

  const [items, total] = await prisma.$transaction([
    prisma.email.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { campaign: { select: { subject: true, body: true } } },
    }),
    prisma.email.count({ where }),
  ]);

  res.json({
    items: items.map((e) => ({
      id: e.id,
      recipient: e.recipient,
      subject: e.campaign.subject,
      preview: toPreview(e.campaign.body),
      status: e.status,
      scheduledAt: e.scheduledAt,
      sentAt: e.sentAt,
      starred: e.starred,
    })),
    page,
    pageSize,
    total,
  });
});

const searchQuerySchema = listQuerySchema.extend({
  q: z.string().trim().min(1).max(200),
});

emailsRouter.get("/search", async (req, res) => {
  const parsed = searchQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query", details: parsed.error.issues });
    return;
  }

  const userId = await getDevUserId();
  if (!userId) {
    res.status(500).json({ error: "Run npm run seed first" });
    return;
  }

  const { q, tab, page, pageSize } = parsed.data;

  try {
    const result = await searchEmails(userId, q, TAB_STATUSES[tab], page, pageSize);
    res.json({ ...result, page, pageSize });
  } catch (err) {
    console.error("Search failed:", err);
    res.status(503).json({ error: "Search is temporarily unavailable" });
  }
});


emailsRouter.get("/counts", async (_req, res) => {
  const userId = await getDevUserId();
  if (!userId) {
    res.status(500).json({ error: "Run npm run seed first" });
    return;
  }

  const [scheduled, sent] = await Promise.all([
    prisma.email.count({
      where: { status: { in: TAB_STATUSES.scheduled }, campaign: { userId } },
    }),
    prisma.email.count({
      where: { status: { in: TAB_STATUSES.sent }, campaign: { userId } },
    }),
  ]);

  res.json({ scheduled, sent });
});

emailsRouter.get("/:id", async (req, res) => {
  const userId = await getDevUserId();
  if (!userId) {
    res.status(500).json({ error: "Run npm run seed first" });
    return;
  }

  const email = await prisma.email.findFirst({
    where: { id: req.params.id, campaign: { userId } },
    include: {
      campaign: {
        select: { subject: true, body: true, sender: { select: { email: true } } },
      },
    },
  });

  if (!email) {
    res.status(404).json({ error: "Email not found" });
    return;
  }

  res.json({
    id: email.id,
    from: email.campaign.sender.email,
    recipient: email.recipient,
    subject: email.campaign.subject,
    body: email.campaign.body,
    status: email.status,
    scheduledAt: email.scheduledAt,
    sentAt: email.sentAt,
    previewUrl: email.previewUrl,
    error: email.error,
    starred: email.starred,
  });
});

emailsRouter.patch("/:id/star", async (req, res) => {
  const parsed = starSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.issues });
    return;
  }

  const userId = await getDevUserId();
  if (!userId) {
    res.status(500).json({ error: "Run npm run seed first" });
    return;
  }

  const result = await prisma.email.updateMany({
    where: { id: req.params.id, campaign: { userId } },
    data: { starred: parsed.data.starred },
  });

  if (result.count === 0) {
    res.status(404).json({ error: "Email not found" });
    return;
  }

    await syncEmailsToSearch([req.params.id]);
    
  res.json({ id: req.params.id, starred: parsed.data.starred });
});