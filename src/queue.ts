import "dotenv/config";
import { Queue } from "bullmq";

export const ticketQueue = new Queue("tickets", { connection: { url: process.env.REDIS_URL } });
