import pino from "pino";

const isDev = process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test";

// Prod: one JSON line per log (for log tools). Dev: pretty, colored output.
export const logger = pino({
    level: process.env.LOG_LEVEL ?? "info",
    transport: isDev ? { target: "pino-pretty" } : undefined,
});
