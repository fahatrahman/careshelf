"use client";
import Link from "next/link";
import { MapPin, Users } from "lucide-react";
import { motion } from "motion/react";
import { listingStatusLabel, type ListingStatus, type ListingType } from "@careshelf/contracts";
import { Skeleton } from "@/components/ui/skeleton";
import { areaLabel, conditionLabel, taka } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TypeBadge, UserAvatar } from "./bits";

export interface ListingCardData {
  id: string;
  type: string;
  title: string;
  condition: string;
  area: string;
  price: number | null;
  maxBorrowDays: number | null;
  status: string;
  imageUrl: string | null;
  owner?: { id: string; name: string; avatarUrl: string | null };
  queueLength?: number;
  hidden?: boolean;
}

export function ListingCard({ l, index = 0 }: { l: ListingCardData; index?: number }) {
  const unavailable = l.status !== "PUBLISHED";
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: Math.min(index, 8) * 0.04, ease: "easeOut" }}
      whileHover={{ y: -4 }}
    >
      <Link href={`/items/${l.id}`} className="group block overflow-hidden rounded-2xl border bg-card shadow-sm transition-shadow hover:shadow-xl hover:shadow-primary/5">
        <div className="relative aspect-[4/3] overflow-hidden bg-muted">
          {l.imageUrl ? (
            <img src={l.imageUrl} alt={l.title} loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
          ) : (
            <div className="bg-grid size-full" />
          )}
          <div className="absolute inset-x-0 top-0 flex items-start justify-between p-2.5">
            <TypeBadge type={l.type} className="bg-background/85 backdrop-blur" />
            {unavailable && (
              <span className="rounded-full bg-foreground/80 px-2 py-0.5 text-[11px] font-medium text-background backdrop-blur">
                {listingStatusLabel(l.status as ListingStatus, l.type as ListingType)}
              </span>
            )}
          </div>
          {l.type === "PAID" && l.price != null && (
            <div className="absolute right-2.5 bottom-2.5 rounded-xl bg-background/90 px-2.5 py-1 text-sm font-bold shadow backdrop-blur">{taka(l.price)}</div>
          )}
          {l.type === "BORROW" && l.maxBorrowDays && (
            <div className="absolute right-2.5 bottom-2.5 rounded-xl bg-background/90 px-2.5 py-1 text-xs font-semibold shadow backdrop-blur">up to {l.maxBorrowDays} days</div>
          )}
        </div>
        <div className="space-y-2 p-3.5">
          <h3 className="line-clamp-1 font-semibold group-hover:text-primary">{l.title}</h3>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><MapPin className="size-3" />{areaLabel(l.area)}</span>
            <span>·</span>
            <span>{conditionLabel(l.condition)}</span>
            {!!l.queueLength && (
              <span className="ml-auto inline-flex items-center gap-1 font-medium text-primary"><Users className="size-3" />{l.queueLength} in queue</span>
            )}
          </div>
          {l.owner && (
            <div className="flex items-center gap-2 pt-1">
              <UserAvatar name={l.owner.name} src={l.owner.avatarUrl} className="size-6" />
              <span className="truncate text-xs text-muted-foreground">{l.owner.name}</span>
            </div>
          )}
        </div>
      </Link>
    </motion.div>
  );
}

export function CardGridSkeleton({ count = 8, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4", className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border bg-card">
          <Skeleton className="aspect-[4/3] w-full rounded-none" />
          <div className="space-y-2 p-3.5">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
