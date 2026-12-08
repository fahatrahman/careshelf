"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BellRing, CheckCircle2, Clock, HandHeart, ShieldCheck, Sparkles, Users } from "lucide-react";
import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { BlurFade } from "@/components/ui/blur-fade";
import { BorderTrail } from "@/components/ui/border-trail";
import { DotPattern } from "@/components/ui/dot-pattern";
import { InfiniteSlider } from "@/components/ui/infinite-slider";
import { NumberTicker } from "@/components/ui/number-ticker";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { TextEffect } from "@/components/ui/text-effect";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { areaLabel, taka } from "@/lib/format";
import { PHOTOS, photoUrl, type PhotoKey } from "@/lib/product-photos";
import { TYPE_META, TypeBadge } from "@/components/shared/bits";
import type { ListingCardData } from "@/components/shared/listing-card";
import { PhotoMarquee, ProductCollage } from "@/components/shared/product-collage";
import { useMe } from "@/providers/auth";

const STEPS = [
  { icon: HandHeart, title: "Share or request", text: "Post what you can give, sell or lend — or join the queue for something you need." },
  { icon: Users, title: "Fair queue", text: "First come, first served. The item is offered to one person at a time, automatically." },
  { icon: Clock, title: "24 hours to confirm", text: "Chat, agree, and confirm within a day — or the next person gets their turn." },
  { icon: CheckCircle2, title: "Both confirm handover", text: "Giver and receiver both confirm. Then rate each other to build trust." },
];

/** A photo for each of the four ways to share. */
const TYPE_PHOTO: Record<string, PhotoKey> = { FREE: "books", PAID: "cameraRetro", BORROW: "speaker", WANTED: "headphonesRose" };

