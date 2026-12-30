import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
    plugins: [react()],
    server: {
        // 5173 is often taken by other Vite apps on this machine
        port: 5180,
        // In dev, send /chat to the Express server so the browser sees one origin (no CORS)
        proxy: {
            "/chat": "http://localhost:3000",
            "/refunds": "http://localhost:3000",
            "/admin": "http://localhost:3000",
        },
    },
});
