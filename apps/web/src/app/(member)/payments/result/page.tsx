"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Suspense, useEffect } from "react";
import { api } from "@/lib/api";

function Result() {
  const tran = useSearchParams().get("tran") ?? "";
  const router = useRouter();
  const { data } = useQuery({ queryKey: ["payments", tran], queryFn: () => api(`/payments/receipt/${tran}`), enabled: !!tran });
  useEffect(() => { if (data) router.replace(`/payments/receipt/${tran}`); }, [data, tran, router]);
  return <div className="grid min-h-[50vh] place-items-center"><div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="animate-spin" /> Checking your payment…</div></div>;
}

export default function PaymentResultPage() {
  return <Suspense><Result /></Suspense>;
}
