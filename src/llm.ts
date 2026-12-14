import * as dotenv from "dotenv";
import Groq from "groq-sdk";
import {
    ChatCompletionMessage,
    ChatCompletionMessageParam,
    ChatCompletionTool,
} from "groq-sdk/resources/chat.js";

dotenv.config();

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0 });
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;
const TIMEOUT_MS = 30_000;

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
            console.log(
                `attempt ${attempt + 1}: ${Date.now() - start}ms, tokens in=${res.usage?.prompt_tokens} out=${res.usage?.completion_tokens}`,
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
    const message = await chat(messages, options);
    return message.content ?? "";
};
