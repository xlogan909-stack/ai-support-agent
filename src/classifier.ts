import { z } from "zod";
import { callLLM } from "./llm";

export type TicketClassification = z.infer<typeof TicketClassificationSchema>;

export const TicketClassificationSchema = z.object({
    category: z.enum(["order_status", "refund", "product_question", "account", "other"]),
    priority: z.enum(["low", "medium", "high"]),
    sentiment: z.enum(["positive", "neutral", "angry"]),
    summary: z.string().min(1).max(200),
});

const SYSTEM_PROMPT = `You are a customer support ticket classifier for an online store.
Read the customer's message and respond with JSON only, in this exact shape:

{
  "category": "order_status" | "refund" | "product_question" | "account" | "other",
  "priority": "low" | "medium" | "high",
  "sentiment": "positive" | "neutral" | "angry",
  "summary": "one short sentence in English, max 200 characters"
}

Rules:
- priority "high" if the customer is angry, mentions money, or the order is very late.
- Use "other" if no category fits.
- Do not add any extra fields or text.`;

export const classifyTicket = async (text: string): Promise<TicketClassification> => {
    const raw = await callLLM(
        [
            {
                role: "system",
                content: SYSTEM_PROMPT,
            },
            {
                role: "user",
                content: text,
            },
        ],
        {
            json: true,
        },
    );
    return TicketClassificationSchema.parse(JSON.parse(raw));
};
