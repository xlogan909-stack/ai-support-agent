import { ChatCompletionTool } from "groq-sdk/resources/chat.js";

export const tools: ChatCompletionTool[] = [
    {
        type: "function",
        function: {
            name: "getOrder",
            description: "Get an order's status and details by order ID like ORD-1001",
            parameters: {
                type: "object",
                properties: {
                    orderId: {
                        type: "string",
                        description: "The order ID to retrieve",
                    },
                },
                required: ["orderId"],
            },
        },
    },
    {
        type: "function",
        function: {
            name: "searchDocs",
            description:
                "Search store help docs: refund, shipping, exchange, payments, account policies",
            parameters: {
                type: "object",
                properties: {
                    query: {
                        type: "string",
                        description: "The search query to find relevant documentation",
                    },
                },
                required: ["query"],
            },
        },
    },
    {
        type: "function",
        function: {
            name: "createRefundRequest",
            description:
                "Create a refund request for an order. This does NOT refund money; it only creates a pending request that an admin must approve. Use only when the customer clearly asks for a refund and you have checked the order with getOrder.",
            parameters: {
                type: "object",
                properties: {
                    orderId: {
                        type: "string",
                        description: "The order ID to refund, like ORD-1001",
                    },
                    reason: {
                        type: "string",
                        description: "Short reason the customer gave for the refund",
                    },
                },
                required: ["orderId", "reason"],
            },
        },
    },
];
