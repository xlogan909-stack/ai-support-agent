import { getCostLast24h } from "./db/llmCalls";
import { sendToDiscord } from "./digest";

export const checkCostAlert = async () => {
    const total = await getCostLast24h();
    const limit = Number(process.env.COST_ALERT_USD ?? 1);

    if (total > limit) {
        // 4 decimals: small test amounts like $0.0004 would show as $0.00 with toFixed(2)
        await sendToDiscord(`⚠️ AI cost alert: $${total.toFixed(4)} in last 24h (limit $${limit})`);
    }
};
