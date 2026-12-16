import { Client } from "@elastic/elasticsearch";
import { EmailStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { toPreview } from "./preview";

export const es = new Client({
  node: process.env.ELASTICSEARCH_URL ?? "http://localhost:9200",
});

export const EMAIL_INDEX = "emails";

type EmailDoc = {
  userId: string;
  recipient: string;
  subject: string;
  preview: string;
  status: EmailStatus;
  scheduledAt: Date;
  sentAt: Date | null;
  starred: boolean;
};

export async function ensureEmailIndex() {
  try {
    const exists = await es.indices.exists({ index: EMAIL_INDEX });
    if (exists) return;

    await es.indices.create({
      index: EMAIL_INDEX,
      mappings: {
        properties: {
          userId: { type: "keyword" },
          recipient: { type: "text", fields: { keyword: { type: "keyword" } } },
          subject: { type: "text" },
          preview: { type: "text" },
          status: { type: "keyword" },
          scheduledAt: { type: "date" },
          sentAt: { type: "date" },
          starred: { type: "boolean" },
        },
      },
    });
    console.log(`Created search index "${EMAIL_INDEX}"`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!message.includes("resource_already_exists")) {
      console.error("Could not create search index:", message);
    }
  }
}

export async function syncEmailsToSearch(ids: string[]) {
  const CHUNK = 500;

  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunkIds = ids.slice(i, i + CHUNK);

    try {
      const emails = await prisma.email.findMany({
        where: { id: { in: chunkIds } },
        include: { campaign: { select: { userId: true, subject: true, body: true } } },
      });

      const operations = emails.flatMap((e) => [
        { index: { _index: EMAIL_INDEX, _id: e.id } },
        {
          userId: e.campaign.userId,
          recipient: e.recipient,
          subject: e.campaign.subject,
          preview: toPreview(e.campaign.body),
          status: e.status,
          scheduledAt: e.scheduledAt,
          sentAt: e.sentAt,
          starred: e.starred,
        } satisfies EmailDoc,
      ]);

      if (operations.length === 0) continue;

      const result = await es.bulk({ operations });
      if (result.errors) {
        console.error("Some emails failed to index in Elasticsearch");
      }
    } catch (err) {
      console.error("Search sync failed:", err instanceof Error ? err.message : err);
    }
  }
}

export async function searchEmails(
  userId: string,
  q: string,
  statuses: EmailStatus[],
  page: number,
  pageSize: number,
) {
  const result = await es.search<EmailDoc>({
    index: EMAIL_INDEX,
    from: (page - 1) * pageSize,
    size: pageSize,
    query: {
      bool: {
        filter: [{ term: { userId } }, { terms: { status: statuses } }],
        must: [
          {
            multi_match: {
              query: q,
              fields: ["recipient^3", "subject^2", "preview"],
              fuzziness: "AUTO",
            },
          },
        ],
      },
    },
  });

  const total =
    typeof result.hits.total === "number" ? result.hits.total : (result.hits.total?.value ?? 0);

  const items = result.hits.hits.map((hit) => ({
    id: hit._id,
    recipient: hit._source?.recipient,
    subject: hit._source?.subject,
    preview: hit._source?.preview,
    status: hit._source?.status,
    scheduledAt: hit._source?.scheduledAt,
    sentAt: hit._source?.sentAt,
    starred: hit._source?.starred,
  }));

  return { items, total };
}