import { useEffect, useRef, useState } from "react";
import "./Chat.css";

type Message = { role: "user" | "bot"; text: string };

// Same shape the server sends over SSE (see AgentEvent in src/agents.ts)
type AgentEvent =
    | { type: "tool"; name: string }
    | { type: "answer"; text: string }
    | { type: "error"; text: string };

const TOOL_STATUS: Record<string, string> = {
    getOrder: "🔍 Checking your order…",
    searchDocs: "📄 Searching help docs…",
    createRefundRequest: "💸 Creating a refund request…",
};

// The agent answers in Markdown; we only render **bold** and keep line breaks
const renderText = (text: string) =>
    text
        .split(/(\*\*[^*]+\*\*)/g)
        .map((part, i) =>
            part.startsWith("**") && part.endsWith("**") ? (
                <strong key={i}>{part.slice(2, -2)}</strong>
            ) : (
                part
            ),
        );

// Reads the POST /chat response stream and calls onEvent for every "data: {...}" message
const streamChat = async (message: string, onEvent: (event: AgentEvent) => void) => {
    const res = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
    });
    if (!res.ok || !res.body) {
        throw new Error(`Chat failed: ${res.status}`);
    }

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        // A message can arrive split across chunks, so only handle complete ones ("\n\n")
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
            if (part.startsWith("data: ")) {
                onEvent(JSON.parse(part.slice(6)));
            }
        }
    }
};

export function Chat() {
    const [messages, setMessages] = useState<Message[]>([
        {
            role: "bot",
            text: "Hi! 👋 Ask me about your order, refunds, shipping or anything else.",
        },
    ]);
    const [input, setInput] = useState("");
    const [status, setStatus] = useState<string | null>(null);
    const listRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
    }, [messages, status]);

    const send = async (e: React.FormEvent) => {
        e.preventDefault();
        const text = input.trim();
        if (!text || status) return;

        setMessages((m) => [...m, { role: "user", text }]);
        setInput("");
        setStatus("💭 Thinking…");

        try {
            await streamChat(text, (event) => {
                if (event.type === "tool") {
                    setStatus(TOOL_STATUS[event.name] ?? "⚙️ Working…");
                } else {
                    setMessages((m) => [...m, { role: "bot", text: event.text }]);
                }
            });
        } catch {
            setMessages((m) => [
                ...m,
                { role: "bot", text: "Sorry, something went wrong. Please try again." },
            ]);
        } finally {
            setStatus(null);
        }
    };

    return (
        <div className="page">
            <section className="chat" aria-label="Support chat">
                <header className="chat-header">
                    <div className="avatar" aria-hidden="true">
                        🛍️
                    </div>
                    <div>
                        <h1>Store Support</h1>
                        <p>Usually replies in a few seconds</p>
                    </div>
                </header>

                <div className="messages" ref={listRef} aria-live="polite">
                    {messages.map((m, i) => (
                        <div key={i} className={`bubble ${m.role}`}>
                            {renderText(m.text)}
                        </div>
                    ))}
                    {status && <div className="status">{status}</div>}
                </div>

                <form className="composer" onSubmit={send}>
                    <input
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Type your message… e.g. Where is ORD-1001?"
                        maxLength={1000}
                        aria-label="Message"
                    />
                    <button type="submit" disabled={!input.trim() || !!status}>
                        Send
                    </button>
                </form>
            </section>
        </div>
    );
}
