"use client";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AREAS, CATEGORIES, WANTED_TYPES } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, patch, post } from "@/lib/api";
import { areaLabel, categoryLabel } from "@/lib/format";
import { useMe } from "@/providers/auth";

export function WantedForm({ initial, id, onSaved }: { initial?: any; id?: string; onSaved: (id: string) => void }) {
  const { me } = useMe();
  const [v, setV] = useState({
    title: initial?.title ?? "", description: initial?.description ?? "", category: initial?.category ?? "OTHER",
    area: initial?.area ?? me?.area ?? "DHAKA", desiredType: initial?.desiredType ?? "ANY",
  });
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (val: string) => setV((s) => ({ ...s, [k]: val }));
  return (
    <form
      className="space-y-5 rounded-2xl border bg-card p-6 shadow-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const res = id ? (await patch(`/wanted/${id}`, v), { id }) : await post<{ id: string }>("/wanted", v);
          toast.success(id ? "Post updated" : "Your request is live");
          onSaved(res.id);
        } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
      }}
    >
      <div className="space-y-2"><Label>What do you need?</Label><Input value={v.title} onChange={(e) => set("title")(e.target.value)} placeholder="e.g. A study table for my daughter" required minLength={3} maxLength={100} /></div>
      <div className="space-y-2"><Label>Details</Label><Textarea value={v.description} onChange={(e) => set("description")(e.target.value)} placeholder="Size, condition, when you need it…" required minLength={10} className="min-h-28" /></div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2"><Label>Category</Label><Select value={v.category} onValueChange={set("category")}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{categoryLabel(c)}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label>Area</Label><Select value={v.area} onValueChange={set("area")}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{AREAS.map((a) => <SelectItem key={a} value={a}>{areaLabel(a)}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label>Hoping for</Label><Select value={v.desiredType} onValueChange={set("desiredType")}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{WANTED_TYPES.map((t) => <SelectItem key={t} value={t}>{t === "ANY" ? "Anything" : t === "FREE" ? "Free" : t === "PAID" ? "To buy" : "To borrow"}</SelectItem>)}</SelectContent></Select></div>
      </div>
      <p className="text-xs text-muted-foreground">Posts close automatically after 30 days without activity.</p>
      <Button type="submit" className="w-full rounded-full" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} {id ? "Save changes" : "Post request"}</Button>
    </form>
  );
}
