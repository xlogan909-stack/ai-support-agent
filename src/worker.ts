import "dotenv/config";
import { Worker } from "bullmq";
import { classifyTicket } from "./classifier";
import { insertTicket } from "./db/tickets";

const worker = new Worker(
    "tickets",
    async (job) => {
        const text = job.data.text;
        const result = await classifyTicket(text);
        await insertTicket({ ...result, text });
    },
    { connection: { url: process.env.REDIS_URL } },
);

worker.on("failed", (job, err) => console.error("Job failed", job?.id, err.message));
