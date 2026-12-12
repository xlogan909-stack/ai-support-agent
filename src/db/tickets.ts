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
