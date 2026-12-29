import { pool } from ".";
import type { TicketClassification } from "../classifier";

const ticketInsertQuery = `INSERT INTO tickets (text, category, priority, sentiment, summary) VALUES ($1, $2, $3, $4, $5) RETURNING *;`;

export const insertTicket = async (ticket: TicketClassification & { text: string }) => {
    const { text, category, priority, sentiment, summary } = ticket;
    const result = await pool.query(ticketInsertQuery, [
        text,
        category,
        priority,
        sentiment,
        summary,
    ]);
    return result.rows[0];
};

export const getTicketStatsLast24h = async () => {
    // COUNT is a bigint, which pg returns as a string; ::int makes it a number
    const result = await pool.query(
        `SELECT category, COUNT(*)::int AS count FROM tickets WHERE created_at > NOW() - INTERVAL '1 day' GROUP BY category ORDER BY count DESC`,
    );
    return result.rows;
};

export const getRecentTickets = async (limit = 20) => {
    const result = await pool.query(
        `SELECT id, text, category, priority, sentiment, summary, created_at FROM tickets ORDER BY created_at DESC LIMIT $1`,
        [limit],
    );
    return result.rows;
};
