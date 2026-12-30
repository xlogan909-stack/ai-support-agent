import { pool } from ".";

export const insertLLMCall = async (
    model: string,
    inputTokens: number,
    outputTokens: number,
    cost: number,
) => {
    await pool.query(
        `INSERT INTO llm_calls (model, input_tokens, output_tokens, cost) VALUES ($1, $2, $3, $4)`,
        [model, inputTokens, outputTokens, cost],
    );
};

export const getCostLast24h = async () => {
    const query = `SELECT SUM(cost) AS total FROM llm_calls WHERE created_at > NOW() - INTERVAL '1 day'`;
    const result = await pool.query(query);
    return Number(result.rows[0].total);
};

export const getLLMStatsLast24h = async () => {
    // SUM is NUMERIC and COUNT is BIGINT: pg returns both as strings, so cast to numbers here
    const result = await pool.query(
        `SELECT COALESCE(SUM(cost), 0)::float AS cost, COUNT(*)::int AS calls FROM llm_calls WHERE created_at > NOW() - INTERVAL '1 day'`,
    );
    return result.rows[0] as { cost: number; calls: number };
};