/** Soft purple and pink light that slowly drifts behind the page. */
function AuroraBackground() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <motion.div
        className="absolute -top-40 -left-32 size-[520px] rounded-full bg-primary/30 blur-[110px]"
        animate={{ x: [0, 120, 0], y: [0, 60, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute top-10 -right-40 size-[480px] rounded-full bg-brand-2/25 blur-[110px]"
        animate={{ x: [0, -100, 0], y: [0, 90, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-0 left-1/3 size-[360px] rounded-full bg-borrow/20 blur-[100px]"
        animate={{ x: [0, 80, -40, 0], y: [0, -50, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
}

export default function HomePage() {
  const { me } = useMe();
  const stats = useQuery({ queryKey: ["stats"], queryFn: () => api("/listings/stats") });
  const latest = useQuery({ queryKey: ["listings", "latest"], queryFn: () => api<{ items: ListingCardData[] }>("/listings?pageSize=16") });
  const hero = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: hero, offset: ["start start", "end start"] });
  const collageY = useTransform(scrollYProgress, [0, 1], [0, 120]);
  const textY = useTransform(scrollYProgress, [0, 1], [0, 60]);

  return (
    <div className="overflow-hidden">
      {/* Hero */}
      <section ref={hero} className="relative isolate">
        <AuroraBackground />
        <DotPattern className="[mask-image:radial-gradient(700px_circle_at_30%_30%,white,transparent)] text-primary/20" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pt-14 pb-12 md:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-6">
          <motion.div style={{ y: textY }} className="text-center lg:text-left">
            <BlurFade delay={0.05}>
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-background/70 px-3 py-1 text-xs font-medium shadow-sm backdrop-blur">
                <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-primary" /></span>
                Dhaka · Gazipur · Narayanganj
              </span>
            </BlurFade>
            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-balance sm:text-5xl xl:text-6xl">
              <TextEffect per="word" preset="fade-in-blur" as="span">Your neighbourhood&apos;s</TextEffect>{" "}
              <motion.span
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"] }}
                transition={{ opacity: { delay: 0.45, duration: 0.5 }, y: { delay: 0.45, duration: 0.5 }, backgroundPosition: { duration: 8, repeat: Infinity, ease: "linear" } }}
                className="bg-gradient-to-r from-primary via-brand-2 to-primary bg-[length:200%_auto] bg-clip-text text-transparent"
              >
                shared shelf
              </motion.span>
            </h1>
            <BlurFade delay={0.6}>
              <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground lg:mx-0">
                Laptops, phones, cameras, books — give them away, sell for a fair price, lend what sits idle, or ask for what you need. One fair queue, verified members, no fees.
              </p>
            </BlurFade>
            <BlurFade delay={0.75}>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
                <Link href={me ? "/listings/new" : "/sign-up"}>
                  <ShimmerButton className="h-12 px-6 text-base font-semibold" background="linear-gradient(120deg, var(--primary), var(--brand-2))">
                    {me ? "Share an item" : "Join CareShelf — it's free"} <ArrowRight className="ml-2 size-4" />
                  </ShimmerButton>
                </Link>
                <Button asChild variant="outline" size="lg" className="h-12 rounded-full bg-background/60 px-6 text-base backdrop-blur">
                  <Link href="/free">Browse free items</Link>
                </Button>
              </div>
            </BlurFade>

            {/* Live stats */}
            <BlurFade delay={0.9}>
              <div className="mx-auto mt-10 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4 lg:mx-0">
                {[
                  { label: "Free items", value: stats.data?.free, cls: "text-free" },
                  { label: "For sale", value: stats.data?.paid, cls: "text-paid" },
                  { label: "To borrow", value: stats.data?.borrow, cls: "text-borrow" },
                  { label: "Members", value: stats.data?.members, cls: "text-primary" },
                ].map((s, i) => (
                  <motion.div
                    key={s.label}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1 + i * 0.08 }}
                    whileHover={{ y: -4 }}
                    className="rounded-2xl border bg-card/70 p-3 text-center shadow-sm backdrop-blur"
                  >
                    <div className={cn("text-2xl font-extrabold tabular-nums", s.cls)}>
                      {s.value != null ? <NumberTicker value={Math.max(s.value, 0)} className={s.cls} /> : "–"}
                    </div>
                    <div className="text-xs text-muted-foreground">{s.label}</div>
                  </motion.div>
                ))}
              </div>
            </BlurFade>
          </motion.div>

          <motion.div style={{ y: collageY }} className="mx-auto w-full max-w-md lg:max-w-none">
            <ProductCollage />
          </motion.div>
        </div>
      </section>

      {/* Photo marquee */}
      <section className="py-8">
        <BlurFade inView>
          <p className="mb-6 text-center text-sm font-semibold tracking-widest text-primary uppercase">Everything deserves a second home</p>
        </BlurFade>
        <PhotoMarquee />
      </section>

      {/* Four ways */}
      <section className="mx-auto max-w-7xl px-4 py-14">
        <BlurFade inView>
          <h2 className="text-center text-3xl font-bold tracking-tight md:text-4xl">Four ways to share</h2>
          <p className="mt-2 text-center text-muted-foreground">Everything a community needs, in one place.</p>
        </BlurFade>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {(["FREE", "PAID", "BORROW", "WANTED"] as const).map((t, i) => {
            const m = TYPE_META[t];
            const Icon = m.icon;
            const count = t === "WANTED" ? stats.data?.wanted : stats.data?.[t.toLowerCase()];
            const photo = TYPE_PHOTO[t];
            return (
              <BlurFade key={t} delay={0.08 * i} inView>
                <motion.div whileHover={{ y: -8 }} transition={{ type: "spring", stiffness: 300, damping: 20 }} className="h-full">
                  <Link href={m.href} className="group relative flex h-80 flex-col justify-end overflow-hidden rounded-3xl border shadow-lg shadow-primary/5">
                    <img src={photoUrl(photo, 600, 700)} alt={PHOTOS[photo].alt} loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-110" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[oklch(0.15_0.05_290)] via-[oklch(0.15_0.05_290/0.55)] to-transparent" />
                    <div className="relative p-6 text-white">
                      <motion.div whileHover={{ rotate: -10, scale: 1.1 }} className={cn("grid size-11 place-items-center rounded-2xl text-white shadow-lg", m.bg)}>
                        <Icon className="size-5" />
                      </motion.div>
                      <h3 className="mt-4 text-2xl font-bold">{m.label}</h3>
                      <p className="mt-1 text-sm text-white/80">{m.blurb}</p>
                      <div className="mt-4 flex items-center justify-between text-sm">
                        <span className="text-white/70">{count ?? "–"} active</span>
                        <span className="grid size-8 place-items-center rounded-full bg-white/15 backdrop-blur transition-all group-hover:translate-x-1 group-hover:bg-white/25">
                          <ArrowRight className="size-4" />
                        </span>
                      </div>
                    </div>
                  </Link>
                </motion.div>
              </BlurFade>
            );
          })}
        </div>
      </section>

      {/* Latest items */}
      {!!latest.data?.items.length && (
        <section className="py-10">
          <div className="mx-auto mb-6 flex max-w-7xl items-end justify-between px-4">
            <BlurFade inView>
              <h2 className="text-2xl font-bold tracking-tight md:text-3xl">Fresh on the shelf</h2>
              <p className="text-sm text-muted-foreground">Recently shared by members near you</p>
            </BlurFade>
            <Button asChild variant="ghost" className="rounded-full"><Link href="/free">See all <ArrowRight className="size-4" /></Link></Button>
          </div>
          <InfiniteSlider gap={20} speed={40} speedOnHover={10}>
            {latest.data.items.map((l) => (
              <Link key={l.id} href={`/items/${l.id}`} className="group block w-64 overflow-hidden rounded-2xl border bg-card shadow-sm transition-shadow hover:shadow-xl hover:shadow-primary/15">
                <div className="relative aspect-[4/3] overflow-hidden">
                  {l.imageUrl && <img src={l.imageUrl} alt={l.title} className="size-full object-cover transition-transform duration-500 group-hover:scale-110" />}
                  <TypeBadge type={l.type} className="absolute top-2 left-2 bg-background/85 backdrop-blur" />
                </div>
                <div className="p-3">
                  <div className="truncate font-semibold group-hover:text-primary">{l.title}</div>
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
          <h2 className="text-center text-3xl font-bold tracking-tight md:text-4xl">Fair by design</h2>
          <p className="mt-2 text-center text-muted-foreground">No favourites, no endless haggling over who gets it.</p>
        </BlurFade>
        <div className="relative mt-12 grid gap-6 md:grid-cols-4">
          <motion.div
            className="absolute top-7 right-[12%] left-[12%] hidden h-0.5 origin-left bg-gradient-to-r from-primary via-brand-2 to-borrow md:block"
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.2, ease: "easeInOut" }}
          />
          {STEPS.map((s, i) => (
            <BlurFade key={s.title} delay={0.15 * i} inView>
              <div className="relative text-center">
                <motion.div
                  whileHover={{ y: -6, rotate: -4 }}
                  className="relative mx-auto grid size-14 place-items-center rounded-2xl border bg-card shadow-lg shadow-primary/15"
                >
                  <s.icon className="size-6 text-primary" />
                  <span className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-gradient-to-br from-primary to-brand-2 text-xs font-bold text-white">{i + 1}</span>
                </motion.div>
                <h3 className="mt-4 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </div>
            </BlurFade>
          ))}
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto max-w-6xl px-4 py-8">
        <div className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-primary/15 via-card to-brand-2/10 p-8 md:p-12">
          <BorderTrail className="bg-gradient-to-l from-primary via-brand-2 to-borrow" size={120} />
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
                <motion.div
                  key={f.t}
                  initial={{ opacity: 0, x: 20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.12 }}
                  whileHover={{ x: -4 }}
                  className="flex gap-3 rounded-2xl border bg-background/70 p-4 backdrop-blur"
                >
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
