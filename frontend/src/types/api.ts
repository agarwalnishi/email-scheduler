export type User = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
};

export type Sender = {
  id: string;
  email: string;
};

export type EmailStatus = "SCHEDULED" | "SENDING" | "SENT" | "FAILED";

export type EmailListItem = {
  id: string;
  recipient: string;
  subject: string;
  preview: string;
  status: EmailStatus;
  scheduledAt: string;
  sentAt: string | null;
  starred: boolean;
};

export type EmailListResponse = {
  items: EmailListItem[];
  page: number;
  pageSize: number;
  total: number;
};

export type EmailCounts = {
  scheduled: number;
  sent: number;
};

export type EmailDetail = EmailListItem & {
  from: string;
  body: string;
  previewUrl: string | null;
  error: string | null;
};

export type CreateCampaignInput = {
  senderId: string;
  subject: string;
  body: string;
  recipients: string[];
  startAt?: string;
  delaySeconds: number;
  hourlyLimit: number;
};

export type CreateCampaignResponse = {
  campaignId: string;
  count: number;
  firstSendAt: string;
  lastSendAt: string;
};

export type SlackStatus = {
  connected: boolean;
  channel: string | null;
  teamName: string | null;
};

export type Tab = "scheduled" | "sent";