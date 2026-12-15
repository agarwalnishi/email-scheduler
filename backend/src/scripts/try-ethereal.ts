import nodemailer from "nodemailer";
import { createEtherealAccount, createTransport } from "../lib/mailer";

async function main() {
  const sender = await createEtherealAccount();
  console.log("Sender created:", sender.email);

  const transporter = createTransport(sender.email, sender.smtpPass);

  const info = await transporter.sendMail({
    from: sender.email,
    to: "test@example.com",
    subject: "Hello from my email scheduler",
    html: "<p>If you can read this, sending works.</p>",
  });

  console.log("Message ID:", info.messageId);
  console.log("Preview URL:", nodemailer.getTestMessageUrl(info));
}

main();