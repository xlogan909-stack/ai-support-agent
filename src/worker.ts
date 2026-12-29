import "dotenv/config";
import { Worker } from "bullmq";
import { classifyTicket } from "./classifier";
import { insertTicket } from "./db/tickets";
import cron from "node-cron";
import { sendDailyDigest } from "./digest";
import { checkCostAlert } from "./costAlert";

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

// Every day at 9:00 AM IST
cron.schedule(
    "0 9 * * *",
    () => {
        sendDailyDigest().catch((err) => console.error("Daily digest failed", err.message));
    },
    { timezone: "Asia/Kolkata" },
);

// Every hour: alert on Discord if the last 24h AI cost is over COST_ALERT_USD
cron.schedule("0 * * * *", () => {
    checkCostAlert().catch((err) => console.error("Cost alert failed", err.message));
});
