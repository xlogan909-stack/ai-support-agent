import { useEffect, useState } from "react";
import { Admin } from "./Admin";
import { Chat } from "./Chat";

type Tab = "chat" | "admin";

// The tab lives in the URL hash (#chat / #admin), so a refresh keeps you on the same page
const tabFromHash = (): Tab => (window.location.hash === "#admin" ? "admin" : "chat");

export default function App() {
    const [tab, setTab] = useState<Tab>(tabFromHash);

    useEffect(() => {
        const onHash = () => setTab(tabFromHash());
        window.addEventListener("hashchange", onHash);
        return () => window.removeEventListener("hashchange", onHash);
    }, []);

    return (
        <>
            <nav className="tabs">
                <a href="#chat" className={tab === "chat" ? "active" : ""}>
                    💬 Chat
                </a>
                <a href="#admin" className={tab === "admin" ? "active" : ""}>
                    🛠️ Admin
                </a>
            </nav>
            {tab === "chat" ? <Chat /> : <Admin />}
        </>
    );
}
