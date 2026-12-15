import "dotenv/config";
import express from "express";
import { campaignsRouter } from "./routes/campaigns";
import { sendersRouter } from "./routes/senders";

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/campaigns", campaignsRouter);
app.use("/api/senders", sendersRouter);

const port = Number(process.env.PORT ?? 4000);

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});