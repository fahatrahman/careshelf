"use client";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

/** Google's "G" mark, drawn inline so no image request is needed. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** "Continue with Google", plus an "or" divider. Hidden when the site has no Google keys. */
export function GoogleSignIn({ next }: { next?: string | null }) {
  const { data } = useQuery({ queryKey: ["auth-providers"], queryFn: () => api<{ google: boolean }>("/auth/providers"), staleTime: 300_000 });
  const [busy, setBusy] = useState(false);
  if (!data?.google) return null;
  const href = `/api/auth/google${next && next.startsWith("/") ? `?next=${encodeURIComponent(next)}` : ""}`;
  return (
    <div className="space-y-4">
      <Button asChild variant="outline" className="h-11 w-full rounded-full bg-background font-medium">
        <a
          href={href}
          aria-disabled={busy}
          className={busy ? "pointer-events-none opacity-70" : undefined}
          onClick={(e) => { if (busy) e.preventDefault(); else setBusy(true); }}
        >{busy ? <Loader2 className="size-4 animate-spin" /> : <GoogleMark />} Continue with Google</a>
      </Button>
      <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or use your email<span className="h-px flex-1 bg-border" /></div>
    </div>
  );
}

export const GOOGLE_ERRORS: Record<string, string> = {
  google_cancelled: "Google sign-in was cancelled.",
  google_failed: "Google sign-in didn't work. Please try again.",
  google_unverified: "Your Google email isn't verified, so it can't be used here.",
  google_off: "Google sign-in isn't set up on this site yet.",
  suspended: "Your account is suspended. Please contact the CareShelf team.",
};

/** Plain-language hint for each reason code the server adds to a failed Google sign-in. */
const GOOGLE_REASONS: Record<string, string> = {
  expired: "The sign-in took longer than 10 minutes or cookies are blocked. Please try again.",
  state: "The sign-in was started in another tab or window. Please try again from this page.",
  exchange: "Google didn't accept the sign-in. Please try again.",
  account: "We couldn't open your account. Please try again.",
  google: "Google reported a problem. Please try again.",
};

export function googleErrorText(error: string | null, reason: string | null) {
  if (!error || !GOOGLE_ERRORS[error]) return null;
  if (error !== "google_failed" || !reason) return { title: GOOGLE_ERRORS[error] };
  return { title: "Google sign-in didn't work.", description: `${GOOGLE_REASONS[reason] ?? GOOGLE_REASONS[reason.split("-")[0]] ?? "Please try again."} (code: ${reason})` };
}
