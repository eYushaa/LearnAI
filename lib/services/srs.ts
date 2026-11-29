import type { ReviewGrade, VocabStatus, VocabularyItem } from "@/lib/types";

/**
 * Simplified SM-2 spaced repetition scheduler.
 *
 * Grades:
 *  - 0 (Again): lapse; repetitions reset to 0, interval reset to 0.5 day (12 hours),
 *    ease factor decreases by 0.20 (min 1.3).
 *  - 1 (Hard): modest interval growth (1 day on first pass, otherwise interval * 1.2),
 *    ease factor decreases by 0.15.
 *  - 2 (Good): standard progression: 1d -> 6d -> interval * easeFactor.
 *  - 3 (Easy): faster progression: 3d -> 8d -> interval * easeFactor * 1.3,
 *    ease factor increases by 0.10.
 *
 * Status transitions:
 *  - mastered: repetitions >= 3 && intervalDays >= 21
 *  - review:   repetitions >= 2
 *  - learning: everything else once reviewed at least once (or after a lapse)
 */
export function scheduleReview(
  item: Pick<VocabularyItem, "easeFactor" | "intervalDays" | "repetitions" | "lapses" | "status">,
  grade: ReviewGrade,
  now = new Date(),
): Pick<VocabularyItem, "status" | "easeFactor" | "intervalDays" | "repetitions" | "lapses" | "dueAt" | "lastReviewedAt"> {
  let ease = item.easeFactor || 2.5;
  let interval = item.intervalDays || 0;
  let reps = item.repetitions || 0;
  let lapses = item.lapses || 0;

  if (grade === 0) {
    reps = 0;
    lapses += 1;
    interval = 0.5;
    ease = Math.max(1.3, ease - 0.2);
  } else {
    if (grade === 1) {
      interval = reps === 0 ? 1 : Math.max(1, Math.round(interval * 1.2 * 10) / 10);
      ease = Math.max(1.3, ease - 0.15);
    } else if (grade === 2) {
      if (reps === 0) interval = 1;
      else if (reps === 1) interval = 6;
      else interval = Math.round(interval * ease);
    } else {
      // grade === 3 (Easy)
      if (reps === 0) interval = 3;
      else if (reps === 1) interval = 8;
      else interval = Math.round(interval * ease * 1.3);
      ease = Math.min(3.0, ease + 0.1);
    }
    reps += 1;
  }

  let status: VocabStatus = "learning";
  if (reps >= 3 && interval >= 21) status = "mastered";
  else if (reps >= 2) status = "review";

  const due = new Date(now.getTime() + interval * 86_400_000);
  return {
    status,
    easeFactor: Math.round(ease * 100) / 100,
    intervalDays: Math.round(interval * 10) / 10,
    repetitions: reps,
    lapses,
    dueAt: due.toISOString(),
    lastReviewedAt: now.toISOString(),
  };
}
