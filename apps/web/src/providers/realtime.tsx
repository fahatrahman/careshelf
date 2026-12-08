"use client";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useMe } from "./auth";

const RealtimeContext = createContext<Socket | null>(null);
export const useSocket = () => useContext(RealtimeContext);

/** Opens a live connection (chat + notifications) while signed in. */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { me } = useMe();
  const qc = useQueryClient();
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    if (!me) return;
    let s: Socket | null = null;
    let cancelled = false;
    (async () => {
      try {
        const { token } = await api<{ token: string }>("/realtime/token");
        if (cancelled) return;
        const url = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";
        s = io(url, { auth: { token }, transports: ["websocket", "polling"], reconnectionDelay: 2000 });
        s.on("connect_error", async () => {
          try {
            const fresh = await api<{ token: string }>("/realtime/token");
            if (s) s.auth = { token: fresh.token };
          } catch {}
        });
        s.on("notification", (n: { title: string; body: string; link?: string }) => {
          qc.invalidateQueries({ queryKey: ["notifications"] });
          qc.invalidateQueries({ queryKey: ["requests"] });
          qc.invalidateQueries({ queryKey: ["exchanges"] });
          qc.invalidateQueries({ queryKey: ["listing"] });
          qc.invalidateQueries({ queryKey: ["listings"] });
          qc.invalidateQueries({ queryKey: ["stats"] });
          qc.invalidateQueries({ queryKey: ["member"] });
          if (n.link?.startsWith("/chats/") && window.location.pathname === n.link) return;
          toast(n.title, { description: n.body });
        });
        s.on("message", () => {
          qc.invalidateQueries({ queryKey: ["chats"] });
          qc.invalidateQueries({ queryKey: ["chat"] });
        });
        setSocket(s);
      } catch {}
    })();
    return () => {
      cancelled = true;
      s?.disconnect();
      setSocket(null);
    };
  }, [me?.id, qc]);

  return <RealtimeContext.Provider value={socket}>{children}</RealtimeContext.Provider>;
}
