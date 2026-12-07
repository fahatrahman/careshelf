import { RequireAuth } from "@/providers/auth";

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}
