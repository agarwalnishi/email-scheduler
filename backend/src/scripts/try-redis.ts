import "dotenv/config";
import { redis } from "../lib/redis";

async function main() {
  await redis.set("hello", "world");
  const value = await redis.get("hello");
  console.log("Redis says:", value);
  await redis.quit();
}

main();