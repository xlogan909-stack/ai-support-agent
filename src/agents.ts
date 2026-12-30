import { ChatCompletionMessageParam } from "groq-sdk/resources/chat.js";
import { searchDocs } from "./db/docs";
import { getOrder } from "./db/orders";
import { chat } from "./llm";
import { tools } from "./tools";
import { logger } from "./logger";
import { createRefundRequest } from "./db/refund";
import { detectInjection } from "./guard";

export const runTool = async (name: string, args: Record<string, string>) => {
    if (name === "getOrder") {
        const result = await getOrder(args.orderId);
        return JSON.stringify(result);
    }
    if (name === "searchDocs") {
        const results = await searchDocs(args.query);
        return JSON.stringify(results);
    }
    if (name === "createRefundRequest") {
        try {
            const result = await createRefundRequest(args.orderId, args.reason);
            return JSON.stringify(result);
        } catch {
            return JSON.stringify({ error: "order not found" });
        }
    }
    return JSON.stringify({ error: "unknown tool" });
};

const MAX_STEPS = 5;

// What the agent is doing right now, so a UI can show it live (e.g. over SSE)
export type AgentEvent = { type: "tool"; name: string } | { type: "answer"; text: string };

export const runAgent = async (userMessage: string, onStep?: (event: AgentEvent) => void) => {
    // Every way out of the agent sends the final answer to onStep too
    const finish = (text: string) => {
        onStep?.({ type: "answer", text });
        return text;
    };

    const isInjectedText = detectInjection(userMessage);
    if (isInjectedText) return finish("Sorry, I can't help with that request.");
    const message: ChatCompletionMessageParam[] = [
        {
            role: "system",
            content: [
                "You are a support agent for an online store. Use tools to check orders and help docs.",
                "Amounts are in Indian Rupees (₹).",
                "Refunds: when the customer asks for a refund, first check the order with getOrder, then call createRefundRequest.",
                "Only say a refund request was created after createRefundRequest returns an id; if it returns an error, say so.",
                "If it returns alreadyRequested: true, tell the customer a request for this order is already pending.",
                "Never say a refund is done; say it is sent for admin approval.",
            ].join(" "),
        },
        { role: "user", content: userMessage },
    ];

    for (let step = 0; step < MAX_STEPS; step++) {
        const reply = await chat(message, { tools });
        message.push(reply);
        if (!reply.tool_calls?.length) {
            logger.info({ step }, "agent answered");
            return finish(reply.content ?? "");
        }
        for (const call of reply.tool_calls) {
            onStep?.({ type: "tool", name: call.function.name });
            const arge = JSON.parse(call.function.arguments);
            const start = Date.now();
            const result = await runTool(call.function.name, arge);
            logger.info(
                { step, tool: call.function.name, args: arge, ms: Date.now() - start },
                "tool call",
            );
            message.push({ role: "tool", tool_call_id: call.id, content: result });
        }
    }
    logger.warn({ maxSteps: MAX_STEPS }, "agent hit max steps");
    return finish("Sorry, I couldn't finish. A human will help you.");
};
