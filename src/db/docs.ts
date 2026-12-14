import { pool } from ".";
import { embed } from "../embed";

const insertDocQuery = `INSERT INTO docs (source, content, embedding) VALUES ($1, $2, $3) RETURNING id;`;

export const insertDoc = async (doc: { source: string; content: string; embedding: number[] }) => {
    const { source, content, embedding } = doc;
    const result = await pool.query(insertDocQuery, [source, content, JSON.stringify(embedding)]);
    return result.rows[0];
};

export const searchDocs = async (
    query: string,
    limit = 3,
): Promise<{ source: string; content: string }[]> => {
    const queryEmbedding = await embed(query);
    const sqlQuery = `SELECT source, content FROM docs ORDER BY embedding <=> $1 LIMIT $2;`;
    const result = await pool.query(sqlQuery, [JSON.stringify(queryEmbedding), limit]);
    return result.rows;
};
