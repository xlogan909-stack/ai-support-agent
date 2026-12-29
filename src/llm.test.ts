import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Groq from "groq-sdk";
import { callLLM, isRetryable, withTimeout } from "./llm";

// Runs before imports: fake env so the Groq client can be created (CI has no .env)
const { createMock } = vi.hoisted(() => {
    process.env.GROQ_API_KEY = "test-key";
    process.env.AI_MODEL = "test-model";
    process.env.LLM_CACHE = "off";
    return { createMock: vi.fn() };
});

// Real Groq (error classes etc.), but chat.completions.create is a mock — no network calls
vi.mock("groq-sdk", async (importOriginal) => {
    const actual = await importOriginal<typeof import("groq-sdk")>();
    class MockGroq extends actual.default {
        chat = { completions: { create: createMock } } as never;
    }
    return { ...actual, default: MockGroq };
});

const rateLimitError = () => new Groq.RateLimitError(429, undefined, "rate limited", new Headers());
const authError = () => new Groq.AuthenticationError(401, undefined, "invalid key", new Headers());
const okResponse = (content: string) => ({
    choices: [{ message: { content } }],
    usage: { prompt_tokens: 10, completion_tokens: 5 },
});
const messages = [{ role: "user" as const, content: "hi" }];

beforeEach(() => {
    createMock.mockReset();
    vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("isRetryable", () => {
    it("retries rate limit (429)", () => {
        expect(isRetryable(rateLimitError())).toBe(true);
    });

    it("retries server errors (5xx)", () => {
        expect(
            isRetryable(new Groq.InternalServerError(503, undefined, "down", new Headers())),
        ).toBe(true);
    });

    it("retries connection errors and SDK timeouts", () => {
        expect(isRetryable(new Groq.APIConnectionError({ message: "no network" }))).toBe(true);
        expect(isRetryable(new Groq.APIConnectionTimeoutError())).toBe(true);
    });

    it("retries our own timeout", () => {
        expect(isRetryable(new Error("LLM timeout after 30000ms"))).toBe(true);
    });

    it("does not retry auth errors (401)", () => {
        expect(isRetryable(authError())).toBe(false);
    });

    it("does not retry unknown errors or non-errors", () => {
        expect(isRetryable(new Error("something else"))).toBe(false);
        expect(isRetryable("random string")).toBe(false);
    });
});

describe("withTimeout", () => {
    it("returns the value when the promise is fast", async () => {
        await expect(withTimeout(Promise.resolve("ok"), 1000)).resolves.toBe("ok");
    });

    it("rejects when the promise takes too long", async () => {
        vi.useFakeTimers();
        const result = withTimeout(new Promise(() => {}), 1000);
        const assertion = expect(result).rejects.toThrow("LLM timeout after 1000ms");
        await vi.advanceTimersByTimeAsync(1000);
        await assertion;
    });
});

describe("callLLM", () => {
    it("returns the content on first try", async () => {
        createMock.mockResolvedValueOnce(okResponse("hello"));

        await expect(callLLM(messages)).resolves.toBe("hello");
        expect(createMock).toHaveBeenCalledTimes(1);
        expect(createMock).toHaveBeenCalledWith({ model: "test-model", messages });
    });

    it("retries retryable errors with backoff (1s, 2s), then succeeds", async () => {
        vi.useFakeTimers();
        createMock
            .mockRejectedValueOnce(rateLimitError())
            .mockRejectedValueOnce(rateLimitError())
            .mockResolvedValueOnce(okResponse("finally"));

        const result = callLLM(messages);

        await vi.advanceTimersByTimeAsync(999);
        expect(createMock).toHaveBeenCalledTimes(1); // still waiting 1s
        await vi.advanceTimersByTimeAsync(1);
        expect(createMock).toHaveBeenCalledTimes(2);
        await vi.advanceTimersByTimeAsync(2000);
        expect(createMock).toHaveBeenCalledTimes(3);

        await expect(result).resolves.toBe("finally");
    });

    it("does not retry non-retryable errors", async () => {
        const error = authError();
        createMock.mockRejectedValueOnce(error);

        await expect(callLLM(messages)).rejects.toBe(error);
        expect(createMock).toHaveBeenCalledTimes(1);
    });

    it("gives up after MAX_RETRIES (4 attempts total)", async () => {
        vi.useFakeTimers();
        const error = rateLimitError();
        createMock.mockRejectedValue(error);

        const result = callLLM(messages);
        const assertion = expect(result).rejects.toBe(error);
        await vi.runAllTimersAsync();
        await assertion;
        expect(createMock).toHaveBeenCalledTimes(4);
    });

    it("throws if AI_MODEL is not set", async () => {
        vi.stubEnv("AI_MODEL", "");

        await expect(callLLM(messages)).rejects.toThrow("AI_MODEL is not set");
        expect(createMock).not.toHaveBeenCalled();
        vi.unstubAllEnvs();
    });
});
