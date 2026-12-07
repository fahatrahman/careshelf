"use client";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { ListingForm } from "@/features/listings/listing-form";
import { PageHeader } from "@/components/shared/bits";

export default function EditListingPage() {
  const { listingId } = useParams<{ listingId: string }>();
  const router = useRouter();
  const { data, isLoading } = useQuery({ queryKey: ["listing", listingId, "edit"], queryFn: () => api(`/listings/${listingId}`) });
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <PageHeader eyebrow="Edit item" title={data?.title ?? "Edit item"} />
      {isLoading || !data ? <Skeleton className="h-96 rounded-2xl" /> : <ListingForm id={listingId} initial={data} onSaved={(id) => router.push(`/items/${id}`)} />}
    </div>
  );
}
