"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { EyeOff, Package, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { EmptyState, PageHeader } from "@/components/shared/bits";
import { CardGridSkeleton, ListingCard } from "@/components/shared/listing-card";

export default function MyListingsPage() {
  const { data, isLoading } = useQuery({ queryKey: ["listings", "mine"], queryFn: () => api<any[]>("/listings/mine") });
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <PageHeader eyebrow="My listings" title="Things you're sharing" action={<Button asChild className="rounded-full"><Link href="/listings/new"><Plus className="size-4" /> Share an item</Link></Button>} />
      {isLoading ? <CardGridSkeleton count={4} /> : !data?.length ? (
        <EmptyState icon={Package} title="You haven't shared anything yet" description="Give, sell or lend something you no longer use." action={<Button asChild className="rounded-full"><Link href="/listings/new">Share your first item</Link></Button>} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.map((l, i) => (
            <div key={l.id} className="relative">
              <ListingCard l={l} index={i} />
              {l.hidden && <div className="absolute inset-x-2 bottom-2 flex items-center gap-1.5 rounded-lg bg-amber-500/90 px-2 py-1 text-xs font-medium text-white"><EyeOff className="size-3" /> Hidden by Admin{l.hiddenReason ? `: ${l.hiddenReason}` : ""}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
