"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AREAS, CATEGORIES, CONDITIONS } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, qs } from "@/lib/api";
import { areaLabel, categoryLabel, conditionLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmptyState, PageHeader, TYPE_META } from "@/components/shared/bits";
import { CardGridSkeleton, ListingCard, type ListingCardData } from "@/components/shared/listing-card";

const ALL = "__all";

function FilterSelect({ value, onChange, placeholder, options }: { value?: string; onChange: (v?: string) => void; placeholder: string; options: { value: string; label: string }[] }) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? undefined : v)}>
      <SelectTrigger className="h-10 w-full rounded-xl bg-card sm:w-40"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{placeholder}</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function ListingFeed({ type, initialQuery = "" }: { type?: "FREE" | "PAID" | "BORROW"; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery);
  const [category, setCategory] = useState<string>();
  const [area, setArea] = useState<string>();
  const [condition, setCondition] = useState<string>();
  const [sort, setSort] = useState("newest");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => { setQ(initialQuery); setDebounced(initialQuery); }, [initialQuery]);
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => setPage(1), [debounced, category, area, condition, sort, minPrice, maxPrice]);

  const params = { type, q: debounced, category, area, condition, sort, page, pageSize: 12, minPrice: type === "PAID" ? minPrice : undefined, maxPrice: type === "PAID" ? maxPrice : undefined };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["listings", params],
    queryFn: () => api<{ items: ListingCardData[]; total: number; pageSize: number }>(`/listings${qs(params)}`),
    placeholderData: keepPreviousData,
  });
  const meta = type ? TYPE_META[type] : null;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const filtered = !!(debounced || category || area || condition || minPrice || maxPrice);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <PageHeader
        eyebrow={meta ? `${data?.total ?? "…"} items` : "Search"}
        title={meta ? (
          <span className="flex items-center gap-3">
            <span className={cn("grid size-10 place-items-center rounded-xl text-white", meta.bg)}><meta.icon className="size-5" /></span>
            {meta.label} items
          </span>
        ) : debounced ? `Results for “${debounced}”` : "Search all items"}
        description={meta?.blurb}
        action={<Button asChild className="rounded-full"><Link href={`/listings/new${type ? `?type=${type}` : ""}`}>Share {meta ? `a ${meta.label.toLowerCase()} item` : "an item"}</Link></Button>}
      />

      <div className="sticky top-16 z-20 -mx-4 mb-6 border-b bg-background/80 px-4 py-3 backdrop-blur-lg">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title or description…" className="h-10 rounded-xl bg-card pl-9" />
          </div>
          <div className="flex flex-wrap gap-2">
            <FilterSelect value={category} onChange={setCategory} placeholder="All categories" options={CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) }))} />
            <FilterSelect value={area} onChange={setArea} placeholder="All areas" options={AREAS.map((a) => ({ value: a, label: areaLabel(a) }))} />
            <FilterSelect value={condition} onChange={setCondition} placeholder="Any condition" options={CONDITIONS.map((c) => ({ value: c, label: conditionLabel(c) }))} />
            {type === "PAID" && (
              <div className="flex items-center gap-1">
                <Input value={minPrice} onChange={(e) => setMinPrice(e.target.value.replace(/\D/g, ""))} placeholder="Min ৳" className="h-10 w-20 rounded-xl bg-card" />
                <span className="text-muted-foreground">–</span>
                <Input value={maxPrice} onChange={(e) => setMaxPrice(e.target.value.replace(/\D/g, ""))} placeholder="Max ৳" className="h-10 w-20 rounded-xl bg-card" />
              </div>
            )}
            <FilterSelect
              value={sort}
              onChange={(v) => setSort(v ?? "newest")}
              placeholder="Newest first"
              options={[{ value: "oldest", label: "Oldest first" }, ...(type === "PAID" ? [{ value: "price_asc", label: "Price: low to high" }, { value: "price_desc", label: "Price: high to low" }] : [])]}
            />
            {filtered && (
              <Button variant="ghost" className="h-10" onClick={() => { setQ(""); setCategory(undefined); setArea(undefined); setCondition(undefined); setMinPrice(""); setMaxPrice(""); }}>
                <X className="size-4" /> Clear
              </Button>
            )}
          </div>
        </div>
      </div>

      {isLoading ? (
        <CardGridSkeleton />
      ) : !data?.items.length ? (
        <EmptyState icon={SlidersHorizontal} title="Nothing matches yet" description={filtered ? "Try fewer filters or a different word." : "Be the first to share something here!"} action={<Button asChild className="rounded-full"><Link href="/listings/new">Share an item</Link></Button>} />
      ) : (
        <>
          <div className={cn("grid gap-5 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4", isFetching && "opacity-60")}>
            {data.items.map((l, i) => <ListingCard key={l.id} l={l} index={i} />)}
          </div>
          {pages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-2">
              <Button variant="outline" size="icon" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft /></Button>
              <span className="px-3 text-sm text-muted-foreground">Page {page} of {pages}</span>
              <Button variant="outline" size="icon" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}><ChevronRight /></Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
