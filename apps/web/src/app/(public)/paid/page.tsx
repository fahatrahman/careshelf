import { ListingFeed } from "@/features/listings/listing-feed";

export const metadata = { title: "Paid items" };

export default function Page() {
  return <ListingFeed type="PAID" />;
}
