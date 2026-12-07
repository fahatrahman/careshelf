"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { BarChart3, Flag, Megaphone, Package, Receipt, ScrollText, Shield, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { RequireAuth } from "@/providers/auth";

const NAV = [
  { href: "/admin/dashboard", label: "Overview", icon: BarChart3 },
  { href: "/admin/reports", label: "Reports", icon: Flag },
  { href: "/admin/users", label: "Members", icon: Users },
  { href: "/admin/listings", label: "Listings", icon: Package },
  { href: "/admin/wanted-posts", label: "Wanted posts", icon: Megaphone },
  { href: "/admin/payments", label: "Payments", icon: Receipt },
  { href: "/admin/audit-log", label: "Audit log", icon: ScrollText },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <RequireAuth admin>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 md:flex-row">
        <aside className="md:w-56 md:shrink-0">
          <div className="sticky top-20 rounded-2xl border bg-card p-2 shadow-sm">
            <div className="flex items-center gap-2 px-3 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase"><Shield className="size-3.5 text-primary" /> Admin</div>
            <nav className="flex gap-1 overflow-x-auto md:flex-col">
              {NAV.map((n) => {
                const active = pathname.startsWith(n.href);
                return (
                  <Link key={n.href} href={n.href} className={cn("relative flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors", active ? "text-primary" : "text-muted-foreground hover:text-foreground")}>
                    {active && <motion.span layoutId="admin-nav" className="absolute inset-0 -z-10 rounded-xl bg-primary/10" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                    <n.icon className="size-4" /> {n.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </RequireAuth>
  );
}
