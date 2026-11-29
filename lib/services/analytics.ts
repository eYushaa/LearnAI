import "server-only";
import type { Db } from "@/lib/auth/session";
import { getActivePath, getNodes, getProgress } from "@/lib/db/curriculum";
import { listAttempts, listRecentExerciseAnswers } from "@/lib/db/lessons";
import { countVocabularyStats } from "@/lib/db/vocabulary";
import { getStreak, listActivity, totalStudyMinutes, utcDay } from "@/lib/db/activity";
import { getProfile } from "@/lib/db/profile";
import { computeNodeStates } from "./progression";
import type { CefrLevel, LessonAttempt, Skill, VocabStatus } from "@/lib/types";

export interface SkillStat {
  skill: Skill;
  total: number;
  correct: number;
  accuracy: number;
}

export interface DailyActivityPoint {
  day: string;
  minutes: number;
  sessions: number;
}

export interface AnalyticsOverview {
  curriculumPercent: number;
  completedLessons: number;
  totalLessons: number;
  currentLevel: CefrLevel;
  streakCurrent: number;
  streakLongest: number;
  totalMinutes: number;
  todayMinutes: number;
  vocabTotal: number;
  vocabDue: number;
  vocabByStatus: Record<VocabStatus, number>;
  exerciseAccuracy: number | null;
  totalExercisesAnswered: number;
  skillStats: SkillStat[];
  strongestSkills: SkillStat[];
  weakestSkills: SkillStat[];
  recentAttempts: (LessonAttempt & { nodeTitle: string })[];
  dailySeries: DailyActivityPoint[];
}

export async function getAnalyticsOverview(db: Db, days = 14): Promise<AnalyticsOverview> {
  const [profile, path, streak, totalMinutes, vocabStats, attempts, answers] = await Promise.all([
    getProfile(db),
    getActivePath(db),
    getStreak(db),
    totalStudyMinutes(db),
    countVocabularyStats(db),
    listAttempts(db, { limit: 20 }),
    listRecentExerciseAnswers(db, 300),
  ]);

  let nodes = [] as Awaited<ReturnType<typeof getNodes>>;
  let summary = {
    percent: 0,
    completedNodes: 0,
    totalNodes: 0,
    currentLevel: (profile.currentLevel ?? "A1") as CefrLevel,
  };
  if (path) {
    nodes = await getNodes(db, path.id);
    const progress = await getProgress(
      db,
      nodes.map((n) => n.id),
    );
    const computed = computeNodeStates(nodes, progress, path.startingLevel);
    summary = computed.summary;
  }
  const nodeTitleMap = new Map(nodes.map((n) => [n.id, n.title]));

  // Compute daily series for the last `days` UTC days.
  const today = new Date();
  const since = new Date(today.getTime() - (days - 1) * 86_400_000);
  const sinceDay = utcDay(since);
  const activity = await listActivity(db, { sinceDay, limit: 1000 });

  const byDay = new Map<string, { minutes: number; sessions: number }>();
  for (let i = days - 1; i >= 0; i--) {
    const d = utcDay(new Date(today.getTime() - i * 86_400_000));
    byDay.set(d, { minutes: 0, sessions: 0 });
  }
  for (const a of activity) {
    const slot = byDay.get(a.day);
    if (slot) {
      slot.minutes += a.minutes;
      slot.sessions += 1;
    }
  }
  const dailySeries: DailyActivityPoint[] = Array.from(byDay.entries()).map(([day, v]) => ({
    day,
    minutes: Math.round(v.minutes),
    sessions: v.sessions,
  }));
  const todayMinutes = byDay.get(utcDay(today))?.minutes ?? 0;

  // Compute per-skill accuracy strictly from recorded exercise_answers.
  const skillAcc = new Map<Skill, { total: number; correct: number }>();
  let totalAnswered = 0;
  let totalCorrect = 0;
  for (const ans of answers) {
    totalAnswered += 1;
    if (ans.isCorrect) totalCorrect += 1;
    const prev = skillAcc.get(ans.skill) ?? { total: 0, correct: 0 };
    prev.total += 1;
    if (ans.isCorrect) prev.correct += 1;
    skillAcc.set(ans.skill, prev);
  }

  const skillStats: SkillStat[] = Array.from(skillAcc.entries()).map(([skill, v]) => ({
    skill,
    total: v.total,
    correct: v.correct,
    accuracy: Math.round((v.correct / v.total) * 100),
  }));

  const sortedByAccuracy = skillStats.slice().sort((a, b) => b.accuracy - a.accuracy);
  const strongestSkills = sortedByAccuracy.filter((s) => s.accuracy >= 70).slice(0, 3);
  const weakestSkills = sortedByAccuracy
    .slice()
    .reverse()
    .filter((s) => s.accuracy < 80)
    .slice(0, 3);

  return {
    curriculumPercent: summary.percent,
    completedLessons: summary.completedNodes,
    totalLessons: summary.totalNodes,
    currentLevel: summary.currentLevel,
    streakCurrent: streak.current,
    streakLongest: streak.longest,
    totalMinutes: Math.round(totalMinutes),
    todayMinutes: Math.round(todayMinutes),
    vocabTotal: vocabStats.total,
    vocabDue: vocabStats.due,
    vocabByStatus: vocabStats.byStatus,
    exerciseAccuracy: totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : null,
    totalExercisesAnswered: totalAnswered,
    skillStats,
    strongestSkills,
    weakestSkills,
    recentAttempts: attempts.slice(0, 8).map((a) => ({
      ...a,
      nodeTitle: nodeTitleMap.get(a.nodeId) ?? "Lesson",
    })),
    dailySeries,
  };
}
