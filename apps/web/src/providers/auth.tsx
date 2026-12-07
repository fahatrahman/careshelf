"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { api, post } from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";

export interface Me {
  id: string;
  email: string;
  name: string;
  role: "MEMBER" | "ADMIN";
  status: "ACTIVE" | "SUSPENDED" | "DELETED";
  area: string;
  avatarUrl: string | null;
  emailVerified: boolean;
}

export function useMe() {
  const q = useQuery({
    queryKey: ["me"],
    queryFn: () => api<{ user: Me | null }>("/auth/me").then((r) => r.user),
    staleTime: 60_000,
  });
  return { me: q.data ?? null, loading: q.isLoading };
}

export function useSignOut() {
  const qc = useQueryClient();
  const router = useRouter();
  return async () => {
    await post("/auth/sign-out");
    qc.clear();
    router.push("/");
    router.refresh();
  };
}

/** Client-side gate for member and admin pages. The API enforces the real permissions. */
export function RequireAuth({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { me, loading } = useMe();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (loading) return;
    if (!me) router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
    else if (admin && me.role !== "ADMIN") router.replace("/dashboard");
  }, [me, loading, admin, router, pathname]);
  if (loading || !me || (admin && me.role !== "ADMIN"))
    return (
      <div className="mx-auto w-full max-w-6xl space-y-4 p-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  return <>{children}</>;
}
