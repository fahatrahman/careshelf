"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { AREAS } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage, post } from "@/lib/api";
import { areaLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/shared/bits";
import { AuthShell } from "@/features/authentication/auth-shell";

/** Last step for a new member who chose "Continue with Google": pick an area, then the account is created. */
export default function GoogleSignUpPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const pending = useQuery({ queryKey: ["google-pending"], queryFn: () => api<{ email: string; name: string; picture: string | null }>("/auth/google/pending"), retry: false });
  const [area, setArea] = useState<string>("DHAKA");
  const [busy, setBusy] = useState(false);

  return (
    <AuthShell title="Almost there" subtitle="Choose your area to finish joining CareShelf.">
      {pending.isLoading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : pending.error || !pending.data ? (
        <div className="space-y-4">
          <p className="text-muted-foreground">{errorMessage(pending.error)}</p>
          <Button asChild className="rounded-full"><Link href="/sign-up">Back to sign up</Link></Button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center gap-3 rounded-2xl border bg-card p-4">
            <UserAvatar name={pending.data.name} src={pending.data.picture} className="size-12" />
            <div className="min-w-0"><div className="font-semibold">{pending.data.name}</div><div className="truncate text-sm text-muted-foreground">{pending.data.email}</div></div>
          </div>
          <div className="space-y-2">
            <div className="text-sm font-medium">Your area</div>
            <div className="grid grid-cols-3 gap-2">
              {AREAS.map((a) => (
                <motion.button
                  key={a}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setArea(a)}
                  className={cn("flex flex-col items-center gap-1 rounded-xl border p-3 text-sm transition", area === a ? "border-primary bg-primary/10 font-semibold text-primary" : "hover:bg-muted")}
                >
                  <MapPin className="size-4" />{areaLabel(a)}
                </motion.button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Neighbours see your area, never your address.</p>
          </div>
          <Button
            className="h-11 w-full rounded-full"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await post<{ user: any; next: string }>("/auth/google/complete", { area });
                qc.setQueryData(["me"], r.user);
                await qc.invalidateQueries();
                toast.success(`Welcome to CareShelf, ${r.user.name.split(" ")[0]}!`);
                router.replace(r.next);
              } catch (e) { toast.error(errorMessage(e)); setBusy(false); }
            }}
          >
            {busy && <Loader2 className="size-4 animate-spin" />} Create my account
          </Button>
        </div>
      )}
    </AuthShell>
  );
}
