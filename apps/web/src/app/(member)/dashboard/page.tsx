"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ArrowRight, Bell, Hourglass, Inbox, MailWarning, MessageCircle, Package, Plus, Repeat, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spotlight } from "@/components/ui/spotlight";
import { api } from "@/lib/api";
import { ago, timeLeft } from "@/lib/format";
import { useMe } from "@/providers/auth";
import { EXCHANGE_STATUS_LABELS, REQUEST_STATUS_LABELS } from "@careshelf/contracts";
import { Pill, Section, TypeBadge } from "@/components/shared/bits";

function Stat({ icon: Icon, label, value, href, tone }: { icon: any; label: string; value: number | undefined; href: string; tone: string }) {
  return (
    <Link href={href} className="group relative overflow-hidden rounded-2xl border bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
      <Spotlight className="from-primary/30 via-primary/10 to-transparent" size={180} />
      <div className={`grid size-10 place-items-center rounded-xl ${tone}`}><Icon className="size-5" /></div>
      <div className="mt-4 text-3xl font-extrabold tabular-nums">{value ?? <Skeleton className="h-8 w-10" />}</div>
      <div className="text-sm text-muted-foreground">{label}</div>
    </Link>
  );
}

export default function DashboardPage() {
  const { me } = useMe();
  const listings = useQuery({ queryKey: ["listings", "mine"], queryFn: () => api<any[]>("/listings/mine") });
  const sent = useQuery({ queryKey: ["requests", "mine"], queryFn: () => api<any[]>("/requests/mine") });
  const received = useQuery({ queryKey: ["requests", "received"], queryFn: () => api<any[]>("/requests/received") });
  const exchanges = useQuery({ queryKey: ["exchanges", "mine"], queryFn: () => api<any[]>("/exchanges/mine") });
  const notes = useQuery({ queryKey: ["notifications", "list"], queryFn: () => api<any[]>("/notifications") });

  const activeSent = sent.data?.filter((r) => ["QUEUED", "OFFERED", "APPROVED"].includes(r.status)) ?? [];
  const myTurn = activeSent.filter((r) => r.status === "OFFERED");
  const liveExchanges = exchanges.data?.filter((e) => ["AWAITING_HANDOVER", "ON_LOAN", "DISPUTED"].includes(e.status)) ?? [];
  const waitingOnMe = received.data?.flatMap((l) => l.requests.filter((r: any) => r.status === "OFFERED" && l.type !== "PAID").map((r: any) => ({ ...r, listing: l }))) ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-[oklch(0.45_0.1_200)] p-8 text-primary-foreground">
        <div className="absolute -right-10 -bottom-20 size-72 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-sm text-primary-foreground/70">Welcome back</div>
            <h1 className="text-3xl font-bold">{me?.name.split(" ")[0]} 👋</h1>
            <p className="mt-1 text-primary-foreground/80">Here&apos;s what&apos;s happening on your shelf.</p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="secondary" className="rounded-full"><Link href="/listings/new"><Plus className="size-4" /> Share an item</Link></Button>
            <Button asChild variant="outline" className="rounded-full border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"><Link href="/wanted/new"><Search className="size-4" /> Ask for something</Link></Button>
          </div>
        </div>
      </motion.div>

      {me && !me.emailVerified && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <MailWarning className="size-5 text-amber-600" />
          <div className="flex-1 text-sm"><b>Verify your email</b> to share and request items.</div>
          <Button asChild size="sm" className="rounded-full"><Link href="/verify-email">Verify now</Link></Button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Package} label="My listings" value={listings.data?.length} href="/listings" tone="bg-free/15 text-free" />
        <Stat icon={Inbox} label="Active requests" value={sent.data ? activeSent.length : undefined} href="/requests" tone="bg-borrow/15 text-borrow" />
        <Stat icon={Repeat} label="Live exchanges" value={exchanges.data ? liveExchanges.length : undefined} href="/exchanges" tone="bg-paid/15 text-paid" />
        <Stat icon={Bell} label="Unread notifications" value={notes.data ? notes.data.filter((n) => !n.readAt).length : undefined} href="/notifications" tone="bg-wanted/15 text-wanted" />
      </div>

      {(myTurn.length > 0 || waitingOnMe.length > 0) && (
        <Section title={<span className="flex items-center gap-2"><Hourglass className="size-4 text-primary" /> Needs your attention</span>} className="border-primary/30 bg-primary/5">
          <div className="space-y-2">
            {myTurn.map((r) => (
              <Link key={r.id} href={`/items/${r.listing.id}`} className="flex items-center gap-3 rounded-xl border bg-card p-3 hover:border-primary/40">
                <img src={r.listing.imageUrl} alt="" className="size-12 rounded-lg object-cover" />
                <div className="flex-1"><div className="font-medium">It&apos;s your turn: {r.listing.title}</div><div className="text-xs text-muted-foreground">{r.listing.type === "PAID" ? "Pay to secure it" : "The giver will confirm you"} · {timeLeft(r.offerExpiresAt)}</div></div>
                <ArrowRight className="size-4 text-primary" />
              </Link>
            ))}
            {waitingOnMe.map((r: any) => (
              <Link key={r.id} href="/requests?tab=received" className="flex items-center gap-3 rounded-xl border bg-card p-3 hover:border-primary/40">
                <img src={r.listing.imageUrl} alt="" className="size-12 rounded-lg object-cover" />
                <div className="flex-1"><div className="font-medium">Confirm {r.requester.name} for {r.listing.title}</div><div className="text-xs text-muted-foreground">{timeLeft(r.offerExpiresAt)} to confirm or pass</div></div>
                <ArrowRight className="size-4 text-primary" />
              </Link>
            ))}
          </div>
        </Section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Live exchanges" action={<Button asChild variant="ghost" size="sm"><Link href="/exchanges">All</Link></Button>}>
          {!liveExchanges.length ? <p className="text-sm text-muted-foreground">No exchanges in progress.</p> : (
            <div className="space-y-2">
              {liveExchanges.slice(0, 5).map((e) => (
                <Link key={e.id} href={`/exchanges/${e.id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-muted">
                  <img src={e.listing.imageUrl} alt="" className="size-11 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{e.listing.title}</div><div className="text-xs text-muted-foreground">{e.role === "GIVER" ? `to ${e.receiver.name}` : `from ${e.giver.name}`}</div></div>
                  <Pill tone={e.overdue ? "red" : e.status === "ON_LOAN" ? "blue" : "amber"}>{e.overdue ? "Overdue" : EXCHANGE_STATUS_LABELS[e.status as keyof typeof EXCHANGE_STATUS_LABELS]}</Pill>
                </Link>
              ))}
            </div>
          )}
        </Section>
        <Section title="My requests" action={<Button asChild variant="ghost" size="sm"><Link href="/requests">All</Link></Button>}>
          {!activeSent.length ? <p className="text-sm text-muted-foreground">You aren&apos;t waiting for anything. <Link href="/free" className="text-primary underline">Browse items</Link></p> : (
            <div className="space-y-2">
              {activeSent.slice(0, 5).map((r) => (
                <Link key={r.id} href={`/items/${r.listing.id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-muted">
                  <img src={r.listing.imageUrl} alt="" className="size-11 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{r.listing.title}</div><TypeBadge type={r.listing.type} /></div>
                  <Pill tone={r.status === "OFFERED" ? "green" : r.status === "APPROVED" ? "blue" : "gray"} pulse={r.status === "OFFERED"}>{r.status === "QUEUED" ? `#${r.position} in queue` : REQUEST_STATUS_LABELS[r.status as keyof typeof REQUEST_STATUS_LABELS]}</Pill>
                </Link>
              ))}
            </div>
          )}
        </Section>
      </div>

      <Section title="Recent activity" action={<Button asChild variant="ghost" size="sm"><Link href="/notifications">All</Link></Button>}>
        {!notes.data?.length ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : (
          <div className="divide-y">
            {notes.data.slice(0, 6).map((n) => (
              <Link key={n.id} href={n.link ?? "#"} className="flex items-start gap-3 py-2.5 hover:opacity-80">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.readAt ? "bg-muted-foreground/30" : "bg-primary"}`} />
                <div className="flex-1"><div className="text-sm font-medium">{n.title}</div><div className="text-xs text-muted-foreground">{n.body}</div></div>
                <span className="text-xs whitespace-nowrap text-muted-foreground">{ago(n.createdAt)}</span>
              </Link>
            ))}
          </div>
        )}
      </Section>
      <div className="text-center"><Button asChild variant="ghost"><Link href="/chats"><MessageCircle className="size-4" /> Open my chats</Link></Button></div>
    </div>
  );
}
