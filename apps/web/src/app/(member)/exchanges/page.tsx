"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Repeat } from "lucide-react";
import { EXCHANGE_STATUS_LABELS } from "@careshelf/contracts";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { ago, day } from "@/lib/format";
import { EmptyState, PageHeader, Pill, TypeBadge, UserAvatar } from "@/components/shared/bits";

export default function ExchangesPage() {
  const { data, isLoading } = useQuery({ queryKey: ["exchanges", "mine"], queryFn: () => api<any[]>("/exchanges/mine") });
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <PageHeader eyebrow="Exchanges" title="Handovers & loans" description="Approved deals. Both people confirm each handover and return." />
      {isLoading ? <Skeleton className="h-48 rounded-2xl" /> : !data?.length ? <EmptyState icon={Repeat} title="No exchanges yet" description="Once a request is approved it appears here." /> : (
        <div className="space-y-2">
          {data.map((e, i) => {
            const other = e.role === "GIVER" ? e.receiver : e.giver;
            return (
              <motion.div key={e.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                <Link href={`/exchanges/${e.id}`} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3 shadow-sm transition hover:border-primary/40 hover:shadow-md">
                  <img src={e.listing.imageUrl} alt="" className="size-14 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{e.listing.title}</div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground"><TypeBadge type={e.type} /> {e.role === "GIVER" ? "You're giving" : "You're receiving"} · {ago(e.updatedAt)}</div>
                  </div>
                  <div className="flex items-center gap-2 text-sm"><UserAvatar name={other.name} src={other.avatarUrl} className="size-7" />{other.name}</div>
                  {e.loan && e.status === "ON_LOAN" && <span className="text-xs text-muted-foreground">due {day(e.loan.dueAt)}</span>}
                  <Pill tone={e.overdue ? "red" : e.status === "COMPLETED" ? "green" : e.status === "CANCELLED" ? "gray" : e.status === "DISPUTED" ? "violet" : "amber"}>{e.overdue ? "Overdue" : EXCHANGE_STATUS_LABELS[e.status as keyof typeof EXCHANGE_STATUS_LABELS]}</Pill>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
