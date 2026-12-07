import { ListingFeed } from "@/features/listings/listing-feed";

export const metadata = { title: "Free items" };

export default function Page() {
  return <ListingFeed type="FREE" />;
}
