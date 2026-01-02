import type { Queue } from "bullmq";

let queue: Queue | null = null;

export function getEmailQueue(): Queue {
  if (queue) return queue;
  const { Queue } = require("bullmq");
  const { redis } = require("../lib/redis");
  queue = new Queue("email", { connection: redis });
  return queue!;
}
