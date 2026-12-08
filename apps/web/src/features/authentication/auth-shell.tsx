"use client";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { DotPattern } from "@/components/ui/dot-pattern";
import { TextEffect } from "@/components/ui/text-effect";
import { TYPE_META } from "@/components/shared/bits";
import { photoUrl, type PhotoKey } from "@/lib/product-photos";

const WALL: PhotoKey[][] = [
  ["laptopGlow", "headphonesYellow", "cameraRetro", "sneakerRed", "watch"],
  ["phoneBlank", "controller", "books", "headphonesRose", "cameraDslr"],
  ["sneakerLime", "keyboard", "speaker", "tablet", "macbook"],
];

/** Three columns of product photos drifting up and down behind a purple glass panel. */
function PhotoWall() {
  return (
    <div aria-hidden className="absolute inset-0 grid grid-cols-3 gap-3 p-3 opacity-90">
      {WALL.map((col, i) => (
        <div key={i} className="overflow-hidden">
          <motion.div
            className="flex flex-col gap-3"
            animate={{ y: i % 2 ? ["-50%", "0%"] : ["0%", "-50%"] }}
            transition={{ duration: 28 + i * 6, repeat: Infinity, ease: "linear" }}
          >
            {[...col, ...col].map((k, j) => (
              <img key={j} src={photoUrl(k, 300, 360)} alt="" className="aspect-[5/6] w-full rounded-2xl object-cover" draggable={false} />
            ))}
          </motion.div>
        </div>
      ))}
    </div>
  );
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-10 px-4 py-10 lg:grid-cols-2">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="relative hidden h-[560px] overflow-hidden rounded-3xl bg-[oklch(0.2_0.08_295)] text-white shadow-2xl shadow-primary/30 lg:block"
      >
        <PhotoWall />
        <div className="absolute inset-0 bg-gradient-to-br from-[oklch(0.32_0.2_295/0.92)] via-[oklch(0.25_0.15_300/0.75)] to-[oklch(0.35_0.2_335/0.55)]" />
        <DotPattern className="text-white/10" />
        <div className="relative z-10 flex h-full flex-col p-10">
          <TextEffect per="word" preset="blur" className="text-3xl leading-tight font-bold">Good things deserve a second home.</TextEffect>
          <p className="mt-4 max-w-sm text-white/80">Join neighbours across Dhaka, Gazipur and Narayanganj who give, sell, lend and ask on CareShelf.</p>
          <div className="mt-auto grid grid-cols-2 gap-3">
            {(["FREE", "PAID", "BORROW", "WANTED"] as const).map((t, i) => {
              const m = TYPE_META[t];
              return (
                <motion.div
                  key={t}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 + i * 0.1 }}
                  whileHover={{ scale: 1.04, y: -3 }}
                  className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md"
                >
                  <m.icon className="size-5" />
                  <div className="mt-2 font-semibold">{m.label}</div>
                  <div className="text-xs text-white/70">{m.blurb}</div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-md">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-muted-foreground">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </motion.div>
    </div>
  );
}

export function FieldError({ msg }: { msg?: string }) {
  return msg ? <p className="text-xs text-destructive">{msg}</p> : null;
}

export function DevLink({ url, label }: { url?: string; label: string }) {
  if (!url) return null;
  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
      <div className="font-semibold text-amber-800 dark:text-amber-200">Demo mode — email sending is off</div>
      <p className="mt-1 text-muted-foreground">Normally this link arrives by email:</p>
      <a href={url} className="mt-2 inline-block font-medium text-primary underline">{label}</a>
    </div>
  );
}
