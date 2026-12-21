import { getPendingRefunds } from "./db/refund";
import { getTicketStatsLast24h } from "./db/tickets";

export const buildDigest = async () => {
    const [stats, pendingRefunds] = await Promise.all([
        getTicketStatsLast24h(),
        getPendingRefunds(),
    ]);

    const tickets = stats.length ? stats.map((s) => `${s.category} ${s.count}`).join(", ") : "none";

    return [
        "📊 Daily digest",
        `Tickets (24h): ${tickets}`,
        `Pending refunds: ${pendingRefunds.length}`,
    ].join("\n");
};

export const sendToDiscord = async (message: string) => {
    const url = process.env.DISCORD_WEBHOOK_URL;
    if (!url) {
        throw new Error("DISCORD_WEBHOOK_URL is not set");
    }

    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: message }),
    });
    if (!res.ok) {
        throw new Error(`Discord webhook failed: ${res.status}`);
    }
};

export const sendDailyDigest = async () => {
    const message = await buildDigest();
    await sendToDiscord(message);
};
