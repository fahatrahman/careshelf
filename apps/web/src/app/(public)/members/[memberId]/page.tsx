"use client";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, CheckCircle2, History, MapPin } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { api, qs } from "@/lib/api";
import { ago, areaLabel, day, taka } from "@/lib/format";
import { useMe } from "@/providers/auth";
import { ReportDialog } from "@/components/shared/actions";
import { MessageButton } from "@/features/chat/message-button";
import { EmptyState, Section, Stars, TypeBadge, UserAvatar } from "@/components/shared/bits";

export default function MemberPage() {
  const { memberId } = useParams<{ memberId: string }>();
  const { me } = useMe();
  const { data: u, isLoading, error } = useQuery({ queryKey: ["member", memberId], queryFn: () => api(`/users/${memberId}`) });
  if (isLoading) return <div className="mx-auto max-w-4xl space-y-4 px-4 py-8"><Skeleton className="h-40 rounded-3xl" /><Skeleton className="h-64" /></div>;
  if (error || !u) return <div className="py-24 text-center text-xl font-semibold">Member not found</div>;
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-3xl border bg-card p-6 shadow-sm md:p-8">
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-r from-primary/25 via-free/15 to-borrow/20" />
        <div className="relative flex flex-wrap items-end gap-5 pt-8">
          <UserAvatar name={u.name} src={u.avatarUrl} className="size-24 text-2xl ring-4" />
          <div className="flex-1">
            <h1 className="text-2xl font-bold">{u.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1"><MapPin className="size-4" />{areaLabel(u.area)}</span>
              <span className="inline-flex items-center gap-1"><CalendarDays className="size-4" />Member since {day(u.createdAt)}</span>
              <span className="inline-flex items-center gap-1"><CheckCircle2 className="size-4 text-free" />{u.completedExchanges} completed exchanges</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-extrabold">{u.rating.average ?? "—"}</div>
            <Stars value={u.rating.average} />
            <div className="text-xs text-muted-foreground">{u.rating.count} reviews</div>
          </div>
        </div>
        {u.bio && <p className="relative mt-5 text-muted-foreground">{u.bio}</p>}
        {me?.id !== u.id && (
          <div className="relative mt-5 flex flex-wrap items-center gap-2">
            <MessageButton otherUserId={u.id} label={`Message ${u.name.split(" ")[0]}`} className="rounded-full" />
            {me && <ReportDialog targetType="USER" targetId={u.id} label="Report member" />}
          </div>
        )}
      </motion.div>
      <MemberListings memberId={u.id} />
      <ExchangeHistory history={u.history ?? []} />
      <Section title="Reviews">
        {!u.reviews.length ? <EmptyState title="No reviews yet" description="Reviews appear after completed exchanges." /> : (
          <div className="space-y-4">
            {u.reviews.map((r: any) => (
              <div key={r.id} className="flex gap-3 border-b pb-4 last:border-0 last:pb-0">
                <UserAvatar name={r.author.name} src={r.author.avatarUrl} className="size-9" />
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold">{r.author.name}</span><Stars value={r.rating} /><span className="text-xs text-muted-foreground">{ago(r.createdAt)}</span></div>
                  <div className="text-xs text-muted-foreground"><TypeBadge type={r.exchange.type} className="mr-1 scale-90" />{r.exchange.listing.title}</div>
                  {r.comment && <p className="mt-1 text-sm">{r.comment}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

function MemberListings({ memberId }: { memberId: string }) {
  // Public feed filtered client-side by owner (small demo data set).
  const { data } = useQuery({ queryKey: ["listings", "member", memberId], queryFn: () => api(`/listings${qs({ pageSize: 48 })}`) });
  const mine = (data?.items ?? []).filter((l: any) => l.owner?.id === memberId);
  if (!mine.length) return null;
  return (
    <Section title="Shared by this member">
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
        {mine.map((l: any) => (
          <a key={l.id} href={`/items/${l.id}`} className="flex items-center gap-3 rounded-xl border p-2 transition hover:border-primary/40">
            <img src={l.imageUrl} alt="" className="size-14 rounded-lg object-cover" />
            <div className="min-w-0"><div className="truncate text-sm font-medium">{l.title}</div><TypeBadge type={l.type} /></div>
          </a>
        ))}
      </div>
    </Section>
  );
}

// What the member did in each completed exchange, from their side.
const ROLE_VERB: Record<string, Record<string, { verb: string; prep: string }>> = {
  PAID: { GIVER: { verb: "Sold", prep: "to" }, RECEIVER: { verb: "Bought", prep: "from" } },
  FREE: { GIVER: { verb: "Gave away", prep: "to" }, RECEIVER: { verb: "Received", prep: "from" } },
  BORROW: { GIVER: { verb: "Lent", prep: "to" }, RECEIVER: { verb: "Borrowed", prep: "from" } },
};
const verbOf = (h: any) => ROLE_VERB[h.type]?.[h.role] ?? { verb: "Exchanged", prep: "with" };

function ExchangeHistory({ history }: { history: any[] }) {
  const [filter, setFilter] = useState("ALL");
  const counts = history.reduce<Record<string, number>>((acc, h) => ({ ...acc, [verbOf(h).verb]: (acc[verbOf(h).verb] ?? 0) + 1 }), {});
  const shown = filter === "ALL" ? history : history.filter((h) => verbOf(h).verb === filter);
  return (
    <Section title={<span className="inline-flex items-center gap-2"><History className="size-4 text-primary" />Exchange history</span>}>
      {!history.length ? (
        <EmptyState icon={History} title="No completed exchanges yet" description="Items this member sells, gives away, lends or borrows appear here once both sides confirm the handover." />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            {["ALL", ...Object.keys(counts)].map((k) => (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={`relative rounded-full border px-3 py-1 text-xs font-medium transition ${filter === k ? "border-transparent text-primary-foreground" : "hover:border-primary/40"}`}
              >
                {filter === k && <motion.span layoutId="history-filter" className="absolute inset-0 rounded-full bg-primary" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
                <span className="relative">{k === "ALL" ? `All (${history.length})` : `${k} (${counts[k]})`}</span>
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <AnimatePresence initial={false} mode="popLayout">
              {shown.map((h, i) => {
                const v = verbOf(h);
                return (
                  <motion.div
                    key={h.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0, transition: { delay: i * 0.03 } }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    className="flex items-center gap-3 rounded-xl border p-3 transition hover:border-primary/40 hover:bg-primary/5"
                  >
                    {h.listing.imageUrl ? <img src={h.listing.imageUrl} alt="" className="size-14 shrink-0 rounded-lg object-cover" /> : <div className="size-14 shrink-0 rounded-lg bg-muted" />}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <TypeBadge type={h.type} />
                        <span className="text-xs text-muted-foreground">{h.completedAt ? day(h.completedAt) : ""}</span>
                      </div>
                      <Link href={`/items/${h.listing.id}`} className="mt-1 block truncate font-medium hover:text-primary">{h.listing.title}</Link>
                      <div className="text-sm text-muted-foreground">
                        {v.verb} {v.prep}{" "}
                        <Link href={`/members/${h.otherMember.id}`} className="font-medium text-foreground hover:text-primary">{h.otherMember.name}</Link>
                        {h.price != null && <> for <span className="font-medium text-foreground">{taka(h.price)}</span></>}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      {h.review ? (
                        <>
                          <Stars value={h.review.rating} />
                          <div className="text-xs text-muted-foreground">rated by {h.otherMember.name.split(" ")[0]}</div>
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">Not rated yet</span>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </>
      )}
    </Section>
  );
}
