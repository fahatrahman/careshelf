"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BellRing, CheckCircle2, Clock, HandHeart, ShieldCheck, Sparkles, Users } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { BlurFade } from "@/components/ui/blur-fade";
import { BorderTrail } from "@/components/ui/border-trail";
import { DotPattern } from "@/components/ui/dot-pattern";
import { InfiniteSlider } from "@/components/ui/infinite-slider";
import { MagicCard } from "@/components/ui/magic-card";
import { NumberTicker } from "@/components/ui/number-ticker";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { TextEffect } from "@/components/ui/text-effect";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { areaLabel, taka } from "@/lib/format";
import { TYPE_META, TypeBadge } from "@/components/shared/bits";
import type { ListingCardData } from "@/components/shared/listing-card";
import { useMe } from "@/providers/auth";

const STEPS = [
  { icon: HandHeart, title: "Share or request", text: "Post what you can give, sell or lend — or join the queue for something you need." },
  { icon: Users, title: "Fair queue", text: "First come, first served. The item is offered to one person at a time, automatically." },
  { icon: Clock, title: "24 hours to confirm", text: "Chat, agree, and confirm within a day — or the next person gets their turn." },
  { icon: CheckCircle2, title: "Both confirm handover", text: "Giver and receiver both confirm. Then rate each other to build trust." },
];

