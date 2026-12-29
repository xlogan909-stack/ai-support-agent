import crypto from "crypto";
import { ChatCompletionMessageParam } from "groq-sdk/resources/chat.js";
import Redis from "ioredis";

// Connect only when the cache is first used, and give up quickly when Redis is down
// (e.g. evals in CI), so a missing cache never blocks or hangs an AI call
export const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    retryStrategy: (times) => (times > 3 ? null : 200),
});
redis.on("error", () => {});

export const makeCacheKey = (model: string, messages: ChatCompletionMessageParam[]) => {
    const llm = JSON.stringify({ model, messages });
    const hash = crypto.createHash("sha256").update(llm).digest("hex");
    const result = "llm:" + hash;
    return result;
};
