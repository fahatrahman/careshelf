"use client";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { CalendarDays, CheckCircle2, MapPin } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { api, qs } from "@/lib/api";
import { ago, areaLabel, day } from "@/lib/format";
import { useMe } from "@/providers/auth";
import { ReportDialog } from "@/components/shared/actions";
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
        {me && me.id !== u.id && <div className="relative mt-3"><ReportDialog targetType="USER" targetId={u.id} label="Report member" /></div>}
      </motion.div>
      <MemberListings memberId={u.id} />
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
