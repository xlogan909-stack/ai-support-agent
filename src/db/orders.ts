import { pool } from ".";

export const getOrder = async (id: string) => {
    // No customer_email: this result goes to the AI and can end up in its reply
    const result = await pool.query(
        "SELECT id, item, amount, status, created_at FROM orders WHERE id = $1",
        [id],
    );
    return result.rows[0] ?? null;
};
