"use client";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import type { MouseEvent } from "react";
import { PHOTOS, photoUrl, type PhotoKey } from "@/lib/product-photos";
import { cn } from "@/lib/utils";

type Card = { key: PhotoKey; className: string; depth: number; rotate: number; delay: number; float: number; label?: string; price?: string };

const CARDS: Card[] = [
  { key: "laptopGlow", className: "left-[8%] top-[6%] w-[46%]", depth: 30, rotate: -6, delay: 0.1, float: 10, label: "Laptop", price: "৳28,000" },
  { key: "headphonesYellow", className: "right-[4%] top-[0%] w-[34%]", depth: 50, rotate: 7, delay: 0.25, float: 14, label: "Free" },
  { key: "cameraRetro", className: "left-[0%] bottom-[8%] w-[36%]", depth: 45, rotate: 5, delay: 0.4, float: 12, label: "Borrow · 7 days" },
  { key: "phoneBlank", className: "right-[14%] bottom-[2%] w-[30%]", depth: 25, rotate: -4, delay: 0.55, float: 9, price: "৳9,500" },
  { key: "controller", className: "left-[40%] top-[38%] w-[30%]", depth: 70, rotate: -2, delay: 0.7, float: 16, label: "Wanted" },
];

/** Floating stack of product photos that drifts with the mouse (parallax) and bobs gently. */
export function ProductCollage({ className }: { className?: string }) {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 80, damping: 18 });
  const sy = useSpring(my, { stiffness: 80, damping: 18 });

  function onMove(e: MouseEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  }

  return (
    <div className={cn("relative aspect-square w-full", className)} onMouseMove={onMove} onMouseLeave={() => { mx.set(0); my.set(0); }}>
      <motion.div
        aria-hidden
        className="absolute inset-[12%] rounded-full bg-gradient-to-br from-primary/40 via-brand-2/30 to-transparent blur-3xl"
        animate={{ scale: [1, 1.12, 1], rotate: [0, 30, 0] }}
        transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
      />
      {CARDS.map((c) => (
        <ParallaxCard key={c.key} card={c} sx={sx} sy={sy} />
      ))}
    </div>
  );
}

function ParallaxCard({ card, sx, sy }: { card: Card; sx: ReturnType<typeof useSpring>; sy: ReturnType<typeof useSpring> }) {
  const x = useTransform(sx, (v) => v * card.depth);
  const y = useTransform(sy, (v) => v * card.depth);
  return (
    <motion.div className={cn("absolute", card.className)} style={{ x, y }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.7, rotate: card.rotate * 2, y: 40 }}
        animate={{ opacity: 1, scale: 1, rotate: card.rotate, y: 0 }}
        transition={{ delay: card.delay, type: "spring", stiffness: 120, damping: 14 }}
        whileHover={{ scale: 1.06, rotate: 0, zIndex: 20 }}
      >
        <motion.div
          animate={{ y: [0, -card.float, 0] }}
          transition={{ duration: 5 + card.float / 4, repeat: Infinity, ease: "easeInOut", delay: card.delay }}
          className="overflow-hidden rounded-2xl border border-white/20 bg-card shadow-2xl shadow-primary/25"
        >
          <img src={photoUrl(card.key, 500, 500)} alt={PHOTOS[card.key].alt} className="aspect-square w-full object-cover" draggable={false} />
          {(card.label || card.price) && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold">
              <span className="truncate">{card.label ?? PHOTOS[card.key].alt}</span>
              {card.price && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-primary">{card.price}</span>}
            </div>
          )}
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/** Two rows of product photos scrolling in opposite directions. */
export function PhotoMarquee() {
  const rowA: PhotoKey[] = ["laptop", "headphonesDark", "sneakerRed", "cameraDslr", "watch", "keyboard", "books", "speaker"];
  const rowB: PhotoKey[] = ["phone", "cameraKit", "headphonesRose", "sneakerLime", "tablet", "watchDark", "macbook", "sneakerPastel", "cameraMirrorless"];
  const Row = ({ keys, reverse }: { keys: PhotoKey[]; reverse?: boolean }) => (
    <motion.div
      className="flex w-max gap-4"
      animate={{ x: reverse ? ["-50%", "0%"] : ["0%", "-50%"] }}
      transition={{ duration: 45, repeat: Infinity, ease: "linear" }}
    >
      {[...keys, ...keys].map((k, i) => (
        <motion.div key={`${k}-${i}`} whileHover={{ scale: 1.05, rotate: i % 2 ? 1.5 : -1.5 }} className="relative size-40 shrink-0 overflow-hidden rounded-2xl border bg-muted shadow-md md:size-48">
          <img src={photoUrl(k, 400, 400)} alt={PHOTOS[k].alt} loading="lazy" className="size-full object-cover" draggable={false} />
        </motion.div>
      ))}
    </motion.div>
  );
  return (
    <div className="relative space-y-4 overflow-hidden py-2 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
      <Row keys={rowA} />
      <Row keys={rowB} reverse />
    </div>
  );
}
