import type { UserStreak } from "@/lib/types";

export function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
}

/** Pure streak transition used by both DB stores and unit tests. */
export function nextStreak(prev: Pick<UserStreak, "current" | "longest" | "lastActiveDay">, today: string) {
  if (prev.lastActiveDay === today) return { ...prev };
  const gap = prev.lastActiveDay ? dayDiff(today, prev.lastActiveDay) : Infinity;
  const current = gap === 1 ? prev.current + 1 : 1;
  return { current, longest: Math.max(prev.longest, current), lastActiveDay: today };
}
