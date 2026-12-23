import { redis } from "./redis";

const WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS ?? 3_600_000);
const MAX_PER_SENDER = Number(process.env.MAX_EMAILS_PER_HOUR_PER_SENDER ?? 200);

const TAKE_SLOT_SCRIPT = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[2])
end
if count > tonumber(ARGV[1]) then
  redis.call("DECR", KEYS[1])
  return 0
end
return 1
`;

export function currentWindow(now = Date.now()) {
  return Math.floor(now / WINDOW_MS);
}

export async function tryTakeSlot(senderId: string, campaignLimit: number) {
  const limit = Math.min(campaignLimit, MAX_PER_SENDER);
  const window = currentWindow();
  const key = `rate:${senderId}:${window}`;

  const result = await redis.eval(TAKE_SLOT_SCRIPT, 1, key, limit, WINDOW_MS * 2);

  return { allowed: result === 1, window, limit };
}

export async function nextSlotTime(senderId: string, window: number, delayMs: number) {
  const nextWindowStart = (window + 1) * WINDOW_MS;
  const key = `spill:${senderId}:${window + 1}`;

  const position = await redis.incr(key);
  if (position === 1) {
    await redis.pexpire(key, WINDOW_MS * 2);
  }

  return nextWindowStart + (position - 1) * delayMs;
}

export async function claimLimitAlert(senderId: string, window: number) {
  const result = await redis.set(
    `limit-alert:${senderId}:${window}`,
    "1",
    "PX",
    WINDOW_MS * 2,
    "NX",
  );
  return result === "OK";
}