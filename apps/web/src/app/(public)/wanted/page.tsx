"use client";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { MapPin, MessageSquare, Plus, Search } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { AREAS, CATEGORIES, WANTED_TYPES } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { api, qs } from "@/lib/api";
import { ago, areaLabel, categoryLabel } from "@/lib/format";
import { EmptyState, PageHeader, TYPE_META, TypeBadge, UserAvatar } from "@/components/shared/bits";

const ALL = "__all";

export default function WantedFeed() {
  const [q, setQ] = useState("");
  const [deb, setDeb] = useState("");
  const [category, setCategory] = useState<string>();
  const [area, setArea] = useState<string>();
  const [desiredType, setDesiredType] = useState<string>();
  useEffect(() => { const t = setTimeout(() => setDeb(q), 300); return () => clearTimeout(t); }, [q]);
  const params = { q: deb, category, area, desiredType, pageSize: 30 };
  const { data, isLoading } = useQuery({ queryKey: ["wanted", params], queryFn: () => api(`/wanted${qs(params)}`), placeholderData: keepPreviousData });
  const m = TYPE_META.WANTED;

  const sel = (value: string | undefined, set: (v?: string) => void, label: string, opts: { v: string; l: string }[]) => (
    <Select value={value ?? ALL} onValueChange={(v) => set(v === ALL ? undefined : v)}>
      <SelectTrigger className="h-10 w-full rounded-xl bg-card sm:w-40"><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value={ALL}>{label}</SelectItem>{opts.map((o) => <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>)}</SelectContent>
    </Select>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <PageHeader
        eyebrow={`${data?.total ?? "…"} open requests`}
        title={<span className="flex items-center gap-3"><span className={`grid size-10 place-items-center rounded-xl text-white ${m.bg}`}><m.icon className="size-5" /></span>Wanted</span>}
        description="Members asking the community for things they need. Can you help?"
        action={<Button asChild className="rounded-full"><Link href="/wanted/new"><Plus className="size-4" /> Post what you need</Link></Button>}
      />
      <div className="mb-6 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search wanted posts…" className="h-10 rounded-xl bg-card pl-9" /></div>
        {sel(category, setCategory, "All categories", CATEGORIES.map((c) => ({ v: c, l: categoryLabel(c) })))}
        {sel(area, setArea, "All areas", AREAS.map((a) => ({ v: a, l: areaLabel(a) })))}
        {sel(desiredType, setDesiredType, "Any type", WANTED_TYPES.filter((t) => t !== "ANY").map((t) => ({ v: t, l: TYPE_META[t].label })))}
      </div>
      {isLoading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>
      ) : !data?.items.length ? (
        <EmptyState title="No wanted posts here" description="Need something? Ask your neighbours." action={<Button asChild className="rounded-full"><Link href="/wanted/new">Post a request</Link></Button>} />
      ) : (
        <div className="space-y-3">
          {data.items.map((p: any, i: number) => (
            <motion.div key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }} whileHover={{ x: 4 }}>
              <Link href={`/wanted/${p.id}`} className="group flex gap-4 rounded-2xl border bg-card p-5 shadow-sm transition hover:border-wanted/40 hover:shadow-lg">
                <UserAvatar name={p.author.name} src={p.author.avatarUrl} className="size-11" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold group-hover:text-wanted">{p.title}</h3>
                    {p.desiredType !== "ANY" && <TypeBadge type={p.desiredType} />}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.description}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>{p.author.name}</span>
                    <span className="inline-flex items-center gap-1"><MapPin className="size-3" />{areaLabel(p.area)}</span>
                    <span>{categoryLabel(p.category)}</span>
                    <span>{ago(p.createdAt)}</span>
                    <span className="ml-auto inline-flex items-center gap-1 font-medium text-foreground"><MessageSquare className="size-3.5" />{p.commentCount}</span>
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