export default function HomePage() {
  const { me } = useMe();
  const stats = useQuery({ queryKey: ["stats"], queryFn: () => api("/listings/stats") });
  const latest = useQuery({ queryKey: ["listings", "latest"], queryFn: () => api<{ items: ListingCardData[] }>("/listings?pageSize=16") });

  return (
    <div className="overflow-hidden">
      {/* Hero */}
      <section className="relative">
        <DotPattern className="[mask-image:radial-gradient(600px_circle_at_center,white,transparent)] text-primary/25" />
        <div className="absolute -top-40 left-1/2 -z-10 h-[500px] w-[900px] -translate-x-1/2 rounded-full bg-gradient-to-r from-free/20 via-primary/20 to-borrow/20 blur-3xl" />
        <div className="relative mx-auto max-w-5xl px-4 pt-20 pb-16 text-center md:pt-28">
          <BlurFade delay={0.05}>
            <span className="inline-flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1 text-xs font-medium shadow-sm backdrop-blur">
              <Sparkles className="size-3.5 text-primary" /> Dhaka · Gazipur · Narayanganj
            </span>
          </BlurFade>
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-balance sm:text-5xl md:text-6xl">
            <TextEffect per="word" preset="fade-in-blur" as="span">Your neighbourhood&apos;s</TextEffect>{" "}
            <motion.span
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45, duration: 0.5 }}
              className="bg-gradient-to-r from-primary via-[oklch(0.62_0.14_150)] to-borrow bg-clip-text text-transparent"
            >
              shared shelf
            </motion.span>
          </h1>
          <BlurFade delay={0.6}>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
              Give things away, sell for a fair price, lend what sits idle, or ask for what you need. One fair queue, verified members, no fees.
            </p>
          </BlurFade>
          <BlurFade delay={0.75}>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link href={me ? "/listings/new" : "/sign-up"}>
                <ShimmerButton className="h-12 px-6 text-base font-semibold" background="var(--primary)">
                  {me ? "Share an item" : "Join CareShelf — it's free"} <ArrowRight className="ml-2 size-4" />
                </ShimmerButton>
              </Link>
              <Button asChild variant="outline" size="lg" className="h-12 rounded-full px-6 text-base">
                <Link href="/free">Browse free items</Link>
              </Button>
            </div>
          </BlurFade>

          {/* Live stats */}
          <BlurFade delay={0.9}>
            <div className="mx-auto mt-14 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Free items", value: stats.data?.free, cls: "text-free" },
                { label: "For sale", value: stats.data?.paid, cls: "text-paid" },
                { label: "To borrow", value: stats.data?.borrow, cls: "text-borrow" },
                { label: "Members", value: stats.data?.members, cls: "text-primary" },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border bg-card/70 p-4 shadow-sm backdrop-blur">
                  <div className={cn("text-3xl font-extrabold tabular-nums", s.cls)}>
                    {s.value != null ? <NumberTicker value={Math.max(s.value, 0)} className={s.cls} /> : "–"}
                  </div>
                  <div className="text-xs text-muted-foreground">{s.label}</div>
                </div>
              ))}
            </div>
          </BlurFade>
        </div>
      </section>

      {/* Four ways */}
      <section className="mx-auto max-w-7xl px-4 py-12">
        <BlurFade inView>
          <h2 className="text-center text-3xl font-bold tracking-tight">Four ways to share</h2>
          <p className="mt-2 text-center text-muted-foreground">Everything a community needs, in one place.</p>
        </BlurFade>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {(["FREE", "PAID", "BORROW", "WANTED"] as const).map((t, i) => {
            const m = TYPE_META[t];
            const Icon = m.icon;
            const count = t === "WANTED" ? stats.data?.wanted : stats.data?.[t.toLowerCase()];
            return (
              <BlurFade key={t} delay={0.08 * i} inView>
                <Link href={m.href} className="block h-full">
                  <MagicCard className="h-full rounded-2xl" gradientColor="color-mix(in oklch, var(--primary) 14%, transparent)">
                    <div className="flex h-full flex-col p-6">
                      <motion.div whileHover={{ rotate: -10, scale: 1.1 }} className={cn("grid size-12 place-items-center rounded-2xl text-white shadow-lg", m.bg)}>
                        <Icon className="size-6" />
                      </motion.div>
                      <h3 className="mt-5 text-xl font-bold">{m.label}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">{m.blurb}</p>
                      <div className="mt-auto flex items-center justify-between pt-6 text-sm">
                        <span className="text-muted-foreground">{count ?? "–"} active</span>
                        <ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-1" />
                      </div>
                    </div>
                  </MagicCard>
                </Link>
              </BlurFade>
            );
          })}
        </div>
      </section>

      {/* Latest items marquee */}
      {!!latest.data?.items.length && (
        <section className="py-10">
          <div className="mx-auto mb-6 flex max-w-7xl items-end justify-between px-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Fresh on the shelf</h2>
              <p className="text-sm text-muted-foreground">Recently shared by members near you</p>
            </div>
            <Button asChild variant="ghost" className="rounded-full"><Link href="/free">See all <ArrowRight className="size-4" /></Link></Button>
          </div>
          <InfiniteSlider gap={20} speed={40} speedOnHover={10}>
            {latest.data.items.map((l) => (
              <Link key={l.id} href={`/items/${l.id}`} className="group block w-64 overflow-hidden rounded-2xl border bg-card shadow-sm">
                <div className="relative aspect-[4/3] overflow-hidden">
                  {l.imageUrl && <img src={l.imageUrl} alt={l.title} className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />}
                  <TypeBadge type={l.type} className="absolute top-2 left-2 bg-background/85 backdrop-blur" />
                </div>
                <div className="p-3">
                  <div className="truncate font-semibold">{l.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {areaLabel(l.area)} {l.type === "PAID" && <span className="font-semibold text-foreground">· {taka(l.price)}</span>}
                  </div>
                </div>
              </Link>
            ))}
          </InfiniteSlider>
        </section>
      )}

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <BlurFade inView>
          <h2 className="text-center text-3xl font-bold tracking-tight">Fair by design</h2>
          <p className="mt-2 text-center text-muted-foreground">No favourites, no endless haggling over who gets it.</p>
        </BlurFade>
        <div className="relative mt-12 grid gap-6 md:grid-cols-4">
          <div className="absolute top-7 right-[12%] left-[12%] hidden h-0.5 bg-gradient-to-r from-free via-primary to-borrow opacity-30 md:block" />
          {STEPS.map((s, i) => (
            <BlurFade key={s.title} delay={0.1 * i} inView>
              <div className="relative text-center">
                <div className="relative mx-auto grid size-14 place-items-center rounded-2xl border bg-card shadow-md">
                  <s.icon className="size-6 text-primary" />
                  <span className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
                </div>
                <h3 className="mt-4 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </div>
            </BlurFade>
          ))}
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto max-w-6xl px-4 py-8">
        <div className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-primary/10 via-card to-borrow/10 p-8 md:p-12">
          <BorderTrail className="bg-gradient-to-l from-primary via-free to-borrow" size={120} />
          <div className="grid items-center gap-8 md:grid-cols-2">
            <div>
              <h2 className="text-3xl font-bold tracking-tight">Safe, verified, and private</h2>
              <p className="mt-3 text-muted-foreground">
                Every member verifies their email. Phone numbers stay hidden until an exchange is approved. Ratings and reviews come only from completed exchanges, and our Admins review every report.
              </p>
              <Button asChild size="lg" className="mt-6 rounded-full"><Link href={me ? "/dashboard" : "/sign-up"}>{me ? "Go to your dashboard" : "Create your account"}</Link></Button>
            </div>
            <div className="grid gap-3">
              {[
                { icon: ShieldCheck, t: "Verified members only", d: "Email verification before anyone can give or take." },
                { icon: BellRing, t: "Instant notifications", d: "In-app and email alerts when it's your turn." },
                { icon: Sparkles, t: "bKash test payments", d: "Paid items use SSLCommerz sandbox — no real money." },
              ].map((f, i) => (
                <motion.div key={f.t} initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }} className="flex gap-3 rounded-2xl border bg-background/70 p-4 backdrop-blur">
                  <f.icon className="mt-0.5 size-5 shrink-0 text-primary" />
                  <div>
                    <div className="font-semibold">{f.t}</div>
                    <div className="text-sm text-muted-foreground">{f.d}</div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
