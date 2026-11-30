import "server-only";
import type { MemoryStore } from "@/lib/db/memory";
import { deterministicUuid, signSignedPayload, verifySignedPayload } from "@/lib/auth/demo-token";
import { buildDemoCurriculum } from "@/lib/demo/generators";
import { normalizeCurriculumNodes } from "@/lib/services/progression";
import type {
  CefrLevel,
  LearningNode,
  LearningPreferences,
  NodeProgress,
  Profile,
} from "@/lib/types";

interface DemoProfileCookiePayload {
  userId: string;
  nativeLanguage: string;
  targetLanguage: string;
  currentLevel: CefrLevel;
  targetLevel: CefrLevel;
  uiLocale: "tr" | "en";
  levelUnknown: boolean;
  goals: string[];
  customGoals: string[];
  interests: string[];
  customInterests: string[];
  dailyMinutes: number;
  lessonLength: "short" | "detailed";
  styles: LearningPreferences["styles"];
  register: LearningPreferences["register"];
  explanationLanguage: LearningPreferences["explanationLanguage"];
}

interface DemoProgressCookiePayload {
  userId: string;
  items: { key: string; status: "in_progress" | "completed"; bestScore: number; attempts: number }[];
}

export function serializeDemoProfileCookie(
  userId: string,
  profile: Profile,
  prefs: LearningPreferences,
): string {
  const payload: DemoProfileCookiePayload = {
    userId,
    nativeLanguage: profile.nativeLanguage ?? "tr",
    targetLanguage: profile.targetLanguage ?? "en",
    currentLevel: profile.currentLevel ?? "A2",
    targetLevel: profile.targetLevel ?? "B2",
    uiLocale: profile.uiLocale,
    levelUnknown: prefs.levelUnknown,
    goals: prefs.goals.slice(0, 12),
    customGoals: prefs.customGoals.slice(0, 5),
    interests: prefs.interests.slice(0, 15),
    customInterests: prefs.customInterests.slice(0, 5),
    dailyMinutes: prefs.dailyMinutes,
    lessonLength: prefs.lessonLength,
    styles: prefs.styles,
    register: prefs.register,
    explanationLanguage: prefs.explanationLanguage,
  };
  return signSignedPayload(payload);
}

export function serializeDemoProgressCookie(
  userId: string,
  nodes: LearningNode[],
  progress: NodeProgress[],
): string {
  const keyById = new Map(nodes.map((n) => [n.id, n.key]));
  const items = progress
    .map((p) => {
      const key = keyById.get(p.nodeId);
      if (!key) return null;
      return { key, status: p.status, bestScore: p.bestScore, attempts: p.attempts };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const payload: DemoProgressCookiePayload = { userId, items };
  return signSignedPayload(payload);
}

/**
 * Rebuilds the demo curriculum and node progress inside a cold serverless
 * Lambda using signed cookies written during onboarding/lesson completion.
 */
export function hydrateDemoStoreFromCookies(
  store: MemoryStore,
  userId: string,
  getCookie: (name: string) => string | undefined,
  profileCookieName: string,
  progressCookieName: string,
): void {
  const hasPath = store.paths.some((p) => p.userId === userId && p.status === "active");
  if (hasPath) return;

  const savedProfile = verifySignedPayload<DemoProfileCookiePayload>(getCookie(profileCookieName));
  if (!savedProfile || savedProfile.userId !== userId) return;

  const now = new Date().toISOString();
  const profile = store.profiles.find((p) => p.id === userId);
  if (profile) {
    profile.nativeLanguage = savedProfile.nativeLanguage;
    profile.targetLanguage = savedProfile.targetLanguage;
    profile.currentLevel = savedProfile.currentLevel;
    profile.targetLevel = savedProfile.targetLevel;
    profile.uiLocale = savedProfile.uiLocale;
    profile.onboardingCompleted = true;
  }

  let prefs = store.preferences.find((p) => p.userId === userId);
  const prefsData: LearningPreferences = {
    userId,
    levelUnknown: savedProfile.levelUnknown,
    goals: savedProfile.goals,
    customGoals: savedProfile.customGoals,
    interests: savedProfile.interests,
    customInterests: savedProfile.customInterests,
    dailyMinutes: savedProfile.dailyMinutes,
    lessonLength: savedProfile.lessonLength,
    styles: savedProfile.styles,
    register: savedProfile.register,
    explanationLanguage: savedProfile.explanationLanguage,
    updatedAt: now,
  };
  if (prefs) Object.assign(prefs, prefsData);
  else {
    prefs = prefsData;
    store.preferences.push(prefs);
  }

  if (!profile) return;

  const demo = buildDemoCurriculum({ profile, preferences: prefs });
  const normalized = normalizeCurriculumNodes(demo.nodes, 1);
  const pathId = deterministicUuid(`${userId}:path`);

  store.paths.push({
    id: pathId,
    userId,
    title: demo.title,
    description: demo.description,
    nativeLanguage: savedProfile.nativeLanguage,
    targetLanguage: savedProfile.targetLanguage,
    startingLevel: demo.startingLevel,
    targetLevel: demo.targetLevel,
    estimatedDays: demo.estimatedDays,
    currentVersion: 1,
    status: "active",
    source: "demo",
    createdAt: now,
    updatedAt: now,
  });

  const nodeByKey = new Map<string, string>();
  for (const n of normalized) {
    const nodeId = deterministicUuid(`${userId}:node:${n.key}`);
    nodeByKey.set(n.key, nodeId);
    store.nodes.push({
      ...n,
      id: nodeId,
      pathId,
      userId,
      createdAt: now,
    });
  }

  const savedProgress = verifySignedPayload<DemoProgressCookiePayload>(getCookie(progressCookieName));
  if (savedProgress && savedProgress.userId === userId) {
    for (const item of savedProgress.items) {
      const nodeId = nodeByKey.get(item.key);
      if (!nodeId) continue;
      if (!store.progress.some((p) => p.userId === userId && p.nodeId === nodeId)) {
        store.progress.push({
          userId,
          nodeId,
          status: item.status,
          bestScore: item.bestScore,
          attempts: item.attempts,
          startedAt: now,
          completedAt: item.status === "completed" ? now : null,
        });
      }
    }
  }
}
