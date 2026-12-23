import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import { emailQueue } from "./queue/emailQueue";
import { requireAuth } from "./lib/auth";
import { ensureEmailIndex } from "./lib/search";
import { authRouter } from "./routes/auth";
import { campaignsRouter } from "./routes/campaigns";
import { sendersRouter } from "./routes/senders";
import { emailsRouter } from "./routes/emails";
import { slackRouter } from "./routes/slack";

const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL ?? "http://localhost:3000",
    credentials: true,
  }),
);
app.use(cookieParser());
app.use(express.json({ limit: "2mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/auth", authRouter);
app.use("/api/slack", slackRouter);
app.use("/api/campaigns", requireAuth, campaignsRouter);
app.use("/api/senders", requireAuth, sendersRouter);
app.use("/api/emails", requireAuth, emailsRouter);

const boardAdapter = new ExpressAdapter();
boardAdapter.setBasePath("/admin/queues");

createBullBoard({
  queues: [new BullMQAdapter(emailQueue)],
  serverAdapter: boardAdapter,
});

app.use("/admin/queues", requireAuth, boardAdapter.getRouter());

const port = Number(process.env.PORT ?? 4000);

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
  console.log(`Queue dashboard on http://localhost:${port}/admin/queues`);
  void ensureEmailIndex();
});