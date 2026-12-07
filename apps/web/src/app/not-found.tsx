import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <div className="text-7xl font-black text-primary/20">404</div>
      <h1 className="mt-2 text-2xl font-bold">This shelf is empty</h1>
      <p className="mt-2 text-muted-foreground">The page you are looking for does not exist or was removed.</p>
      <Button asChild className="mt-6 rounded-full"><Link href="/">Back home</Link></Button>
    </div>
  );
}
