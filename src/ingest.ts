import "dotenv/config";
import fs from "fs";
import { embed } from "./embed";
import { insertDoc } from "./db/docs";
import { pool } from "./db";

export const insertDocsToDB = async () => {
    const helperdocs = fs.readdirSync("help-docs");
    await pool.query("TRUNCATE docs;");
    for (const files of helperdocs) {
        const content = fs.readFileSync(`help-docs/${files}`, "utf-8");
        await insertDoc({ source: files, content, embedding: await embed(content) });
    }
};

insertDocsToDB().finally(() => pool.end());
