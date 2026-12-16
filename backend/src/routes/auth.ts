import { Router } from "express";
import crypto from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { prisma } from "../lib/prisma";
import { createEtherealAccount } from "../lib/mailer";
import {
  SESSION_COOKIE,
  createSessionToken,
  requireAuth,
  sessionCookieOptions,
} from "../lib/auth";

const google = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI,
);

const FRONTEND_URL = process.env.FRONTEND_URL ?? "http://localhost:3000";
const STATE_COOKIE = "oauth_state";
const SENDERS_PER_NEW_USER = 2;

export const authRouter = Router();

authRouter.get("/google", (_req, res) => {
  const state = crypto.randomBytes(16).toString("hex");

  res.cookie(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 10 * 60 * 1000,
  });

  const url = google.generateAuthUrl({
    scope: ["openid", "email", "profile"],
    state,
    prompt: "select_account",
  });

  res.redirect(url);
});

authRouter.get("/google/callback", async (req, res) => {
  const { code, state } = req.query;
  const savedState = req.cookies?.[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE);

  if (typeof code !== "string" || typeof state !== "string" || state !== savedState) {
    res.redirect(`${FRONTEND_URL}/login?error=invalid_state`);
    return;
  }

  try {
    const { tokens } = await google.getToken(code);
    if (!tokens.id_token) throw new Error("Google sent no ID token");

    const ticket = await google.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const profile = ticket.getPayload();
    if (!profile?.sub || !profile.email) throw new Error("Google profile is incomplete");

    const user = await prisma.user.upsert({
      where: { googleId: profile.sub },
      update: {
        email: profile.email,
        name: profile.name ?? profile.email,
        avatarUrl: profile.picture ?? null,
      },
      create: {
        googleId: profile.sub,
        email: profile.email,
        name: profile.name ?? profile.email,
        avatarUrl: profile.picture ?? null,
      },
    });

    const senderCount = await prisma.sender.count({ where: { userId: user.id } });
    for (let i = senderCount; i < SENDERS_PER_NEW_USER; i++) {
      const account = await createEtherealAccount();
      await prisma.sender.create({ data: { userId: user.id, ...account } });
    }

    res.cookie(SESSION_COOKIE, createSessionToken(user.id), sessionCookieOptions);
    res.redirect(`${FRONTEND_URL}/dashboard`);
  } catch (err) {
    console.error("Google login failed:", err);
    res.redirect(`${FRONTEND_URL}/login?error=google_failed`);
  }
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { id: true, name: true, email: true, avatarUrl: true },
  });

  if (!user) {
    res.clearCookie(SESSION_COOKIE, { path: "/" });
    res.status(401).json({ error: "User no longer exists" });
    return;
  }

  res.json(user);
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(SESSION_COOKIE, { path: "/" });
  res.json({ ok: true });
});