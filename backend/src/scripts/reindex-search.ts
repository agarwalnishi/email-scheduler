import "dotenv/config";
import { prisma } from "../lib/prisma";
import { ensureEmailIndex, syncEmailsToSearch } from "../lib/search";

async function main() {
  await ensureEmailIndex();

  const emails = await prisma.email.findMany({ select: { id: true } });
  await syncEmailsToSearch(emails.map((e) => e.id));

  console.log(`Indexed ${emails.length} emails`);
  await prisma.$disconnect();
}

main();