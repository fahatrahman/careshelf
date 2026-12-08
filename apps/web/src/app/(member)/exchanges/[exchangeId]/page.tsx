"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { AlertTriangle, CalendarClock, Check, CheckCircle2, Circle, Loader2, Mail, MessageCircle, Phone, Receipt, Star } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EXCHANGE_STATUS_LABELS } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage, post } from "@/lib/api";
import { areaLabel, day, dayTime, taka } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ConfirmAction, ReportDialog } from "@/components/shared/actions";
import { Pill, Section, TypeBadge, UserAvatar } from "@/components/shared/bits";

function Step({ done, label, sub, active }: { done: boolean; label: string; sub?: string; active?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <motion.div initial={false} animate={{ scale: done ? [1, 1.25, 1] : 1 }} className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full", done ? "bg-free text-white" : active ? "border-2 border-primary text-primary" : "border-2 border-muted-foreground/30")}>
        {done ? <Check className="size-3.5" /> : active ? <Circle className="size-2 fill-current" /> : null}
      </motion.div>
      <div><div className={cn("text-sm font-medium", !done && !active && "text-muted-foreground")}>{label}</div>{sub && <div className="text-xs text-muted-foreground">{sub}</div>}</div>
    </div>
  );
}

function ReviewBox({ exchangeId, otherName, onDone }: { exchangeId: string; otherName: string; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Section title={`Rate ${otherName}`} className="border-amber-400/40 bg-amber-50/40 dark:bg-amber-500/5">
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <motion.button key={i} whileHover={{ scale: 1.2 }} whileTap={{ scale: 0.9 }} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(0)} onClick={() => setRating(i)} aria-label={`${i} stars`}>
            <Star className={cn("size-8 transition", i <= (hover || rating) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30")} />
          </motion.button>
        ))}
      </div>
      <Textarea className="mt-3" placeholder="How did it go? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} />
      <Button className="mt-3 rounded-full" disabled={!rating || busy} onClick={async () => {
        setBusy(true);
        try { await post("/reviews", { exchangeId, rating, comment: comment || undefined }); toast.success("Thanks for your review!"); onDone(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
      }}>{busy && <Loader2 className="size-4 animate-spin" />} Submit review</Button>
    </Section>
  );
}

