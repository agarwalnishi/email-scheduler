import { Router } from "express";
import { createCampaignSchema } from "../validation/campaign";
import { scheduleCampaign } from "../services/campaignService";

export const campaignsRouter = Router();

campaignsRouter.post("/", async (req, res) => {
  const parsed = createCampaignSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.issues });
    return;
  }

  try {
    const result = await scheduleCampaign(req.userId!, parsed.data);
    res.status(201).json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "SENDER_NOT_FOUND") {
      res.status(404).json({ error: "Sender not found" });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});