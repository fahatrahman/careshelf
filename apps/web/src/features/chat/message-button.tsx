"use client";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, MessageCircle } from "lucide-react";
import { motion } from "motion/react";
import { useState, type ComponentProps } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { errorMessage, post } from "@/lib/api";
import { useMe } from "@/providers/auth";

/**
 * Opens (or reuses) a private chat, about an item when `listingId` is given, otherwise directly with the member.
 * Signed-out visitors are sent to sign in and brought back here.
 */
export function MessageButton({
  listingId, otherUserId, label = "Message", ...props
}: { listingId?: string; otherUserId?: string; label?: string } & Omit<ComponentProps<typeof Button>, "onClick">) {
  const router = useRouter();
  const path = usePathname();
  const { me } = useMe();
  const [busy, setBusy] = useState(false);

  async function open(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!me) return router.push(`/sign-in?next=${encodeURIComponent(path)}`);
    if (!me.emailVerified) {
      toast.error("Verify your email to send messages.", { action: { label: "Verify", onClick: () => router.push("/verify-email") } });
      return;
    }
    setBusy(true);
    try {
      const c = await post<{ id: string }>("/chats", listingId ? { listingId } : { otherUserId });
      router.push(`/chats/${c.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <motion.span whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} className="inline-flex">
      <Button {...props} onClick={open} disabled={busy || props.disabled}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <MessageCircle className="size-4" />} {label}
      </Button>
    </motion.span>
  );
}
