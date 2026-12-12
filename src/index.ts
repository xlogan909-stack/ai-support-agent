import "dotenv/config";
import { classifyTicket } from "./classifier";
import { pool } from "./db";
import { insertTicket } from "./db/tickets";

const main = async () => {
    const text = "Mera order 5 din se nahi aaya, paisa wapas chahiye!!";
    const classification = await classifyTicket(text);
    const saved = await insertTicket({ ...classification, text });
    console.log("saved ticket:", saved);
};

main()
    .catch(console.error)
    .finally(() => pool.end());
