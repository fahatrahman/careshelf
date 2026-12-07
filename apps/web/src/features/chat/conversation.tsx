"use client";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Loader2, Package, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage, post } from "@/lib/api";
import { dayTime, taka } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMe } from "@/providers/auth";
import { ReportDialog } from "@/components/shared/actions";
import { TypeBadge, UserAvatar } from "@/components/shared/bits";

export function Conversation({ id }: { id: string }) {
  const { me } = useMe();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["chat", id], queryFn: () => api(`/chats/${id}`), refetchInterval: 20_000 });
  const myListings = useQuery({ queryKey: ["listings", "mine"], queryFn: () => api<any[]>("/listings/mine") });
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [data?.messages?.length]);
  useEffect(() => { qc.invalidateQueries({ queryKey: ["chats"] }); qc.invalidateQueries({ queryKey: ["notifications"] }); }, [data?.messages?.length, qc]);

  async function send(body: string, offeredListingId?: string) {
    setBusy(true);
    try { await post(`/chats/${id}/messages`, { body, offeredListingId }); setText(""); qc.invalidateQueries({ queryKey: ["chat", id] }); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  }

  if (isLoading) return <div className="space-y-3 p-6"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-16 w-2/3" /><Skeleton className="ml-auto h-16 w-1/2" /></div>;
  if (error || !data) return <div className="p-10 text-center text-muted-foreground">{errorMessage(error)}</div>;
  const c = data.conversation;
  const ctx = c.listing ? { href: `/items/${c.listing.id}`, title: c.listing.title, type: c.listing.type } : c.wantedPost ? { href: `/wanted/${c.wantedPost.id}`, title: c.wantedPost.title, type: "WANTED" } : null;
  const offerable = (myListings.data ?? []).filter((l) => l.status === "PUBLISHED" && !l.hidden);

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b p-3">
        <Button asChild variant="ghost" size="icon" className="md:hidden"><Link href="/chats"><ArrowLeft /></Link></Button>
        <UserAvatar name={c.other.name} src={c.other.avatarUrl} />
        <div className="min-w-0 flex-1">
          <Link href={`/members/${c.other.id}`} className="font-semibold hover:text-primary">{c.other.name}</Link>
          {ctx && <Link href={ctx.href} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><TypeBadge type={ctx.type} className="scale-90" /><span className="truncate">{ctx.title}</span>{c.listing?.price ? <span className="font-semibold">· {taka(c.listing.price)}</span> : null}</Link>}
        </div>
        <ReportDialog targetType="CONVERSATION" targetId={c.id} label="" />
      </header>

      <div className="flex-1 space-y-2 overflow-y-auto bg-[radial-gradient(ellipse_at_top,var(--muted),transparent_60%)] p-4">
        {!data.messages.length && <div className="py-10 text-center text-sm text-muted-foreground">Say hello and agree on the details 👋</div>}
        <AnimatePresence initial={false}>
          {data.messages.map((m: any) => {
            const mine = m.senderId === me?.id;
            return (
              <motion.div key={m.id} initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[78%] rounded-2xl px-4 py-2 shadow-sm", mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-card")}>
                  {m.offeredListing && (
                    <div className={cn("mb-1 overflow-hidden rounded-xl border", mine ? "border-white/20 bg-white/10" : "bg-muted/50")}>
                      <Link href={`/items/${m.offeredListing.id}`} className="flex items-center gap-2 p-2">
                        <img src={m.offeredListing.imageUrl} alt="" className="size-12 rounded-lg object-cover" />
                        <div className="min-w-0"><div className="truncate text-sm font-semibold">{m.offeredListing.title}</div><div className="text-xs opacity-80">{m.offeredListing.type === "PAID" ? taka(m.offeredListing.price) : m.offeredListing.type.toLowerCase()}</div></div>
                      </Link>
                      {!mine && m.offeredListing.status === "PUBLISHED" && (
                        <Button size="sm" className="m-2 mt-0 w-[calc(100%-1rem)]" onClick={async () => { try { await post(`/chats/messages/${m.id}/accept-offer`); toast.success("Request created — you're in the queue"); } catch (e) { toast.error(errorMessage(e)); } }}>
                          Accept offer
                        </Button>
                      )}
                    </div>
                  )}
                  {m.body && <p className="text-sm whitespace-pre-line">{m.body}</p>}
                  <div className={cn("mt-0.5 text-right text-[10px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>{dayTime(m.createdAt)}</div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        <div ref={bottom} />
      </div>

      <form className="flex items-end gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text.trim()); }}>
        <Popover>
          <PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" aria-label="Offer one of my items"><Package /></Button></PopoverTrigger>
          <PopoverContent align="start" className="w-72">
            <div className="mb-2 text-sm font-semibold">Offer one of your items</div>
            {!offerable.length ? <p className="text-sm text-muted-foreground">No available items. <Link href="/listings/new" className="text-primary underline">Share one</Link></p> : (
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {offerable.map((l) => (
                  <button key={l.id} type="button" onClick={() => send("", l.id)} className="flex w-full items-center gap-2 rounded-lg p-1.5 text-left hover:bg-muted">
                    <img src={l.imageUrl} alt="" className="size-9 rounded-md object-cover" /><span className="truncate text-sm">{l.title}</span>
                  </button>
                ))}
              </div>
            )}
          </PopoverContent>
        </Popover>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (text.trim()) send(text.trim()); } }}
          placeholder="Write a message…"
          rows={1}
          className="max-h-32 min-h-10 flex-1 resize-none rounded-2xl border bg-muted/40 px-4 py-2.5 text-sm outline-none focus:border-primary focus:bg-background"
        />
        <Button type="submit" size="icon" className="size-10 rounded-full" disabled={busy || !text.trim()} aria-label="Send">{busy ? <Loader2 className="animate-spin" /> : <Send />}</Button>
      </form>
    </div>
  );
}
