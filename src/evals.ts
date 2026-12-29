import "dotenv/config";
import fs from "fs";
import { classifyTicket } from "./classifier";

const content = fs.readFileSync("evals/tickets.json", "utf-8");

const tickets = JSON.parse(content) as { text: string; category: string }[];

const PASS_THRESHOLD = 80;

const main = async () => {
    // Evals must test the real model, not answers saved in the cache
    process.env.LLM_CACHE = "off";
    let correct = 0;
    for (const ticket of tickets) {
        const result = await classifyTicket(ticket.text);
        await new Promise((r) => setTimeout(r, 6500));
        if (result.category === ticket.category) {
            correct++;
        } else {
            console.log(
                `FAIL: "${ticket.text}" expected ${ticket.category}, got ${result.category}`,
            );
        }
    }

    const score = Math.round((correct / tickets.length) * 100);
    console.log(`Score: ${correct}/${tickets.length} = ${score}%`);

    // Non-zero exit code makes the CI job fail
    if (score < PASS_THRESHOLD) {
        console.log(`Eval failed: score below ${PASS_THRESHOLD}%`);
        process.exitCode = 1;
    }
};

main();
