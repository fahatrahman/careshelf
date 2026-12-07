"use client";
import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dayTime, payTone, taka } from "@/lib/format";
import { PageHeader, Pill } from "@/components/shared/bits";
import { ListFrame, Pager, Toolbar, useAdminList } from "@/features/admin/kit";

export default function AdminPayments() {
  const l = useAdminList("/admin/payments");
  const d = l.query.data;
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Payments" description="SSLCommerz sandbox transactions (bKash). No real money is processed." />
      <Toolbar status={l.status} setStatus={l.setStatus} statuses={[["", "All"], ["PAID", "Paid"], ["INITIATED", "Initiated"], ["FAILED", "Failed"], ["CANCELLED", "Cancelled"]]} />
      <ListFrame loading={l.query.isLoading} empty={!d?.items.length}>
        <Table>
          <TableHeader><TableRow><TableHead>Transaction</TableHead><TableHead>Item</TableHead><TableHead>Buyer → Seller</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead><TableHead>Date</TableHead></TableRow></TableHeader>
          <TableBody>
            {d?.items.map((p: any) => (
              <TableRow key={p.id}>
                <TableCell className="font-mono text-xs">{p.tranId}</TableCell>
                <TableCell><Link href={`/items/${p.listing.id}`} className="hover:text-primary">{p.listing.title}</Link></TableCell>
                <TableCell>{p.buyer.name} → {p.seller.name}</TableCell>
                <TableCell className="font-semibold">{taka(p.amount)}</TableCell>
                <TableCell><Pill tone={payTone(p.status)}>{p.status.toLowerCase()}</Pill></TableCell>
                <TableCell className="text-muted-foreground">{dayTime(p.createdAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListFrame>
      <Pager data={d} page={l.page} setPage={l.setPage} />
    </div>
  );
}
