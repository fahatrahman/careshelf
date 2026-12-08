import Link from "next/link";
import { Logo } from "@/components/shared/bits";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t bg-card/40">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-4">
        <div className="space-y-3 md:col-span-2">
          <Logo />
          <p className="max-w-sm text-sm text-muted-foreground">
            A community shelf for Dhaka, Gazipur and Narayanganj. Give, sell, lend and ask — neighbour to neighbour.
          </p>
          <p className="text-xs text-muted-foreground">Payments run in SSLCommerz sandbox mode (test money only). No fees, ever.</p>
        </div>
        <div className="space-y-2 text-sm">
          <div className="font-semibold">Explore</div>
          <Link className="block text-muted-foreground hover:text-foreground" href="/free">Free items</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href="/paid">Paid items</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href="/borrow">Borrow</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href="/wanted">Wanted</Link>
        </div>
        <div className="space-y-2 text-sm">
          <div className="font-semibold">Account</div>
          <Link className="block text-muted-foreground hover:text-foreground" href="/dashboard">Dashboard</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href="/listings/new">Share an item</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href="/wanted/new">Post a request</Link>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t py-4 text-center text-xs text-muted-foreground">
        <span>© {new Date().getFullYear()} CareShelf · CSE495 Group 4 prototype</span>
        <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
        <Link href="/terms" className="hover:text-foreground">Terms</Link>
        <a href="https://unsplash.com" target="_blank" rel="noreferrer" className="hover:text-foreground">Product photos: Unsplash</a>
      </div>
    </footer>
  );
}
