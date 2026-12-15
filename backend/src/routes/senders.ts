import { Router } from "express";
import { prisma } from "../lib/prisma";

export const sendersRouter = Router();

sendersRouter.get("/", async (_req, res) => {
  const user = await prisma.user.findUnique({ where: { googleId: "dev-user" } });
  if (!user) {
    res.status(500).json({ error: "Run npm run seed first" });
    return;
  }

  const senders = await prisma.sender.findMany({
    where: { userId: user.id },
    select: { id: true, email: true },
  });
  res.json(senders);
});