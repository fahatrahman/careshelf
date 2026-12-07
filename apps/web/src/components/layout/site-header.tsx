"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Bell, LayoutDashboard, LogOut, Menu, MessageCircle, Moon, Package, Plus, Receipt, Search, Shield, Sun, User, Repeat, Inbox,
} from "lucide-react";
import { useTheme } from "next-themes";
import { motion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useMe, useSignOut } from "@/providers/auth";
import { Logo, TYPE_META, UserAvatar } from "@/components/shared/bits";

const NAV = ["FREE", "PAID", "BORROW", "WANTED"] as const;

function CountDot({ n }: { n?: number }) {
  if (!n) return null;
  return (
    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
      {n > 9 ? "9+" : n}
    </motion.span>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { me } = useMe();
  const signOut = useSignOut();
  const { theme, setTheme } = useTheme();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const unread = useQuery({ queryKey: ["notifications", "count"], queryFn: () => api<{ count: number }>("/notifications/unread-count"), enabled: !!me, refetchInterval: 60_000 });
  const chats = useQuery({ queryKey: ["chats", "count"], queryFn: () => api<{ count: number }>("/chats/unread-count"), enabled: !!me, refetchInterval: 60_000 });

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <header className="glass sticky top-0 z-40 border-b">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-3 px-4">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="md:hidden" aria-label="Menu"><Menu /></Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72">
            <SheetHeader><SheetTitle><Logo /></SheetTitle></SheetHeader>
            <nav className="grid gap-1 px-4">
              {NAV.map((t) => {
                const m = TYPE_META[t];
                const Icon = m.icon;
                return (
                  <Link key={t} href={m.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-muted">
                    <span className={cn("grid size-8 place-items-center rounded-lg text-white", m.bg)}><Icon className="size-4" /></span>
                    <span className="font-medium">{m.label}</span>
                  </Link>
                );
              })}
            </nav>
          </SheetContent>
        </Sheet>

        <Logo />

        <nav className="ml-4 hidden items-center gap-1 md:flex">
          {NAV.map((t) => {
            const m = TYPE_META[t];
            const active = pathname.startsWith(m.href);
            return (
              <Link key={t} href={m.href} className={cn("relative rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors", active ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {active && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-full bg-muted" transition={{ type: "spring", stiffness: 380, damping: 30 }} />}
                {m.label}
              </Link>
            );
          })}
        </nav>

        <form onSubmit={search} className="relative ml-auto hidden max-w-xs flex-1 lg:block">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search books, tools, furniture…"
            className="h-9 w-full rounded-full border bg-muted/50 pr-3 pl-9 text-sm outline-none transition focus:border-primary focus:bg-background focus:ring-4 focus:ring-primary/10"
          />
        </form>

        <div className="ml-auto flex items-center gap-1 lg:ml-2">
          <Button variant="ghost" size="icon" aria-label="Toggle theme" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            <Sun className="size-4.5 dark:hidden" />
            <Moon className="hidden size-4.5 dark:block" />
          </Button>
          {me ? (
            <>
              <Button asChild variant="ghost" size="icon" className="relative" aria-label="Chats">
                <Link href="/chats"><MessageCircle className="size-4.5" /><CountDot n={chats.data?.count} /></Link>
              </Button>
              <Button asChild variant="ghost" size="icon" className="relative" aria-label="Notifications">
                <Link href="/notifications"><Bell className="size-4.5" /><CountDot n={unread.data?.count} /></Link>
              </Button>
              <Button asChild size="sm" className="ml-1 hidden rounded-full sm:inline-flex">
                <Link href="/listings/new"><Plus className="size-4" /> Share an item</Link>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger className="ml-1 rounded-full outline-none focus-visible:ring-4 focus-visible:ring-primary/20">
                  <UserAvatar name={me.name} src={me.avatarUrl} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="truncate font-semibold">{me.name}</div>
                    <div className="truncate text-xs font-normal text-muted-foreground">{me.email}</div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild><Link href="/dashboard"><LayoutDashboard /> Dashboard</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/listings"><Package /> My listings</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/requests"><Inbox /> Requests</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/exchanges"><Repeat /> Exchanges</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/payments"><Receipt /> Payments</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/profile"><User /> Profile</Link></DropdownMenuItem>
                  {me.role === "ADMIN" && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild><Link href="/admin/dashboard"><Shield /> Admin panel</Link></DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={signOut}><LogOut /> Sign out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm"><Link href="/sign-in">Sign in</Link></Button>
              <Button asChild size="sm" className="rounded-full"><Link href="/sign-up">Join free</Link></Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
