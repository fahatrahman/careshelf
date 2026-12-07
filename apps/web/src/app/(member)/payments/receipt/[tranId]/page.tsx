"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { CheckCircle2, Loader2, Printer, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { dayTime, taka } from "@/lib/format";
import { Logo } from "@/components/shared/bits";

export default function ReceiptPage() {
  const { tranId } = useParams<{ tranId: string }>();
  const { data: p, isLoading } = useQuery({ queryKey: ["payments", tranId], queryFn: () => api(`/payments/receipt/${tranId}`), refetchInterval: (q) => (q.state.data?.status === "INITIATED" ? 2000 : false) });
  if (isLoading || !p) return <div className="mx-auto max-w-lg p-8"><Skeleton className="h-96 rounded-2xl" /></div>;
  const ok = p.status === "PAID";
  const rows = [
    ["Item", p.listing.title], ["Amount", taka(p.amount)], ["Buyer", p.buyer.name], ["Seller", p.seller.name],
    ["Transaction ID", p.tranId], ["Gateway", p.mode === "mock" ? "Demo checkout (no keys set)" : "SSLCommerz sandbox"], ["Method", p.cardType ?? "bKash"], ["Bank transaction", p.bankTranId ?? "—"],
    ["Date", dayTime(p.paidAt ?? p.createdAt)], ["Status", p.status],
  ];
  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-3xl border bg-card shadow-lg print:shadow-none">
        <div className="bg-gradient-to-r from-amber-400/20 to-amber-500/10 py-1.5 text-center text-xs font-semibold text-amber-800 dark:text-amber-200">TEST PAYMENT — SANDBOX — NO REAL MONEY</div>
        <div className="p-6">
          <div className="flex items-center justify-between"><Logo /><span className="text-xs text-muted-foreground">Receipt</span></div>
          <div className="my-6 text-center">
            {ok ? <CheckCircle2 className="mx-auto size-14 text-free" /> : p.status === "INITIATED" ? <Loader2 className="mx-auto size-14 animate-spin text-muted-foreground" /> : <XCircle className="mx-auto size-14 text-destructive" />}
            <div className="mt-2 text-3xl font-extrabold">{taka(p.amount)}</div>
            <div className="text-sm text-muted-foreground">{ok ? "Payment successful" : p.status === "INITIATED" ? "Waiting for the gateway…" : `Payment ${p.status.toLowerCase()}`}</div>
          </div>
          <dl className="divide-y rounded-xl border text-sm">
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium break-all">{v}</dd></div>)}
          </dl>
          {p.failReason && <p className="mt-3 text-sm text-destructive">{p.failReason}</p>}
          <div className="mt-6 flex gap-2 print:hidden">
            <Button variant="outline" className="flex-1" onClick={() => window.print()}><Printer className="size-4" /> Print</Button>
            {p.exchangeId && <Button asChild className="flex-1"><Link href={`/exchanges/${p.exchangeId}`}>Go to exchange</Link></Button>}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
