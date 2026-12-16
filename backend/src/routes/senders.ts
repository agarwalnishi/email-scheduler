import { Router } from "express";
import { prisma } from "../lib/prisma";

export const sendersRouter = Router();

sendersRouter.get("/", async (req, res) => {
  const senders = await prisma.sender.findMany({
    where: { userId: req.userId! },
    select: { id: true, email: true },
    orderBy: { createdAt: "asc" },
  });
  res.json(senders);
});