import { ListingFeed } from "@/features/listings/listing-feed";

export const metadata = { title: "Borrow items" };

export default function Page() {
  return <ListingFeed type="BORROW" />;
}
