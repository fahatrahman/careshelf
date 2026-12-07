"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Flag, Package, Repeat, Users, Wallet, Megaphone, CheckCircle2, EyeOff } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { NumberTicker } from "@/components/ui/number-ticker";
import { api } from "@/lib/api";
import { ago, areaLabel, taka, typeLabel } from "@/lib/format";
import { PageHeader, TYPE_META } from "@/components/shared/bits";
import { cn } from "@/lib/utils";

export default function AdminDashboard() {
  const { data: s, isLoading } = useQuery({ queryKey: ["admin", "stats"], queryFn: () => api("/admin/stats"), refetchInterval: 30_000 });
  if (isLoading || !s) return <div className="space-y-4"><Skeleton className="h-10 w-60" /><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div></div>;

  const cards = [
    { label: "Members", value: s.members, sub: `+${s.newMembers} this week`, icon: Users, href: "/admin/users" },
    { label: "Open reports", value: s.openReports, sub: "need attention", icon: Flag, href: "/admin/reports", alert: s.openReports > 0 },
    { label: "Live listings", value: s.listings, sub: `${s.hiddenListings} hidden`, icon: Package, href: "/admin/listings" },
    { label: "Active exchanges", value: s.activeExchanges, sub: "awaiting handover / on loan", icon: Repeat },
    { label: "Completed exchanges", value: s.completed, sub: "all time", icon: CheckCircle2 },
    { label: "Open wanted posts", value: s.wanted, sub: "community requests", icon: Megaphone, href: "/admin/wanted-posts" },
    { label: "Test payments", value: s.payments, sub: `${taka(s.paidVolume)} sandbox volume`, icon: Wallet, href: "/admin/payments" },
    { label: "Suspended", value: s.suspended, sub: "members", icon: EyeOff, href: "/admin/users" },
  ];
  const maxSeries = Math.max(1, ...s.series.map((d: any) => d.completed));
  const typeTotal = s.byType.reduce((a: number, b: any) => a + b.count, 0) || 1;
  const maxArea = Math.max(1, ...s.byArea.map((a: any) => a.count));

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Platform overview" description="Live figures, refreshed every 30 seconds." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c, i) => {
          const inner = (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} whileHover={{ y: -3 }} className={cn("h-full rounded-2xl border bg-card p-4 shadow-sm", c.alert && "border-destructive/40 bg-destructive/5")}>
              <div className="flex items-center justify-between text-sm text-muted-foreground">{c.label}<c.icon className={cn("size-4", c.alert ? "text-destructive" : "text-primary")} /></div>
              <div className="mt-2 text-3xl font-extrabold tabular-nums">{c.value > 0 ? <NumberTicker value={c.value} /> : 0}</div>
              <div className="mt-1 text-xs text-muted-foreground">{c.sub}</div>
            </motion.div>
          );
          return c.href ? <Link key={c.label} href={c.href}>{inner}</Link> : <div key={c.label}>{inner}</div>;
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
          <h3 className="font-semibold">Exchanges completed — last 14 days</h3>
          <div className="mt-6 flex h-44 items-end gap-1.5">
            {s.series.map((d: any, i: number) => (
              <div key={d.date} className="group relative flex flex-1 flex-col items-center justify-end">
                <span className="pointer-events-none absolute -top-6 rounded bg-foreground px-1.5 py-0.5 text-[10px] text-background opacity-0 transition group-hover:opacity-100">{d.completed}</span>
                <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(4, (d.completed / maxSeries) * 100)}%` }} transition={{ delay: i * 0.03, type: "spring", stiffness: 120, damping: 18 }} className={cn("w-full rounded-t-md", d.completed ? "bg-gradient-to-t from-primary/70 to-primary" : "bg-muted")} />
                <span className="mt-1.5 text-[10px] text-muted-foreground">{d.date.slice(8)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          <h3 className="font-semibold">Listings by type</h3>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-muted">
            {s.byType.map((t: any) => <motion.div key={t.type} initial={{ width: 0 }} animate={{ width: `${(t.count / typeTotal) * 100}%` }} className={TYPE_META[t.type as keyof typeof TYPE_META]?.bg} />)}
          </div>
          <ul className="mt-4 space-y-2 text-sm">
            {s.byType.map((t: any) => <li key={t.type} className="flex items-center gap-2"><span className={cn("size-2.5 rounded-full", TYPE_META[t.type as keyof typeof TYPE_META]?.bg)} />{typeLabel(t.type)}<span className="ml-auto font-semibold">{t.count}</span></li>)}
          </ul>
          <h3 className="mt-6 font-semibold">By area</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {s.byArea.map((a: any) => (
              <li key={a.area}>
                <div className="flex justify-between"><span>{areaLabel(a.area)}</span><span className="font-semibold">{a.count}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-muted"><motion.div initial={{ width: 0 }} animate={{ width: `${(a.count / maxArea) * 100}%` }} className="h-full rounded-full bg-primary" /></div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border bg-card p-5 shadow-sm">
        <div className="flex items-center justify-between"><h3 className="font-semibold">Recent admin activity</h3><Link href="/admin/audit-log" className="text-sm text-primary hover:underline">Full audit log</Link></div>
        <ul className="mt-3 divide-y text-sm">
          {s.recent.map((r: any) => <li key={r.id} className="flex flex-wrap gap-x-2 py-2"><span className="font-medium">{r.actor?.name ?? "System"}</span><span className="font-mono text-xs text-primary">{r.action}</span><span className="text-muted-foreground">{r.targetType}</span><span className="ml-auto text-muted-foreground">{ago(r.createdAt)}</span></li>)}
          {!s.recent.length && <li className="py-2 text-muted-foreground">No activity yet.</li>}
        </ul>
      </div>
    </div>
  );
}
