import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export const SESSION_COOKIE = "session";
const SESSION_DAYS = 7;

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is missing in .env");
  return secret;
}

export function createSessionToken(userId: string) {
  return jwt.sign({ sub: userId }, getSecret(), { expiresIn: `${SESSION_DAYS}d` });
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  path: "/",
};

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[SESSION_COOKIE];

  if (!token) {
    res.status(401).json({ error: "Not logged in" });
    return;
  }

  try {
    const payload = jwt.verify(token, getSecret()) as jwt.JwtPayload;
    if (!payload.sub) throw new Error("Token has no user");
    req.userId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: "Session expired, please log in again" });
  }
}

export function createStateToken(userId: string, purpose: string) {
  return jwt.sign({ sub: userId, purpose }, getSecret(), { expiresIn: "10m" });
}

export function verifyStateToken(token: string, purpose: string) {
  try {
    const payload = jwt.verify(token, getSecret()) as jwt.JwtPayload;
    if (payload.purpose !== purpose || !payload.sub) return null;
    return payload.sub;
  } catch {
    return null;
  }
}