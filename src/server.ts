import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import { z } from "zod";

import { ticketQueue } from "./queue";
import { decideRefund, getPendingRefunds } from "./db/refund";
import { detectInjection } from "./guard";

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

app.post("/refunds/:id/approve", requireAdmin, decide("approved"));
app.post("/refunds/:id/reject", requireAdmin, decide("rejected"));
app.listen(3000, () => {
    console.log("Server is running on port 3000");
});
