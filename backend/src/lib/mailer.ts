import nodemailer from "nodemailer";

export async function createEtherealAccount() {
  const account = await nodemailer.createTestAccount();
  return { email: account.user, smtpPass: account.pass };
}

export function createTransport(email: string, smtpPass: string) {
  return nodemailer.createTransport({
    host: "smtp.ethereal.email",
    port: 587,
    auth: { user: email, pass: smtpPass },
  });
}