"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Loader2, ShieldCheck } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errorMessage, post } from "@/lib/api";
import { taka } from "@/lib/format";

/** Stand-in checkout used only when SSLCommerz sandbox keys are not configured. */
function MockCheckout() {
  const tran = useSearchParams().get("tran") ?? "";
  const router = useRouter();
  const qc = useQueryClient();
  const { data: p } = useQuery({ queryKey: ["payments", tran], queryFn: () => api(`/payments/receipt/${tran}`), enabled: !!tran });
  const [busy, setBusy] = useState<string | null>(null);
  const finish = async (outcome: "success" | "fail" | "cancel") => {
    setBusy(outcome);
    try { await post("/payments/mock/complete", { tranId: tran, outcome }); await qc.invalidateQueries(); router.replace(`/payments/receipt/${tran}`); } catch (e) { toast.error(errorMessage(e)); setBusy(null); }
  };
  return (
    <div className="mx-auto max-w-sm px-4 py-12">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="overflow-hidden rounded-3xl border bg-card shadow-xl">
        <div className="bg-[#E2136E] p-6 text-white">
          <div className="text-xs font-semibold tracking-widest uppercase opacity-80">Test checkout</div>
          <div className="mt-1 text-2xl font-bold">bKash</div>
          <div className="mt-4 text-sm opacity-90">{p?.listing.title ?? "…"}</div>
          <div className="text-4xl font-extrabold">{p ? taka(p.amount) : "…"}</div>
        </div>
        <div className="space-y-3 p-6">
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck className="size-4 text-free" /> Sandbox mode — no real money. Choose an outcome:</p>
          <Button className="h-11 w-full bg-[#E2136E] hover:bg-[#c50f5f]" disabled={!!busy} onClick={() => finish("success")}>{busy === "success" && <Loader2 className="size-4 animate-spin" />} Pay successfully</Button>
          <Button variant="outline" className="w-full" disabled={!!busy} onClick={() => finish("fail")}>Simulate failure</Button>
          <Button variant="ghost" className="w-full" disabled={!!busy} onClick={() => finish("cancel")}>Cancel</Button>
        </div>
      </motion.div>
    </div>
  );
}

export default function MockPage() {
  return <Suspense><MockCheckout /></Suspense>;
}
