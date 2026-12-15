import { z } from "zod";

export const createCampaignSchema = z.object({
  senderId: z.uuid(),
  subject: z.string().trim().min(1).max(200),
  body: z.string().min(1),
  recipients: z.array(z.email()).min(1).max(10000),
  startAt: z.coerce.date().optional(),
  delaySeconds: z.number().int().min(0).max(3600),
  hourlyLimit: z.number().int().min(1).max(10000),
});

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;