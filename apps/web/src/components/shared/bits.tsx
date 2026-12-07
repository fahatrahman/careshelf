"use client";
import Link from "next/link";
import { Gift, Tag, Repeat, Search, Star, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";

export const TYPE_META: Record<string, { label: string; icon: LucideIcon; className: string; text: string; bg: string; href: string; blurb: string }> = {
  FREE: { label: "Free", icon: Gift, className: "bg-free/12 text-free border-free/25", text: "text-free", bg: "bg-free", href: "/free", blurb: "Give things a second life" },
  PAID: { label: "Paid", icon: Tag, className: "bg-paid/15 text-[color-mix(in_oklch,var(--paid)_70%,black)] dark:text-paid border-paid/30", text: "text-paid", bg: "bg-paid", href: "/paid", blurb: "Fair prices from neighbours" },
  BORROW: { label: "Borrow", icon: Repeat, className: "bg-borrow/12 text-borrow border-borrow/25", text: "text-borrow", bg: "bg-borrow", href: "/borrow", blurb: "Use it, then give it back" },
  WANTED: { label: "Wanted", icon: Search, className: "bg-wanted/12 text-wanted border-wanted/25", text: "text-wanted", bg: "bg-wanted", href: "/wanted", blurb: "Ask the community" },
};

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("group flex items-center gap-2 font-bold tracking-tight", className)}>
      <motion.span
        whileHover={{ rotate: -8, scale: 1.08 }}
        className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-primary to-[oklch(0.62_0.14_150)] text-primary-foreground shadow-md shadow-primary/30"
      >
        <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 20h16M6 20V9l6-5 6 5v11" />
          <path d="M10 20v-5h4v5" />
        </svg>
      </motion.span>
      <span className="text-lg">
        Care<span className="text-primary">Shelf</span>
      </span>
    </Link>
  );
}

export function TypeBadge({ type, className }: { type: string; className?: string }) {
  const m = TYPE_META[type];
  if (!m) return null;
  const Icon = m.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold", m.className, className)}>
      <Icon className="size-3" /> {m.label}
    </span>
  );
}

const STATUS_STYLES: Record<string, string> = {
  green: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  blue: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
  red: "bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/25",
  gray: "bg-muted text-muted-foreground border-border",
  violet: "bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25",
};
export function Pill({ tone = "gray", children, className, pulse }: { tone?: keyof typeof STATUS_STYLES; children: ReactNode; className?: string; pulse?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", STATUS_STYLES[tone], className)}>
      {pulse && (
        <span className="relative flex size-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
          <span className="relative inline-flex size-1.5 rounded-full bg-current" />
        </span>
      )}
      {children}
    </span>
  );
}

export function UserAvatar({ name, src, className }: { name?: string; src?: string | null; className?: string }) {
  return (
    <Avatar className={cn("size-9 ring-2 ring-background", className)}>
      {src && <AvatarImage src={src} alt={name} className="object-cover" />}
      <AvatarFallback className="bg-gradient-to-br from-primary/20 to-primary/5 text-xs font-semibold text-primary">{initials(name)}</AvatarFallback>
    </Avatar>
  );
}

export function Stars({ value, size = "sm" }: { value: number | null | undefined; size?: "sm" | "md" }) {
  const v = value ?? 0;
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn(size === "sm" ? "size-3.5" : "size-5", i <= Math.round(v) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30")} />
      ))}
    </span>
  );
}

export function PageHeader({ title, description, action, eyebrow }: { title: ReactNode; description?: ReactNode; action?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        {eyebrow && <div className="text-xs font-semibold tracking-wider text-primary uppercase">{eyebrow}</div>}
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
        {description && <p className="max-w-2xl text-muted-foreground">{description}</p>}
      </div>
      {action}
    </motion.div>
  );
}

export function EmptyState({ icon: Icon = Search, title, description, action }: { icon?: LucideIcon; title: string; description?: string; action?: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card/50 px-6 py-14 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
        <Icon className="size-6" />
      </div>
      <h3 className="font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}

export function Section({ title, children, action, className }: { title?: ReactNode; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-5 shadow-sm", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-2">
          {title && <h2 className="font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
