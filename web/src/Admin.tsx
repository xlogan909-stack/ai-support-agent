import { useCallback, useEffect, useState } from "react";
import "./Admin.css";

type Refund = { id: number; order_id: string; reason: string; status: string; created_at: string };
type Ticket = {
    id: number;
    text: string;
    category: string;
    priority: string;
    sentiment: string;
    summary: string;
    created_at: string;
};
type Stats = {
    cost24h: number;
    aiCalls24h: number;
    ticketsByCategory: { category: string; count: number }[];
    pendingRefunds: number;
};

const TOKEN_KEY = "admin-token";

// sessionStorage can throw (private mode, blocked storage); then the token is just not remembered
const loadToken = () => {
    try {
        return sessionStorage.getItem(TOKEN_KEY) ?? "";
    } catch {
        return "";
    }
};
const saveToken = (token: string) => {
    try {
        sessionStorage.setItem(TOKEN_KEY, token);
    } catch {
        // ignore
    }
};

const timeAgo = (iso: string) => {
    const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    if (mins < 1440) return `${Math.round(mins / 60)}h ago`;
    return `${Math.round(mins / 1440)}d ago`;
};

export function Admin() {
    const [token, setToken] = useState(loadToken);
    const [tokenInput, setTokenInput] = useState("");
    const [stats, setStats] = useState<Stats | null>(null);
    const [refunds, setRefunds] = useState<Refund[]>([]);
    const [tickets, setTickets] = useState<Ticket[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);

    const logout = useCallback(() => {
        saveToken("");
        setToken("");
    }, []);

    const api = useCallback(
        async (path: string, method = "GET") => {
            const res = await fetch(path, { method, headers: { "x-admin-token": token } });
            if (res.status === 401) {
                logout();
                throw new Error("Wrong admin token");
            }
            if (!res.ok) throw new Error(`Request failed (${res.status})`);
            return res.json();
        },
        [token, logout],
    );

    const refresh = useCallback(async () => {
        if (!token) return;
        try {
            const [s, r, t] = await Promise.all([
                api("/admin/stats"),
                api("/refunds"),
                api("/admin/tickets"),
            ]);
            setStats(s);
            setRefunds(r.refunds);
            setTickets(t.tickets);
            setError(null);
        } catch (e) {
            setError((e as Error).message);
        }
    }, [api, token]);

    useEffect(() => {
        refresh();
    }, [refresh]);

    const login = (e: React.FormEvent) => {
        e.preventDefault();
        saveToken(tokenInput.trim());
        setToken(tokenInput.trim());
        setTokenInput("");
    };

    const decide = async (id: number, action: "approve" | "reject") => {
        setBusy(`${action}-${id}`);
        try {
            await api(`/refunds/${id}/${action}`, "POST");
            setNotice(`Refund #${id} ${action === "approve" ? "approved" : "rejected"}`);
            await refresh();
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(null);
        }
    };

    const sendDigest = async () => {
        setBusy("digest");
        try {
            await api("/admin/digest", "POST");
            setNotice("Daily digest sent to Discord ✅");
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(null);
        }
    };

    if (!token) {
        return (
            <div className="admin admin-login">
                <form className="card login-card" onSubmit={login}>
                    <h2>Admin login</h2>
                    <p className="muted">Paste ADMIN_TOKEN from your .env</p>
                    <input
                        type="password"
                        value={tokenInput}
                        onChange={(e) => setTokenInput(e.target.value)}
                        placeholder="Admin token"
                        aria-label="Admin token"
                    />
                    {error && <p className="error">{error}</p>}
                    <button className="btn primary" type="submit" disabled={!tokenInput.trim()}>
                        Log in
                    </button>
                </form>
            </div>
        );
    }

    const totalTickets = stats ? stats.ticketsByCategory.reduce((n, c) => n + c.count, 0) : null;

    return (
        <div className="admin">
            <div className="admin-top">
                <h2>Dashboard</h2>
                <div className="actions">
                    <button className="btn" onClick={refresh}>
                        Refresh
                    </button>
                    <button
                        className="btn primary"
                        onClick={sendDigest}
                        disabled={busy === "digest"}
                    >
                        {busy === "digest" ? "Sending…" : "Send digest now"}
                    </button>
                    <button className="btn ghost" onClick={logout}>
                        Log out
                    </button>
                </div>
            </div>

            {error && <p className="banner error">{error}</p>}
            {notice && (
                <p className="banner ok" onClick={() => setNotice(null)}>
                    {notice}
                </p>
            )}

            <section className="stats">
                <div className="card stat">
                    <span className="muted">AI cost (24h)</span>
                    <strong>{stats ? `$${stats.cost24h.toFixed(4)}` : "—"}</strong>
                </div>
                <div className="card stat">
                    <span className="muted">AI calls (24h)</span>
                    <strong>{stats?.aiCalls24h ?? "—"}</strong>
                </div>
                <div className="card stat">
                    <span className="muted">Pending refunds</span>
                    <strong>{stats?.pendingRefunds ?? "—"}</strong>
                </div>
                <div className="card stat">
                    <span className="muted">Tickets (24h)</span>
                    <strong>{totalTickets ?? "—"}</strong>
                    {stats && stats.ticketsByCategory.length > 0 && (
                        <span className="muted small">
                            {stats.ticketsByCategory
                                .map((c) => `${c.category} ${c.count}`)
                                .join(" · ")}
                        </span>
                    )}
                </div>
            </section>

            <section className="card">
                <h3>Pending refunds</h3>
                {refunds.length === 0 ? (
                    <p className="muted">No pending refunds 🎉</p>
                ) : (
                    <ul className="list">
                        {refunds.map((r) => (
                            <li key={r.id} className="row">
                                <div>
                                    <strong>
                                        #{r.id} · {r.order_id}
                                    </strong>
                                    <p>{r.reason}</p>
                                    <span className="muted small">{timeAgo(r.created_at)}</span>
                                </div>
                                <div className="actions">
                                    <button
                                        className="btn primary"
                                        onClick={() => decide(r.id, "approve")}
                                        disabled={busy !== null}
                                    >
                                        Approve
                                    </button>
                                    <button
                                        className="btn danger"
                                        onClick={() => decide(r.id, "reject")}
                                        disabled={busy !== null}
                                    >
                                        Reject
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <section className="card">
                <h3>Latest tickets</h3>
                {tickets.length === 0 ? (
                    <p className="muted">No tickets yet</p>
                ) : (
                    <ul className="list">
                        {tickets.map((t) => (
                            <li key={t.id} className="row ticket">
                                <div>
                                    <div className="tags">
                                        <span className="tag">{t.category}</span>
                                        <span className={`tag priority-${t.priority}`}>
                                            {t.priority}
                                        </span>
                                        <span className="tag">{t.sentiment}</span>
                                        <span className="muted small">{timeAgo(t.created_at)}</span>
                                    </div>
                                    <p>{t.summary}</p>
                                    <p className="muted small quote">“{t.text}”</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
