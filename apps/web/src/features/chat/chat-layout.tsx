"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { ago } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TypeBadge, UserAvatar } from "@/components/shared/bits";

export function ChatLayout({ activeId, children }: { activeId?: string; children: ReactNode }) {
  const { data, isLoading } = useQuery({ queryKey: ["chats", "list"], queryFn: () => api<any[]>("/chats"), refetchInterval: 30_000 });
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="grid h-[calc(100vh-8rem)] overflow-hidden rounded-3xl border bg-card shadow-sm md:grid-cols-[320px_1fr]">
        <aside className={cn("flex flex-col border-r", activeId && "hidden md:flex")}>
          <div className="border-b p-4"><h1 className="text-lg font-bold">Messages</h1><p className="text-xs text-muted-foreground">Private chats with other members</p></div>
          <div className="flex-1 overflow-y-auto">
            {isLoading ? <div className="space-y-2 p-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div> : !data?.length ? <p className="p-6 text-sm text-muted-foreground">No chats yet.</p> : data.map((c, i) => (
              <motion.div key={c.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.02 }}>
                <Link href={`/chats/${c.id}`} className={cn("flex gap-3 border-b px-4 py-3 transition hover:bg-muted/60", activeId === c.id && "bg-primary/8")}>
                  <UserAvatar name={c.other.name} src={c.other.avatarUrl} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2"><span className="truncate font-medium">{c.other.name}</span><span className="text-[11px] whitespace-nowrap text-muted-foreground">{ago(c.lastMessageAt)}</span></div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">{c.context && <TypeBadge type={c.context.kind === "WANTED" ? "WANTED" : c.context.type} className="scale-90" />}<span className="truncate">{c.context?.title ?? "Direct message"}</span></div>
                    <div className="flex items-center justify-between gap-2"><span className={cn("truncate text-sm", c.unread ? "font-semibold" : "text-muted-foreground")}>{c.lastMessage ? (c.lastMessage.offeredListingId ? "📦 Offered an item" : c.lastMessage.body) : "Say hello 👋"}</span>{c.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{c.unread}</span>}</div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </aside>
        <section className={cn("min-h-0", !activeId && "hidden md:block")}>{children}</section>
      </div>
    </div>
  );
}
