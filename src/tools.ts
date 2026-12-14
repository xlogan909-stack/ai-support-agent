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
];
