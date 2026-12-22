import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getOrder } from "./db/orders";
import { searchDocs } from "./db/docs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const mcp = new McpServer({ name: "ai-support-agent", version: "1.0.0" });

mcp.registerTool(
    "getOrder",
    {
        description: "Get an order's status and details by order ID like ORD-1001",
        inputSchema: { orderId: z.string() },
    },
    async ({ orderId }) => {
        const order = await getOrder(orderId);
        return {
            content: [{ type: "text", text: JSON.stringify(order) }],
        };
    },
);

mcp.registerTool(
    "searchDocs",
    {
        description:
            "Search store help docs: refund, shipping, exchange, payments, account policies",
        inputSchema: { query: z.string() },
    },
    async ({ query }) => {
        const result = await searchDocs(query);
        return {
            content: [{ type: "text", text: JSON.stringify(result) }],
        };
    },
);

const stdioTransport = new StdioServerTransport();

mcp.connect(stdioTransport);