export default function ExchangePage() {
  const { exchangeId } = useParams<{ exchangeId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: e, isLoading, error } = useQuery({ queryKey: ["exchanges", exchangeId], queryFn: () => api(`/exchanges/${exchangeId}`) });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["exchanges"] });
    // A finished handover takes the item off the browse pages and adds it to both profiles' history.
    for (const key of ["listings", "listing", "stats", "member"]) qc.invalidateQueries({ queryKey: [key] });
  };
  if (isLoading) return <div className="mx-auto max-w-4xl p-8"><Skeleton className="h-96 rounded-2xl" /></div>;
  if (error || !e) return <div className="py-24 text-center text-xl font-semibold">{errorMessage(error) || "Exchange not found"}</div>;

  const isGiver = e.role === "GIVER";
  const other = isGiver ? e.receiver : e.giver;
  const myHandover = isGiver ? e.giverHandoverAt : e.receiverHandoverAt;
  const theirHandover = isGiver ? e.receiverHandoverAt : e.giverHandoverAt;
  const myReturn = e.loan && (isGiver ? e.loan.giverReturnAt : e.loan.receiverReturnAt);
  const theirReturn = e.loan && (isGiver ? e.loan.receiverReturnAt : e.loan.giverReturnAt);
  const borrow = e.type === "BORROW";
  const startChat = async () => { try { const c = await post<{ id: string }>("/chats", { listingId: e.listing.id, otherUserId: isGiver ? e.receiver.id : undefined }); router.push(`/chats/${c.id}`); } catch (err) { toast.error(errorMessage(err)); } };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex flex-wrap items-center gap-4 rounded-3xl border bg-card p-5 shadow-sm">
        <img src={e.listing.imageUrl} alt="" className="size-20 rounded-2xl object-cover" />
        <div className="flex-1">
          <div className="flex items-center gap-2"><TypeBadge type={e.type} /><Pill tone={e.overdue ? "red" : e.status === "COMPLETED" ? "green" : e.status === "DISPUTED" ? "violet" : "amber"}>{e.overdue ? "Overdue" : EXCHANGE_STATUS_LABELS[e.status as keyof typeof EXCHANGE_STATUS_LABELS]}</Pill></div>
          <Link href={`/items/${e.listing.id}`} className="mt-1 block text-xl font-bold hover:text-primary">{e.listing.title}</Link>
          <div className="text-sm text-muted-foreground">{isGiver ? "You are giving this to" : "You are receiving this from"} {other.name}{e.agreedPrice ? ` · ${taka(e.agreedPrice)}` : ""}</div>
        </div>
        {e.payment && <Button asChild variant="outline" size="sm"><Link href={`/payments/receipt/${e.payment.tranId}`}><Receipt className="size-4" /> Receipt</Link></Button>}
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Section title="Progress">
            <div className="space-y-4">
              <Step done label="Approved" sub={day(e.createdAt)} />
              {e.type === "PAID" && <Step done={!!e.payment} label="Paid (test mode)" sub={e.payment ? dayTime(e.payment.paidAt) : undefined} />}
              <Step done={!!e.giverHandoverAt} active={!e.giverHandoverAt && e.status === "AWAITING_HANDOVER"} label={`${e.giver.name.split(" ")[0]} marked handed over`} sub={e.giverHandoverAt ? dayTime(e.giverHandoverAt) : undefined} />
              <Step done={!!e.receiverHandoverAt} active={!e.receiverHandoverAt && e.status === "AWAITING_HANDOVER"} label={`${e.receiver.name.split(" ")[0]} confirmed receiving`} sub={e.receiverHandoverAt ? dayTime(e.receiverHandoverAt) : undefined} />
              {borrow && e.loan && (
                <>
                  <Step done={!!e.loan.returnedAt} active={e.status === "ON_LOAN"} label={`On loan — due ${day(e.loan.dueAt)}`} sub={e.overdue ? "Overdue!" : undefined} />
                  <Step done={!!e.loan.giverReturnAt} active={e.status === "ON_LOAN" && !e.loan.giverReturnAt} label="Lender confirmed return" />
                  <Step done={!!e.loan.receiverReturnAt} active={e.status === "ON_LOAN" && !e.loan.receiverReturnAt} label="Borrower confirmed return" />
                </>
              )}
              <Step done={e.status === "COMPLETED"} label="Completed" sub={e.completedAt ? dayTime(e.completedAt) : undefined} />
            </div>
          </Section>

          {e.status === "AWAITING_HANDOVER" && e.role !== "ADMIN" && (
            <Section className="border-primary/30 bg-primary/5">
              {myHandover ? (
                <div className="flex items-start gap-3"><CheckCircle2 className="size-6 text-free" /><div><div className="font-semibold">You confirmed. Waiting for {other.name.split(" ")[0]}.</div><p className="text-sm text-muted-foreground">If they don&apos;t respond, it completes automatically in {e.autoCompleteDays} days unless a problem is reported.</p></div></div>
              ) : (
                <div className="space-y-3">
                  <div className="font-semibold">{isGiver ? "Did you hand the item over?" : "Did you receive the item?"}</div>
                  {theirHandover && <p className="text-sm text-muted-foreground">{other.name.split(" ")[0]} already confirmed their side.</p>}
                  <div className="flex flex-wrap gap-2">
                    <ConfirmAction trigger={<Button className="rounded-full"><Check className="size-4" /> {isGiver ? "I handed it over" : "I received it"}</Button>} title={isGiver ? "Confirm handover?" : "Confirm you received it?"} onConfirm={() => post(`/exchanges/${e.id}/handover`).then(refresh)} success="Confirmed" />
                    {!e.giverHandoverAt && !e.receiverHandoverAt && e.type !== "PAID" && (
                      <ConfirmAction trigger={<Button variant="outline" className="rounded-full">Cancel exchange</Button>} title="Cancel this exchange?" description="The item goes back on the shelf and moves to the next person in the queue." destructive onConfirm={() => post(`/exchanges/${e.id}/cancel`).then(refresh)} success="Exchange cancelled" />
                    )}
                  </div>
                </div>
              )}
            </Section>
          )}

          {e.status === "ON_LOAN" && e.role !== "ADMIN" && (
            <Section className={cn(e.overdue ? "border-destructive/40 bg-destructive/5" : "border-borrow/30 bg-borrow/5")}>
              <div className="mb-3 flex items-center gap-2 font-semibold">{e.overdue ? <AlertTriangle className="size-5 text-destructive" /> : <CalendarClock className="size-5 text-borrow" />} Due back {day(e.loan.dueAt)}</div>
              {myReturn ? <p className="text-sm text-muted-foreground">You confirmed the return. Waiting for {other.name.split(" ")[0]}{theirReturn ? "" : ` (auto-completes in ${e.autoCompleteDays} days)`}.</p> : (
                <ConfirmAction trigger={<Button className="rounded-full"><Check className="size-4" /> {isGiver ? "I got it back" : "I returned it"}</Button>} title="Confirm the return?" onConfirm={() => post(`/exchanges/${e.id}/return`).then(refresh)} success="Return confirmed" />
              )}
            </Section>
          )}

          {e.status === "DISPUTED" && <Section className="border-violet-500/30 bg-violet-500/5"><div className="font-semibold">A problem was reported</div><p className="text-sm text-muted-foreground">An Admin is reviewing this exchange. It is paused until then.</p></Section>}

          {e.status === "COMPLETED" && e.role !== "ADMIN" && (e.myReview ? (
            <Section title="Your review"><div className="flex items-center gap-2">{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={cn("size-5", i <= e.myReview.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30")} />)}</div>{e.myReview.comment && <p className="mt-2 text-sm">{e.myReview.comment}</p>}</Section>
          ) : <ReviewBox exchangeId={e.id} otherName={other.name.split(" ")[0]} onDone={refresh} />)}
        </div>

        <div className="space-y-4">
          <Section title={isGiver ? "Receiver" : e.role === "ADMIN" ? "People" : "Giver"}>
            <Link href={`/members/${other.id}`} className="flex items-center gap-3"><UserAvatar name={other.name} src={other.avatarUrl} className="size-12" /><div><div className="font-semibold">{other.name}</div><div className="text-xs text-muted-foreground">{areaLabel(other.area)}</div></div></Link>
            <div className="mt-4 space-y-2 rounded-xl bg-muted/50 p-3 text-sm">
              <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Contact (visible after approval)</div>
              <div className="flex items-center gap-2"><Phone className="size-4 text-primary" />{other.phone ?? <span className="text-muted-foreground">No phone added</span>}</div>
              <div className="flex items-center gap-2"><Mail className="size-4 text-primary" />{other.email}</div>
            </div>
            {e.role !== "ADMIN" && <Button variant="secondary" className="mt-3 w-full" onClick={startChat}><MessageCircle className="size-4" /> Message</Button>}
          </Section>
          {e.request?.message && <Section title={isGiver ? "Their note" : "Your note"}><p className="text-sm text-muted-foreground">“{e.request.message}”</p></Section>}
          {e.listing.returnTerms && <Section title="Return expectations"><p className="text-sm text-muted-foreground">{e.listing.returnTerms}</p></Section>}
          {e.role !== "ADMIN" && ["AWAITING_HANDOVER", "ON_LOAN"].includes(e.status) && <ReportDialog targetType="EXCHANGE" targetId={e.id} label="Report a problem" className="w-full" />}
        </div>
      </div>
    </div>
  );
}
