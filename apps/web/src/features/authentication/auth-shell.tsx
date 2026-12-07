"use client";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { DotPattern } from "@/components/ui/dot-pattern";
import { TextEffect } from "@/components/ui/text-effect";
import { TYPE_META } from "@/components/shared/bits";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-10 px-4 py-10 lg:grid-cols-2">
      <div className="relative hidden h-[520px] overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-[oklch(0.45_0.1_200)] p-10 text-primary-foreground lg:block">
        <DotPattern className="text-white/15" />
        <div className="relative z-10 flex h-full flex-col">
          <TextEffect per="word" preset="blur" className="text-3xl leading-tight font-bold">Good things deserve a second home.</TextEffect>
          <p className="mt-4 max-w-sm text-primary-foreground/80">Join neighbours across Dhaka, Gazipur and Narayanganj who give, sell, lend and ask on CareShelf.</p>
          <div className="mt-auto grid grid-cols-2 gap-3">
            {(["FREE", "PAID", "BORROW", "WANTED"] as const).map((t, i) => {
              const m = TYPE_META[t];
              return (
                <motion.div key={t} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.1 }} whileHover={{ scale: 1.04 }} className="rounded-2xl bg-white/10 p-4 backdrop-blur">
                  <m.icon className="size-5" />
                  <div className="mt-2 font-semibold">{m.label}</div>
                  <div className="text-xs text-primary-foreground/70">{m.blurb}</div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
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
