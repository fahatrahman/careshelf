"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Receipt } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { dayTime, payTone, taka } from "@/lib/format";
import { EmptyState, PageHeader, Pill } from "@/components/shared/bits";



export default function PaymentsPage() {
  const { data, isLoading } = useQuery({ queryKey: ["payments", "mine"], queryFn: () => api<any[]>("/payments/mine") });
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <PageHeader eyebrow="Payments" title="Payment history" description="All payments are SSLCommerz sandbox test transactions — no real money moves." />
      {isLoading ? <Skeleton className="h-64 rounded-2xl" /> : !data?.length ? <EmptyState icon={Receipt} title="No payments yet" /> : (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <Table>
            <TableHeader><TableRow><TableHead>Item</TableHead><TableHead>Role</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead><TableHead>Date</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.listing.title}</TableCell>
                  <TableCell>{p.role === "BUYER" ? `Paid to ${p.seller.name}` : `From ${p.buyer.name}`}</TableCell>
                  <TableCell className="font-semibold">{taka(p.amount)}</TableCell>
                  <TableCell><Pill tone={payTone(p.status)}>{p.status.toLowerCase()}</Pill></TableCell>
                  <TableCell className="text-muted-foreground">{dayTime(p.createdAt)}</TableCell>
                  <TableCell><Link href={`/payments/receipt/${p.tranId}`} className="text-sm font-medium text-primary hover:underline">Receipt</Link></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
