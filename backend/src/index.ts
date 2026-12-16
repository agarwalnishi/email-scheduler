import "dotenv/config";
import express from "express";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import { emailQueue } from "./queue/emailQueue";
import { campaignsRouter } from "./routes/campaigns";
import { sendersRouter } from "./routes/senders";
import { emailsRouter } from "./routes/emails";
import { ensureEmailIndex } from "./lib/search";

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/campaigns", campaignsRouter);
app.use("/api/senders", sendersRouter);
app.use("/api/emails", emailsRouter);

const boardAdapter = new ExpressAdapter();
boardAdapter.setBasePath("/admin/queues");

createBullBoard({
  queues: [new BullMQAdapter(emailQueue)],
  serverAdapter: boardAdapter,
});

app.use("/admin/queues", boardAdapter.getRouter());

const port = Number(process.env.PORT ?? 4000);

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
  console.log(`Queue dashboard on http://localhost:${port}/admin/queues`);
    void ensureEmailIndex();
});