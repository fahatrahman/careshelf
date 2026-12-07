"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ListingFeed } from "@/features/listings/listing-feed";

function SearchInner() {
  const params = useSearchParams();
  return <ListingFeed initialQuery={params.get("q") ?? ""} />;
}

export default function SearchPage() {
  return <Suspense><SearchInner /></Suspense>;
}
