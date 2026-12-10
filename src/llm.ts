import * as dotenv from "dotenv";
import Groq from "groq-sdk";
//import { ChatCompletionMessageParam } from "groq-sdk/resources/chat.js";

dotenv.config();

//const groq = new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0 });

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

//export const callLLM = async (message: ChatCompletionMessageParam[]) => {};
