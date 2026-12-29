import { pool } from ".";

// If the order already has a pending request, return that one instead of creating a duplicate
export const createRefundRequest = async (orderId: string, reason: string) => {
    const inserted = await pool.query(
        `INSERT INTO refund_requests (order_id, reason) VALUES ($1, $2)
         ON CONFLICT (order_id) WHERE status = 'pending' DO NOTHING
         RETURNING id, status`,
        [orderId, reason],
    );
    if (inserted.rows[0]) {
        return { ...inserted.rows[0], alreadyRequested: false };
    }

    const existing = await pool.query(
        `SELECT id, status FROM refund_requests WHERE order_id = $1 AND status = 'pending'`,
        [orderId],
    );
    return { ...existing.rows[0], alreadyRequested: true };
};

export const getPendingRefunds = async () => {
    const result = await pool.query(
        `SELECT id, order_id, reason, status, created_at FROM refund_requests WHERE status = 'pending' ORDER BY created_at`,
    );
    return result.rows;
};

// Only a pending request can be decided, so the same refund is never approved twice
export const decideRefund = async (id: number, status: "approved" | "rejected") => {
    const result = await pool.query(
        `UPDATE refund_requests SET status = $1, decided_at = NOW() WHERE id = $2 AND status = 'pending' RETURNING id, order_id, status, decided_at`,
        [status, id],
    );
    return result.rows[0] ?? null;
};
