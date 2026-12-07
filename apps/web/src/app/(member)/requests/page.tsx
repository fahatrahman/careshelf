"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronsRight, Hourglass, Inbox, MessageCircle, Send } from "lucide-react";
import { Suspense } from "react";
import { toast } from "sonner";
import { REQUEST_STATUS_LABELS } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, errorMessage, post } from "@/lib/api";
import { ago, taka, timeLeft } from "@/lib/format";
import { ConfirmAction } from "@/components/shared/actions";
import { EmptyState, PageHeader, Pill, TypeBadge, UserAvatar } from "@/components/shared/bits";

const tone = (s: string) => (s === "OFFERED" ? "green" : s === "APPROVED" ? "blue" : s === "QUEUED" ? "gray" : s === "COMPLETED" ? "violet" : "red") as any;

function Received() {
  const qc = useQueryClient();
  const router = useRouter();
  const { data, isLoading } = useQuery({ queryKey: ["requests", "received"], queryFn: () => api<any[]>("/requests/received") });
  const refresh = () => qc.invalidateQueries({ queryKey: ["requests"] });
  const chat = async (listingId: string, otherUserId: string) => {
    try { const c = await post<{ id: string }>("/chats", { listingId, otherUserId }); router.push(`/chats/${c.id}`); } catch (e) { toast.error(errorMessage(e)); }
  };
  if (isLoading) return <Skeleton className="h-48 rounded-2xl" />;
  if (!data?.length) return <EmptyState icon={Inbox} title="No one is waiting on your items" description="When members request your items, the queue shows up here." />;
  return (
    <div className="space-y-5">
      {data.map((l) => (
        <motion.div key={l.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <Link href={`/items/${l.id}`} className="flex items-center gap-3 border-b bg-muted/30 p-4 hover:bg-muted/60">
            <img src={l.imageUrl} alt="" className="size-12 rounded-lg object-cover" />
            <div className="flex-1"><div className="font-semibold">{l.title}</div><div className="flex items-center gap-2 text-xs"><TypeBadge type={l.type} />{l.type === "PAID" && <span className="font-semibold">{taka(l.price)}</span>}</div></div>
            <Pill tone="blue">{l.requests.length} active</Pill>
          </Link>
          <ol className="divide-y">
            <AnimatePresence initial={false}>
              {l.requests.map((r: any, i: number) => (
                <motion.li key={r.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: 30 }} className="flex flex-wrap items-center gap-3 p-4">
                  <span className="grid size-7 place-items-center rounded-full bg-muted text-xs font-bold">{i + 1}</span>
                  <UserAvatar name={r.requester.name} src={r.requester.avatarUrl} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/members/${r.requester.id}`} className="font-medium hover:text-primary">{r.requester.name}</Link>
                      <Pill tone={tone(r.status)} pulse={r.status === "OFFERED"}>{r.status === "OFFERED" ? (l.type === "PAID" ? "Their turn to pay" : "Waiting for your confirmation") : REQUEST_STATUS_LABELS[r.status as keyof typeof REQUEST_STATUS_LABELS]}</Pill>
                      {r.borrowDays && <span className="text-xs text-muted-foreground">wants {r.borrowDays} days</span>}
                    </div>
                    {r.message && <p className="mt-0.5 truncate text-sm text-muted-foreground">“{r.message}”</p>}
                    <div className="text-xs text-muted-foreground">Requested {ago(r.createdAt)} {r.status === "OFFERED" && <span className="font-semibold text-primary">· <Hourglass className="inline size-3" /> {timeLeft(r.offerExpiresAt)}</span>}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="ghost" onClick={() => chat(l.id, r.requester.id)}><MessageCircle className="size-4" /> Chat</Button>
                    {r.status === "OFFERED" && l.type !== "PAID" && (
                      <ConfirmAction trigger={<Button size="sm"><Check className="size-4" /> Confirm</Button>} title={`Confirm ${r.requester.name}?`} description="You'll both see each other's contact details to arrange the handover." confirmLabel="Confirm" onConfirm={() => post(`/requests/${r.id}/confirm`).then(refresh)} success="Confirmed! Arrange the handover." />
                    )}
                    {r.status === "OFFERED" && (
                      <ConfirmAction trigger={<Button size="sm" variant="outline"><ChevronsRight className="size-4" /> Pass to next</Button>} title="Pass to the next person?" description={`${r.requester.name} loses their turn and the next person in the queue gets 24 hours.`} onConfirm={() => post(`/requests/${r.id}/pass`).then(refresh)} success="Offered to the next person" />
                    )}
                    {r.status === "APPROVED" && r.exchange && <Button asChild size="sm"><Link href={`/exchanges/${r.exchange.id}`}>Open exchange</Link></Button>}
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </motion.div>
      ))}
    </div>
  );
}

function Sent() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["requests", "mine"], queryFn: () => api<any[]>("/requests/mine") });
  if (isLoading) return <Skeleton className="h-48 rounded-2xl" />;
  if (!data?.length) return <EmptyState icon={Send} title="You haven't requested anything yet" action={<Button asChild className="rounded-full"><Link href="/free">Browse items</Link></Button>} />;
  return (
    <div className="space-y-2">
      {data.map((r) => (
        <motion.div key={r.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3 shadow-sm">
          <img src={r.listing.imageUrl} alt="" className="size-14 rounded-xl object-cover" />
          <div className="min-w-0 flex-1">
            <Link href={`/items/${r.listing.id}`} className="font-medium hover:text-primary">{r.listing.title}</Link>
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><TypeBadge type={r.listing.type} /> from {r.listing.owner.name} · {ago(r.createdAt)}</div>
          </div>
          <Pill tone={tone(r.status)} pulse={r.status === "OFFERED"}>{r.status === "QUEUED" ? `#${r.position} in queue` : r.status === "OFFERED" ? `Your turn · ${timeLeft(r.offerExpiresAt)}` : REQUEST_STATUS_LABELS[r.status as keyof typeof REQUEST_STATUS_LABELS]}</Pill>
          {r.status === "OFFERED" && r.listing.type === "PAID" && <Button asChild size="sm" className="bg-[#E2136E] hover:bg-[#c50f5f]"><Link href={`/items/${r.listing.id}`}>Pay now</Link></Button>}
          {r.exchange && <Button asChild size="sm" variant="outline"><Link href={`/exchanges/${r.exchange.id}`}>Exchange</Link></Button>}
          {["QUEUED", "OFFERED"].includes(r.status) && (
            <ConfirmAction trigger={<Button size="sm" variant="ghost">Cancel</Button>} title="Cancel this request?" description="You will lose your place in the queue." onConfirm={() => post(`/requests/${r.id}/cancel`).then(() => qc.invalidateQueries({ queryKey: ["requests"] }))} success="Request cancelled" />
          )}
        </motion.div>
      ))}
    </div>
  );
}

function RequestsInner() {
  const tab = useSearchParams().get("tab") === "received" ? "received" : "sent";
  const router = useRouter();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <PageHeader eyebrow="Requests" title="Queues & requests" description="The item is offered to one person at a time, in order. Each turn lasts 24 hours." />
      <Tabs value={tab} onValueChange={(v) => router.replace(`/requests?tab=${v}`)}>
        <TabsList className="mb-5">
          <TabsTrigger value="sent">I requested</TabsTrigger>
          <TabsTrigger value="received">On my items</TabsTrigger>
        </TabsList>
        <TabsContent value="sent"><Sent /></TabsContent>
        <TabsContent value="received"><Received /></TabsContent>
      </Tabs>
    </div>
  );
}

export default function RequestsPage() {
  return <Suspense><RequestsInner /></Suspense>;
}
