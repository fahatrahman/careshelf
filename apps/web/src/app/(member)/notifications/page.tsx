"use client";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, post } from "@/lib/api";
import { ago } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmptyState, PageHeader } from "@/components/shared/bits";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["notifications", "list"], queryFn: () => api<any[]>("/notifications") });
  const refresh = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <PageHeader eyebrow="Notifications" title="What's new" action={<Button variant="outline" className="rounded-full" onClick={() => post("/notifications/read-all").then(refresh)}><CheckCheck className="size-4" /> Mark all read</Button>} />
      {isLoading ? <Skeleton className="h-64 rounded-2xl" /> : !data?.length ? <EmptyState icon={Bell} title="You're all caught up" /> : (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          {data.map((n, i) => (
            <motion.div key={n.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 10) * 0.02 }}>
              <Link href={n.link ?? "#"} onClick={() => !n.readAt && post(`/notifications/${n.id}/read`).then(refresh)} className={cn("flex items-start gap-3 border-b p-4 transition last:border-0 hover:bg-muted/50", !n.readAt && "bg-primary/5")}>
                <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", n.readAt ? "bg-muted-foreground/20" : "bg-primary shadow-[0_0_0_4px] shadow-primary/15")} />
                <div className="flex-1"><div className={cn("text-sm", !n.readAt && "font-semibold")}>{n.title}</div><div className="text-sm text-muted-foreground">{n.body}</div></div>
                <span className="text-xs whitespace-nowrap text-muted-foreground">{ago(n.createdAt)}</span>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
