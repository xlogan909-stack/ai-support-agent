import "dotenv/config";
import express from "express";
import { z } from "zod";
import { classifyTicket } from "./classifier";
import { insertTicket } from "./db/tickets";

const app = express();
const textSchema = z.object({
    text: z.string().min(1).max(1000),
});

app.use(express.json());

app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok" });
});

app.post("/tickets", async (req, res) => {
    const parseResult = textSchema.safeParse(req.body);
    if (!parseResult.success) {
        return res.status(400).json({ error: "Invalid text" });
    }
    const text = parseResult.data.text;
    classifyTicket(text)
        .then((c) => insertTicket({ ...c, text }))
        .catch(console.error);

    res.status(202).json({ status: "accepted" });
});

app.listen(3000, () => {
    console.log("Server is running on port 3000");
});
