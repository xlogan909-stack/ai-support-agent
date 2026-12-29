import * as dotenv from "dotenv";
import Groq from "groq-sdk";
import {
    ChatCompletionMessage,
    ChatCompletionMessageParam,
    ChatCompletionTool,
} from "groq-sdk/resources/chat.js";
import { makeCacheKey, redis } from "./cache";
import { insertLLMCall } from "./db/llmCalls";

dotenv.config();

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0 });
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;
const TIMEOUT_MS = 30_000;
const CACHE_TTL_SECONDS = 86_400; // 1 day

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> => {
    let timer: NodeJS.Timeout;
    const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`LLM timeout after ${ms}ms`)), ms);
    });

    return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
};

export const isRetryable = (error: unknown): boolean => {
    if (
        error instanceof Groq.RateLimitError || // Status 429
        error instanceof Groq.InternalServerError || // Status 500, 502, 503, 504
        error instanceof Groq.APIConnectionError
    ) {
        return true;
    }
    if (error instanceof Error && error.message.startsWith("LLM timeout")) {
        return true;
    }
    return false;
};

type LLMOptions = { json?: boolean; tools?: ChatCompletionTool[] };

// Full message (content + tool_calls) — used by the agent
export const chat = async (
    messages: ChatCompletionMessageParam[],
    options?: LLMOptions,
): Promise<ChatCompletionMessage> => {
    const model = process.env.AI_MODEL;
    if (!model) {
        throw new Error("AI_MODEL is not set");
    }

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            const start = Date.now();
            const res = await withTimeout(
                groq.chat.completions.create({
                    model,
                    messages,
                    response_format: options?.json ? { type: "json_object" } : undefined,
                    tools: options?.tools,
                }),
                TIMEOUT_MS,
            );
            const inputTokens = res.usage?.prompt_tokens ?? 0;
            const outputTokens = res.usage?.completion_tokens ?? 0;
            const cost = calcCost(inputTokens, outputTokens);
            console.log(
                `attempt ${attempt + 1}: ${Date.now() - start}ms, tokens in=${inputTokens} out=${outputTokens} cost=$${cost.toFixed(6)}`,
            );
            // Not awaited, and errors are swallowed: a failed cost log must never fail the AI call
            insertLLMCall(model, inputTokens, outputTokens, cost).catch((err) =>
                console.error("cost log failed", err.message),
            );
            const message = res.choices[0]?.message;
            if (!message) {
                throw new Error("LLM returned no choices");
            }
            return message;
        } catch (error) {
            if (!isRetryable(error) || attempt === MAX_RETRIES) {
                throw error;
            }
            const delay = RETRY_DELAY_MS * 2 ** attempt;
            console.log(`attempt ${attempt + 1} failed, retrying in ${delay}ms`);
            await sleep(delay);
        }
    }

    throw new Error("unreachable");
};

// Just the text — used by the classifier
export const callLLM = async (
    messages: ChatCompletionMessageParam[],
    options?: LLMOptions,
): Promise<string> => {
    // Evals and tests set LLM_CACHE=off: they must hit the real model every time
    const useCache = process.env.LLM_CACHE !== "off";
    const key = makeCacheKey(process.env.AI_MODEL ?? "", messages);

    if (useCache) {
        try {
            const cached = await redis.get(key);
            if (cached !== null) {
                console.log("cache hit");
                return cached;
            }
        } catch {
            // Redis down: just call the model
        }
    }

    const message = await chat(messages, options);
    const text = message.content ?? "";

    if (useCache) {
        redis.set(key, text, "EX", CACHE_TTL_SECONDS).catch(() => {});
    }
    return text;
};

// Prices are USD per 1M tokens, from .env (input and output are priced differently)
export const calcCost = (inputTokens: number, outputTokens: number) => {
    const inputPrice = Number(process.env.AI_PRICE_INPUT_PER_M ?? 0);
    const outputPrice = Number(process.env.AI_PRICE_OUTPUT_PER_M ?? 0);
    const cost = (inputTokens * inputPrice + outputTokens * outputPrice) / 1_000_000;
    return cost;
};
