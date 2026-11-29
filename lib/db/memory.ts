import "server-only";
import fs from "node:fs";
import path from "node:path";
import type {
  CurriculumVersion,
  ExerciseAnswerRecord,
  GenerationJob,
  LearningActivity,
  LearningNode,
  LearningPath,
  LearningPreferences,
  Lesson,
  LessonAttempt,
  NodeProgress,
  Profile,
  Recommendation,
  TranslationRecord,
  TutorConversation,
  TutorMessage,
  UserStreak,
  VocabularyCollection,
  VocabularyItem,
  VocabularyReview,
} from "@/lib/types";

/**
 * DEMO MODE data store.
 *
 * Used only when Supabase is not configured. It mirrors the PostgreSQL
 * tables as in-memory arrays. During local development it is persisted to
 * `.demo-data/store.json` so restarts do not wipe the demo. It is NOT meant
 * for production (serverless instances do not share memory).
 */
export interface DemoUser {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  createdAt: string;
}

export interface MemoryStore {
  users: DemoUser[];
  profiles: Profile[];
  preferences: LearningPreferences[];
  paths: LearningPath[];
  versions: CurriculumVersion[];
  nodes: LearningNode[];
  progress: NodeProgress[];
  lessons: Lesson[];
  attempts: LessonAttempt[];
  answers: ExerciseAnswerRecord[];
  collections: VocabularyCollection[];
  vocabulary: VocabularyItem[];
  reviews: VocabularyReview[];
  translations: TranslationRecord[];
  translationCache: { key: string; provider: string; translatedText: string; detectedLang: string | null; createdAt: string }[];
  conversations: TutorConversation[];
  messages: TutorMessage[];
  activity: LearningActivity[];
  streaks: UserStreak[];
  recommendations: Recommendation[];
  jobs: GenerationJob[];
  rateLimits: { key: string; windowStart: number; count: number }[];
}

function emptyStore(): MemoryStore {
  return {
    users: [],
    profiles: [],
    preferences: [],
    paths: [],
    versions: [],
    nodes: [],
    progress: [],
    lessons: [],
    attempts: [],
    answers: [],
    collections: [],
    vocabulary: [],
    reviews: [],
    translations: [],
    translationCache: [],
    conversations: [],
    messages: [],
    activity: [],
    streaks: [],
    recommendations: [],
    jobs: [],
    rateLimits: [],
  };
}

const PERSIST = !process.env.VERCEL && process.env.NODE_ENV !== "test";
const FILE = path.join(process.cwd(), ".demo-data", "store.json");

const globalForStore = globalThis as unknown as { __lpStore?: MemoryStore; __lpSaveTimer?: NodeJS.Timeout };

function load(): MemoryStore {
  if (PERSIST) {
    try {
      const raw = fs.readFileSync(FILE, "utf8");
      return { ...emptyStore(), ...(JSON.parse(raw) as Partial<MemoryStore>) };
    } catch {
      // first run or unreadable file
    }
  }
  return emptyStore();
}

export function getMemoryStore(): MemoryStore {
  if (!globalForStore.__lpStore) globalForStore.__lpStore = load();
  return globalForStore.__lpStore;
}

/** Debounced persistence after mutations. */
export function persistMemoryStore() {
  if (!PERSIST) return;
  if (globalForStore.__lpSaveTimer) clearTimeout(globalForStore.__lpSaveTimer);
  globalForStore.__lpSaveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(getMemoryStore()));
    } catch (err) {
      console.error("[demo-store] persist failed", (err as Error).message);
    }
  }, 250);
}
