import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import path from "path";
import { z } from "zod";

import { ticketQueue } from "./queue";
import { decideRefund, getPendingRefunds } from "./db/refund";
import { detectInjection } from "./guard";
import { sleep } from "./llm";
import { runAgent } from "./agents";
import { getRecentTickets, getTicketStatsLast24h } from "./db/tickets";
import { getLLMStatsLast24h } from "./db/llmCalls";
import { sendDailyDigest } from "./digest";

const app = express();
const textSchema = z.object({
    text: z.string().min(1).max(1000),
});

app.use(express.json());

app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok" });
});

const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    const adminHeader = req.header("x-admin-token");
    const adminENV = process.env.ADMIN_TOKEN;
    if (!adminENV || adminHeader !== adminENV) {
        return res.status(401).json({
            message: "unauthorize",
        });
    }
    return next();
};
app.post("/tickets", async (req, res) => {
    const parseResult = textSchema.safeParse(req.body);
    if (!parseResult.success) {
        return res.status(400).json({ error: "Invalid text" });
    }
    const text = parseResult.data.text;

    const isInjectionText = detectInjection(text);

    if (isInjectionText) return res.status(400).json({ error: "message blocked " });

    await ticketQueue.add(
        "classify",
        { text },
        { attempts: 3, backoff: { type: "exponential", delay: 2000 } },
    );

    res.status(202).json({ status: "accepted" });
});

app.get("/refunds", requireAdmin, async (req, res) => {
    const result = await getPendingRefunds();
    return res.status(200).json({
        refunds: result,
    });
});

const refundIdSchema = z.coerce.number().int().positive();

// Same logic for approve and reject, only the new status differs
const decide = (status: "approved" | "rejected") => async (req: Request, res: Response) => {
    const parseResult = refundIdSchema.safeParse(req.params.id);
    if (!parseResult.success) {
        return res.status(400).json({ error: "Invalid refund id" });
    }

    const refund = await decideRefund(parseResult.data, status);
    if (!refund) {
        return res.status(404).json({ error: "Refund not found or already decided" });
    }
    return res.status(200).json({ refund });
};

app.get("/stream-test", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream")
        .setHeader("Cache-Control", "no-cache")
        .setHeader("Connection", "keep-alive");

    // Each SSE message is "data: ...\n\n"; the blank line ends one message
    for (const text of ["Hello", "aapka order", "delivered hai"]) {
        res.write(`data: ${text}\n\n`);
        await sleep(1000);
    }
    res.end();
});
const chatSchema = z.object({
    message: z.string().min(1).max(1000),
});

app.post("/chat", async (req, res) => {
    const parseResult = chatSchema.safeParse(req.body);
    if (!parseResult.success) {
        return res.status(400).json({ error: "Invalid message" });
    }

    res.setHeader("Content-Type", "text/event-stream")
        .setHeader("Cache-Control", "no-cache")
        .setHeader("Connection", "keep-alive");

    // Every agent step (tool call, final answer) goes to the browser as one SSE message
    try {
        await runAgent(parseResult.data.message, (event) => {
            res.write(`data: ${JSON.stringify(event)}\n\n`);
        });
    } catch {
        res.write(`data: ${JSON.stringify({ type: "error", text: "Something went wrong" })}\n\n`);
    }
    res.end();
});
app.post("/refunds/:id/approve", requireAdmin, decide("approved"));
app.post("/refunds/:id/reject", requireAdmin, decide("rejected"));

// Admin dashboard (web/ Admin tab): read-only stats + a manual digest trigger
app.get("/admin/tickets", requireAdmin, async (req, res) => {
    res.status(200).json({ tickets: await getRecentTickets() });
});

app.get("/admin/stats", requireAdmin, async (req, res) => {
    const [llm, ticketsByCategory, pendingRefunds] = await Promise.all([
        getLLMStatsLast24h(),
        getTicketStatsLast24h(),
        getPendingRefunds(),
    ]);
    res.status(200).json({
        cost24h: llm.cost,
        aiCalls24h: llm.calls,
        ticketsByCategory,
        pendingRefunds: pendingRefunds.length,
    });
});

app.post("/admin/digest", requireAdmin, async (req, res) => {
    try {
        await sendDailyDigest();
        res.status(200).json({ status: "sent" });
    } catch {
        res.status(502).json({ error: "Digest could not be sent" });
    }
});
// Production: serve the built React app (web/dist) from the same server, so chat UI and API
// share one URL (no CORS). In dev, Vite serves it instead and this folder may not exist.
app.use(express.static(path.join(process.cwd(), "web/dist")));

// Hosts like Railway pick the port and pass it in PORT
const PORT = Number(process.env.PORT ?? 3000);

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
