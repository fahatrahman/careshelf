import { formatDistanceToNowStrict, format } from "date-fns";
import {
  AREA_LABELS, CATEGORY_LABELS, CONDITION_LABELS, LISTING_TYPE_LABELS,
  type Area, type Category, type Condition, type ListingType,
} from "@careshelf/contracts";

export const taka = (n?: number | null) => (n == null ? "" : `৳${n.toLocaleString("en-IN")}`);
export const ago = (d: string | Date) => formatDistanceToNowStrict(new Date(d), { addSuffix: true });
export const day = (d: string | Date) => format(new Date(d), "d MMM yyyy");
export const dayTime = (d: string | Date) => format(new Date(d), "d MMM, h:mm a");
export const areaLabel = (a: string) => AREA_LABELS[a as Area] ?? a;
export const categoryLabel = (c: string) => CATEGORY_LABELS[c as Category] ?? c;
export const conditionLabel = (c: string) => CONDITION_LABELS[c as Condition] ?? c;
export const typeLabel = (t: string) => LISTING_TYPE_LABELS[t as ListingType] ?? t;
export const initials = (name?: string) =>
  (name ?? "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");

export function timeLeft(until: string | Date) {
  const ms = new Date(until).getTime() - Date.now();
  if (ms <= 0) return "expired";
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}
export const payTone = (s: string) => (s === "PAID" ? "green" : s === "FAILED" ? "red" : s === "CANCELLED" ? "gray" : "amber");
