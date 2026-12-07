"use client";
import { Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { AREAS, CATEGORIES, CONDITIONS, MAX_BORROW_DAYS, createListingSchema } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, patch, post } from "@/lib/api";
import { areaLabel, categoryLabel, conditionLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMe } from "@/providers/auth";
import { ImageUploader } from "@/components/shared/actions";
import { TYPE_META } from "@/components/shared/bits";

type Values = { type: string; title: string; description: string; category: string; condition: string; area: string; price: string; maxBorrowDays: string; returnTerms: string; imageUrls: string[] };

export function ListingForm({ initial, id, onSaved }: { initial?: Partial<Values> & { images?: { url: string }[] }; id?: string; onSaved: (id: string) => void }) {
  const { me } = useMe();
  const [v, setV] = useState<Values>({
    type: initial?.type ?? "FREE", title: initial?.title ?? "", description: initial?.description ?? "",
    category: initial?.category ?? "OTHER", condition: initial?.condition ?? "GOOD", area: initial?.area ?? me?.area ?? "DHAKA",
    price: initial?.price != null ? String(initial.price) : "", maxBorrowDays: initial?.maxBorrowDays != null ? String(initial.maxBorrowDays) : "",
    returnTerms: initial?.returnTerms ?? "", imageUrls: initial?.images?.map((i) => i.url) ?? [],
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Values>(k: K) => (val: Values[K]) => setV((s) => ({ ...s, [k]: val }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      ...v,
      price: v.type === "PAID" ? Number(v.price) || undefined : null,
      maxBorrowDays: v.type === "BORROW" ? Number(v.maxBorrowDays) || undefined : null,
      returnTerms: v.type === "BORROW" ? v.returnTerms || null : null,
    };
    const parsed = createListingSchema.safeParse(payload);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      toast.error(parsed.error.issues[0]?.message ?? "Please check the form");
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      if (id) {
        const { type, ...rest } = payload;
        await patch(`/listings/${id}`, rest);
        toast.success("Changes saved");
        onSaved(id);
      } else {
        const res = await post<{ id: string }>("/listings", payload);
        toast.success("Your item is live! 🎉");
        onSaved(res.id);
      }
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  }

  const err = (k: string) => errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>;

  return (
    <form onSubmit={submit} className="space-y-6">
      {!id && (
        <div className="grid grid-cols-3 gap-3">
          {(["FREE", "PAID", "BORROW"] as const).map((t) => {
            const m = TYPE_META[t];
            const active = v.type === t;
            return (
              <motion.button type="button" key={t} whileTap={{ scale: 0.97 }} onClick={() => set("type")(t)}
                className={cn("relative rounded-2xl border-2 p-4 text-left transition", active ? "border-primary bg-primary/5 shadow-md" : "border-border bg-card hover:border-primary/40")}>
                <span className={cn("grid size-9 place-items-center rounded-xl text-white", m.bg)}><m.icon className="size-4.5" /></span>
                <div className="mt-2 font-semibold">{t === "FREE" ? "Give away" : t === "PAID" ? "Sell" : "Lend"}</div>
                <div className="text-xs text-muted-foreground">{m.blurb}</div>
              </motion.button>
            );
          })}
        </div>
      )}

      <div className="space-y-5 rounded-2xl border bg-card p-6 shadow-sm">
        <div className="space-y-2"><Label>Photos <span className="text-muted-foreground">(up to 5, first is the cover)</span></Label><ImageUploader value={v.imageUrls} onChange={set("imageUrls")} />{err("imageUrls")}</div>
        <div className="space-y-2"><Label>Title</Label><Input value={v.title} onChange={(e) => set("title")(e.target.value)} placeholder="e.g. HSC Physics book set" maxLength={100} />{err("title")}</div>
        <div className="space-y-2"><Label>Description</Label><Textarea value={v.description} onChange={(e) => set("description")(e.target.value)} placeholder="Condition, size, pickup details…" className="min-h-28" maxLength={2000} />{err("description")}</div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2"><Label>Category</Label><Select value={v.category} onValueChange={set("category")}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{categoryLabel(c)}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label>Condition</Label><Select value={v.condition} onValueChange={set("condition")}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{CONDITIONS.map((c) => <SelectItem key={c} value={c}>{conditionLabel(c)}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label>Area</Label><Select value={v.area} onValueChange={set("area")}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{AREAS.map((a) => <SelectItem key={a} value={a}>{areaLabel(a)}</SelectItem>)}</SelectContent></Select></div>
        </div>
        {v.type === "PAID" && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="space-y-2">
            <Label>Price (৳)</Label>
            <Input inputMode="numeric" value={v.price} onChange={(e) => set("price")(e.target.value.replace(/\D/g, ""))} placeholder="1500" />
            {err("price")}
            <p className="text-xs text-muted-foreground">You can adjust it later after negotiating in chat, until the buyer pays.</p>
          </motion.div>
        )}
        {v.type === "BORROW" && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <div className="space-y-2"><Label>Max days</Label><Input inputMode="numeric" value={v.maxBorrowDays} onChange={(e) => set("maxBorrowDays")(e.target.value.replace(/\D/g, ""))} placeholder={`1–${MAX_BORROW_DAYS}`} />{err("maxBorrowDays")}</div>
            <div className="space-y-2"><Label>Return expectations</Label><Input value={v.returnTerms} onChange={(e) => set("returnTerms")(e.target.value)} placeholder="e.g. Return clean and charged" maxLength={500} /></div>
          </motion.div>
        )}
      </div>
      <Button type="submit" size="lg" className="h-12 w-full rounded-full text-base" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} {id ? "Save changes" : "Publish item"}</Button>
    </form>
  );
}
