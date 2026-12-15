import "dotenv/config";
import { prisma } from "../lib/prisma";
import { createEtherealAccount } from "../lib/mailer";

async function main() {
  const user = await prisma.user.upsert({
    where: { googleId: "dev-user" },
    update: {},
    create: {
      googleId: "dev-user",
      email: "dev@example.com",
      name: "Dev User",
    },
  });

  const existing = await prisma.sender.findFirst({ where: { userId: user.id } });
  if (existing) {
    console.log("Sender already exists:", existing.email);
    return;
  }

  const account = await createEtherealAccount();
  const sender = await prisma.sender.create({
    data: { userId: user.id, email: account.email, smtpPass: account.smtpPass },
  });

  console.log("User:", user.id);
  console.log("Sender:", sender.email);
}

main().finally(() => prisma.$disconnect());