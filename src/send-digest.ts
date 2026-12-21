import "dotenv/config";
import { pool } from "./db";
import { sendDailyDigest } from "./digest";

const main = async () => {
    try {
        await sendDailyDigest();
        console.log("Digest sent");
    } finally {
        await pool.end();
    }
};

main();
