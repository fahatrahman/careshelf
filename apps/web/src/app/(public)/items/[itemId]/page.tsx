"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarDays, Clock, CreditCard, EyeOff, Hourglass, Loader2, MapPin, MessageCircle, Package, Pause, Pencil, Play, ShieldAlert, Tag, Trash2, Users,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { listingStatusLabel, type ListingStatus, type ListingType } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { api, del, errorMessage, patch, post } from "@/lib/api";
import { ago, areaLabel, categoryLabel, conditionLabel, day, taka, timeLeft } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMe } from "@/providers/auth";
import { MessageButton } from "@/features/chat/message-button";
import { ConfirmAction, ReportDialog } from "@/components/shared/actions";
import { Pill, Stars, TypeBadge, UserAvatar } from "@/components/shared/bits";

function Gallery({ images, title }: { images: { url: string }[]; title: string }) {
  const [i, setI] = useState(0);
  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border bg-muted">
        <AnimatePresence mode="wait">
          <motion.img
            key={images[i]?.url}
            src={images[i]?.url}
            alt={title}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="size-full object-cover"
          />
        </AnimatePresence>
      </div>
      {images.length > 1 && (
        <div className="flex gap-2">
          {images.map((img, idx) => (
            <button key={img.url} onClick={() => setI(idx)} className={cn("size-16 overflow-hidden rounded-xl border-2 transition", idx === i ? "border-primary" : "border-transparent opacity-70 hover:opacity-100")}>
              <img src={img.url} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function PriceDialog({ id, price, onDone }: { id: string; price: number; onDone: () => void }) {
  const [value, setValue] = useState(String(price));
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" className="w-full"><Tag className="size-4" /> Change price</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change the price</DialogTitle>
          <DialogDescription>Agreed on a different price in chat? Update it here before the buyer pays. It locks once payment starts.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label>New price (৳)</Label>
          <Input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))} />
        </div>
        <DialogFooter>
          <Button disabled={busy || !value} onClick={async () => {
            setBusy(true);
            try { await patch(`/listings/${id}/price`, { price: Number(value) }); toast.success("Price updated"); setOpen(false); onDone(); }
            catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
          }}>{busy && <Loader2 className="size-4 animate-spin" />} Save price</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function ItemPage() {
  const { itemId } = useParams<{ itemId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { me } = useMe();
  const { data: l, isLoading, error } = useQuery({ queryKey: ["listing", itemId, me?.id], queryFn: () => api(`/listings/${itemId}`) });
  const [message, setMessage] = useState("");
  const [days, setDays] = useState<string>("");
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["listing", itemId] });

  async function run(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    try { await fn(); if (ok) toast.success(ok); refresh(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  }

  async function startChat() {
    if (!me) return router.push(`/sign-in?next=/items/${itemId}`);
    await run("chat", async () => { const c = await post<{ id: string }>("/chats", { listingId: itemId }); router.push(`/chats/${c.id}`); });
  }

  if (isLoading) return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-2">
      <Skeleton className="aspect-[4/3] rounded-3xl" />
      <div className="space-y-4"><Skeleton className="h-8 w-3/4" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>
    </div>
  );
  if (error || !l) return <div className="mx-auto max-w-md py-24 text-center"><h1 className="text-2xl font-bold">Item not found</h1><p className="mt-2 text-muted-foreground">It may have been removed or hidden.</p><Button asChild className="mt-6 rounded-full"><Link href="/free">Browse items</Link></Button></div>;

  const r = l.viewer.request;
  const statusLabel = listingStatusLabel(l.status as ListingStatus, l.type as ListingType);
  const open = ["PUBLISHED", "RESERVED", "ON_LOAN"].includes(l.status);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-4 text-sm text-muted-foreground">
        <Link href={`/${l.type.toLowerCase()}`} className="hover:text-foreground">{l.type === "PAID" ? "Paid" : l.type === "FREE" ? "Free" : "Borrow"}</Link> / <span>{categoryLabel(l.category)}</span>
      </div>
      {l.hidden && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
          <EyeOff className="size-4" /> Hidden by an Admin{l.hiddenReason ? `: ${l.hiddenReason}` : ""}. Only you and Admins can see it.
        </div>
      )}
      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        <motion.div initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }}><Gallery images={l.images} title={l.title} /></motion.div>

        <motion.div initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} className="space-y-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <TypeBadge type={l.type} />
              <Pill tone={l.status === "PUBLISHED" ? "green" : l.status === "RESERVED" || l.status === "ON_LOAN" ? "amber" : "gray"}>{statusLabel}</Pill>
              {l.queueLength > 0 && <Pill tone="blue"><Users className="size-3" /> {l.queueLength} in queue</Pill>}
            </div>
            <h1 className="text-3xl font-bold tracking-tight">{l.title}</h1>
            {l.type === "PAID" && <div className="text-3xl font-extrabold text-primary">{taka(l.price)}</div>}
            {l.type === "BORROW" && <div className="flex items-center gap-2 text-lg font-semibold text-borrow"><CalendarDays className="size-5" /> Borrow for up to {l.maxBorrowDays} days</div>}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1"><MapPin className="size-4" />{areaLabel(l.area)}</span>
              <span className="inline-flex items-center gap-1"><Package className="size-4" />{conditionLabel(l.condition)}</span>
              <span className="inline-flex items-center gap-1"><Clock className="size-4" />Listed {ago(l.createdAt)}</span>
            </div>
          </div>

          {/* Action panel */}
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            {l.viewer.isOwner ? (
              <div className="space-y-3">
                <div className="font-semibold">This is your item</div>
                {l.liveExchange && (
                  <Button asChild className="w-full"><Link href={`/exchanges/${l.liveExchange.id}`}>Open current exchange</Link></Button>
                )}
                <Button asChild variant="secondary" className="w-full"><Link href="/requests?tab=received"><Users className="size-4" /> Manage queue ({l.queueLength})</Link></Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button asChild variant="outline"><Link href={`/listings/${l.id}/edit`}><Pencil className="size-4" /> Edit</Link></Button>
                  {l.status === "PAUSED" ? (
                    <Button variant="outline" disabled={!!busy} onClick={() => run("resume", () => post(`/listings/${l.id}/resume`), "Item is live again")}><Play className="size-4" /> Resume</Button>
                  ) : (
                    <Button variant="outline" disabled={!!busy || l.status !== "PUBLISHED"} onClick={() => run("pause", () => post(`/listings/${l.id}/pause`), "Item paused")}><Pause className="size-4" /> Pause</Button>
                  )}
                </div>
                {l.type === "PAID" && l.status !== "COMPLETED" && <PriceDialog id={l.id} price={l.price} onDone={refresh} />}
                <ConfirmAction
                  trigger={<Button variant="ghost" className="w-full text-destructive hover:text-destructive"><Trash2 className="size-4" /> Remove item</Button>}
                  title="Remove this item?" description="It disappears from CareShelf and everyone waiting in the queue is released." destructive confirmLabel="Remove"
                  onConfirm={async () => { await del(`/listings/${l.id}`); router.push("/listings"); }} success="Item removed"
                />
              </div>
            ) : !me ? (
              <div className="space-y-3 text-center">
                <p className="text-sm text-muted-foreground">Sign in to join the queue for this item.</p>
                <Button asChild className="w-full rounded-full"><Link href={`/sign-in?next=/items/${l.id}`}>Sign in to request</Link></Button>
              </div>
            ) : !me.emailVerified ? (
              <div className="flex items-start gap-3 text-sm"><ShieldAlert className="mt-0.5 size-5 text-amber-500" /><div>Verify your email to request items. <Link href="/verify-email" className="font-medium text-primary underline">Verify now</Link></div></div>
            ) : r?.status === "QUEUED" ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-xl font-extrabold text-primary">#{r.position}</div>
                  <div><div className="font-semibold">You&apos;re in the queue</div><div className="text-sm text-muted-foreground">We&apos;ll notify you the moment it&apos;s your turn.</div></div>
                </div>
                <ConfirmAction trigger={<Button variant="outline" className="w-full">Leave queue</Button>} title="Leave the queue?" description="You will lose your place." onConfirm={() => post(`/requests/${r.id}/cancel`).then(refresh)} success="You left the queue" />
              </div>
            ) : r?.status === "OFFERED" ? (
              <div className="space-y-3">
                <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-primary/15 to-free/10 p-4">
                  <div className="flex items-center gap-2 font-semibold"><Hourglass className="size-4 animate-pulse text-primary" /> It&apos;s your turn!</div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {l.type === "PAID" ? "Pay within the window to secure this item." : "Chat with the giver — they'll confirm you within the window."}
                  </div>
                  <div className="mt-2 text-sm font-semibold text-primary">{timeLeft(r.offerExpiresAt)}</div>
                </div>
                {l.type === "PAID" && (
                  <Button className="h-11 w-full rounded-full bg-[#E2136E] text-white hover:bg-[#c50f5f]" disabled={!!busy} onClick={() => run("pay", async () => { const res = await post<{ url: string }>("/payments/start", { requestId: r.id }); window.location.href = res.url; })}>
                    {busy === "pay" ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />} Pay {taka(l.price)} with bKash
                  </Button>
                )}
                <Button variant="secondary" className="w-full" onClick={startChat}><MessageCircle className="size-4" /> Chat with {l.owner.name.split(" ")[0]}</Button>
                <ConfirmAction trigger={<Button variant="ghost" className="w-full text-muted-foreground">Give up my turn</Button>} title="Give up your turn?" description="The item moves to the next person in the queue." onConfirm={() => post(`/requests/${r.id}/cancel`).then(refresh)} success="Turn passed on" />
              </div>
            ) : r?.status === "APPROVED" ? (
              <div className="space-y-3">
                <div className="font-semibold text-free">You&apos;ve been approved 🎉</div>
                <Button asChild className="w-full rounded-full"><Link href={`/exchanges/${r.exchangeId}`}>Open exchange & arrange handover</Link></Button>
              </div>
            ) : open ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-semibold">{l.queueLength ? `${l.queueLength} ${l.queueLength === 1 ? "person" : "people"} ahead of you` : "Be the first in line"}</div>
                  {l.status !== "PUBLISHED" && <Pill tone="amber">{statusLabel} — you can still queue</Pill>}
                </div>
                {l.type === "BORROW" && (
                  <div className="space-y-1">
                    <Label className="text-xs">How many days do you need? (max {l.maxBorrowDays})</Label>
                    <Input inputMode="numeric" placeholder={String(l.maxBorrowDays)} value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} />
                  </div>
                )}
                <Textarea placeholder="Say hello and why you'd like it (optional)" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} className="min-h-20" />
                <Button className="h-11 w-full rounded-full" disabled={!!busy} onClick={() => run("req", () => post("/requests", { listingId: l.id, message: message || undefined, borrowDays: days ? Math.min(Number(days), l.maxBorrowDays) : undefined }), "You joined the queue")}>
                  {busy === "req" && <Loader2 className="size-4 animate-spin" />} {l.type === "PAID" ? "Request to buy" : l.type === "BORROW" ? "Request to borrow" : "Request this item"}
                </Button>
                <Button variant="ghost" className="w-full" onClick={startChat} disabled={!!busy}><MessageCircle className="size-4" /> Ask a question first</Button>
              </div>
            ) : (
              <div className="text-center text-sm text-muted-foreground">This item is no longer available.</div>
            )}
          </div>

          {/* Owner */}
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4 transition hover:border-primary/40">
            <Link href={`/members/${l.owner.id}`} className="flex min-w-0 flex-1 items-center gap-3">
              <UserAvatar name={l.owner.name} src={l.owner.avatarUrl} className="size-12" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold hover:text-primary">{l.owner.name}</div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Stars value={l.owner.rating.average} /> {l.owner.rating.count ? `${l.owner.rating.average} (${l.owner.rating.count})` : "No reviews yet"} · since {day(l.owner.memberSince)}
                </div>
              </div>
            </Link>
            {!l.viewer.isOwner && (
              <MessageButton
                listingId={l.id}
                label={`Message ${l.type === "PAID" ? "seller" : l.type === "BORROW" ? "lender" : "giver"}`}
                className="rounded-full"
              />
            )}
          </div>

          <div className="space-y-2">
            <h2 className="font-semibold">Description</h2>
            <p className="whitespace-pre-line text-muted-foreground">{l.description}</p>
            {l.returnTerms && (<><h3 className="pt-2 font-semibold">Return expectations</h3><p className="text-muted-foreground">{l.returnTerms}</p></>)}
          </div>
          {me && !l.viewer.isOwner && <ReportDialog targetType="LISTING" targetId={l.id} label="Report this item" />}
        </motion.div>
      </div>
    </div>
  );
}
