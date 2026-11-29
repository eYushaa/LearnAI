/**
 * Core domain types shared by the frontend, the backend services and both
 * data-store implementations (Supabase + in-memory demo store).
 * Database rows (snake_case) are mapped to these camelCase shapes in lib/db.
 */

export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export type Locale = "tr" | "en";

export const GOALS = [
  "everyday",
  "professional",
  "academic",
  "travel",
  "books",
  "movies",
  "games",
  "technology",
  "writing",
  "speaking",
  "vocabulary",
] as const;
export type GoalKey = (typeof GOALS)[number];

export const INTERESTS = [
  "technology",
  "software",
  "computer_science",
  "gaming",
  "history",
  "literature",
  "science",
  "ai",
  "business",
  "movies",
  "music",
  "sports",
  "art",
  "travel",
  "culture",
  "philosophy",
  "daily_life",
] as const;
export type InterestKey = (typeof INTERESTS)[number];

export const LEARNING_STYLES = ["examples", "explanations", "exercises", "conversations"] as const;
export type LearningStyle = (typeof LEARNING_STYLES)[number];

export type LessonLength = "short" | "detailed";
export type Register = "formal" | "informal" | "mixed";
export type ExplanationLanguage = "native" | "target";

export interface Profile {
  id: string;
  email: string | null;
  displayName: string | null;
  nativeLanguage: string | null;
  targetLanguage: string | null;
  currentLevel: CefrLevel | null;
  targetLevel: CefrLevel | null;
  uiLocale: Locale;
  onboardingCompleted: boolean;
  createdAt: string;
}

export interface LearningPreferences {
  userId: string;
  levelUnknown: boolean;
  goals: string[];
  customGoals: string[];
  interests: string[];
  customInterests: string[];
  dailyMinutes: number;
  lessonLength: LessonLength;
  styles: LearningStyle[];
  register: Register;
  explanationLanguage: ExplanationLanguage;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Curriculum                                                          */
/* ------------------------------------------------------------------ */

export const NODE_TYPES = ["lesson", "challenge", "milestone", "review", "assessment"] as const;
export type NodeType = (typeof NODE_TYPES)[number];

export const LESSON_TYPES = [
  "vocabulary",
  "grammar",
  "reading",
  "translation",
  "conversation",
  "writing",
  "challenge",
] as const;
export type LessonType = (typeof LESSON_TYPES)[number];

export type NodeStatus = "locked" | "available" | "in_progress" | "completed";

export interface LearningPath {
  id: string;
  userId: string;
  title: string;
  description: string;
  nativeLanguage: string;
  targetLanguage: string;
  startingLevel: CefrLevel;
  targetLevel: CefrLevel;
  estimatedDays: number;
  currentVersion: number;
  status: "active" | "archived";
  source: "ai" | "demo";
  createdAt: string;
  updatedAt: string;
}

export interface CurriculumStage {
  key: string;
  title: string;
  description: string;
  order: number;
}

export interface LearningNode {
  id: string;
  pathId: string;
  userId: string;
  /** Stable, human-readable identifier generated/normalized on the server. */
  key: string;
  stageKey: string;
  stageTitle: string;
  branchKey: string;
  branchTitle: string;
  title: string;
  description: string;
  type: NodeType;
  lessonType: LessonType;
  category: string;
  difficulty: CefrLevel;
  order: number;
  positionX: number;
  positionY: number;
  /** Keys of prerequisite nodes. */
  dependencies: string[];
  objectives: string[];
  estimatedMinutes: number;
  addedInVersion: number;
  createdAt: string;
}

export interface NodeProgress {
  userId: string;
  nodeId: string;
  status: "in_progress" | "completed";
  bestScore: number;
  attempts: number;
  startedAt: string;
  completedAt: string | null;
}

/** Node enriched with server-computed state for the UI. */
export interface NodeWithState extends LearningNode {
  status: NodeStatus;
  bestScore: number | null;
  attempts: number;
  missingPrerequisites: string[];
}

export interface CurriculumVersion {
  id: string;
  pathId: string;
  userId: string;
  version: number;
  reason: string;
  /** Normalized curriculum snapshot (stages + node keys) at this version. */
  snapshot: unknown;
  createdAt: string;
}

export interface PathProgressSummary {
  totalNodes: number;
  completedNodes: number;
  inProgressNodes: number;
  availableNodes: number;
  percent: number;
  remainingMinutes: number;
  currentLevel: CefrLevel;
  nextNode: NodeWithState | null;
}

/* ------------------------------------------------------------------ */
/* Lessons                                                             */
/* ------------------------------------------------------------------ */

export type Skill = "vocabulary" | "grammar" | "reading" | "translation" | "writing" | "conversation";

export interface VocabEntry {
  term: string;
  translation: string;
  definition: string;
  pronunciation?: string;
  partOfSpeech?: string;
  example: string;
  exampleTranslation?: string;
}

export type LessonSection =
  | { kind: "vocabulary"; heading: string; items: VocabEntry[] }
  | { kind: "explanation"; heading: string; body: string; examples: { text: string; translation?: string }[] }
  | { kind: "reading"; heading: string; text: string; glossary: { term: string; meaning: string }[] }
  | { kind: "dialogue"; heading: string; situation: string; lines: { speaker: string; text: string; translation?: string }[] }
  | { kind: "mistakes"; heading: string; items: { wrong: string; right: string; why: string }[] }
  | { kind: "tip"; heading: string; body: string };

interface ExerciseBase {
  id: string;
  skill: Skill;
  /** Short topic tag used for weak-area tracking, e.g. "past simple". */
  topic: string;
  prompt: string;
  explanation: string;
}

export type Exercise =
  | (ExerciseBase & { type: "multiple_choice"; options: string[]; answerIndex: number })
  | (ExerciseBase & { type: "fill_blank"; sentence: string; answers: string[]; hint?: string })
  | (ExerciseBase & { type: "ordering"; tokens: string[] })
  | (ExerciseBase & { type: "matching"; pairs: { left: string; right: string }[] })
  | (ExerciseBase & { type: "translation"; direction: "to_target" | "to_native"; source: string; reference: string })
  | (ExerciseBase & { type: "open_response"; mode: "writing" | "conversation"; context?: string; sampleAnswer: string; minWords: number });

export type ExerciseType = Exercise["type"];

export interface LessonContent {
  title: string;
  intro: string;
  lessonType: LessonType;
  estimatedMinutes: number;
  sections: LessonSection[];
  exercises: Exercise[];
  summary: string;
}

/** Exercise as sent to the browser: answer keys removed, choices shuffled. */
export type PublicExercise =
  | (Omit<ExerciseBase, "explanation"> & { type: "multiple_choice"; options: string[] })
  | (Omit<ExerciseBase, "explanation"> & { type: "fill_blank"; sentence: string; hint?: string })
  | (Omit<ExerciseBase, "explanation"> & { type: "ordering"; tokens: string[] })
  | (Omit<ExerciseBase, "explanation"> & { type: "matching"; left: string[]; right: string[] })
  | (Omit<ExerciseBase, "explanation"> & { type: "translation"; direction: "to_target" | "to_native"; source: string })
  | (Omit<ExerciseBase, "explanation"> & { type: "open_response"; mode: "writing" | "conversation"; context?: string; minWords: number });

export interface Lesson {
  id: string;
  nodeId: string;
  userId: string;
  content: LessonContent;
  source: "ai" | "demo";
  model: string | null;
  createdAt: string;
}

export interface PublicLesson {
  id: string;
  nodeId: string;
  source: "ai" | "demo";
  content: Omit<LessonContent, "exercises"> & { exercises: PublicExercise[] };
}

export type ExerciseAnswerInput =
  | { exerciseId: string; type: "multiple_choice"; choice: string }
  | { exerciseId: string; type: "fill_blank"; text: string }
  | { exerciseId: string; type: "ordering"; tokens: string[] }
  | { exerciseId: string; type: "matching"; pairs: { left: string; right: string }[] }
  | { exerciseId: string; type: "translation"; text: string }
  | { exerciseId: string; type: "open_response"; text: string };

export interface ExerciseResult {
  exerciseId: string;
  type: ExerciseType;
  skill: Skill;
  topic: string;
  correct: boolean;
  /** 0..1 partial credit. */
  score: number;
  userAnswer: string;
  expected: string;
  feedback: string;
  /** Corrected / more natural version for free-text answers. */
  improved?: string;
}

export interface LessonAttempt {
  id: string;
  userId: string;
  nodeId: string;
  lessonId: string;
  score: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  durationSeconds: number;
  weakAreas: string[];
  summary: string;
  applied: boolean;
  createdAt: string;
}

export interface ExerciseAnswerRecord {
  id: string;
  attemptId: string;
  userId: string;
  nodeId: string;
  exerciseId: string;
  exerciseType: ExerciseType;
  skill: Skill;
  topic: string;
  userAnswer: string;
  isCorrect: boolean;
  score: number;
  feedback: string;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Vocabulary                                                          */
/* ------------------------------------------------------------------ */

export type VocabStatus = "new" | "learning" | "review" | "mastered";
export type VocabSource = "lesson" | "translation" | "tutor" | "custom";

export interface VocabularyCollection {
  id: string;
  userId: string;
  name: string;
  createdAt: string;
}

export interface VocabularyItem {
  id: string;
  userId: string;
  term: string;
  translation: string;
  definition: string;
  partOfSpeech: string | null;
  pronunciation: string | null;
  examples: string[];
  notes: string | null;
  language: string;
  source: VocabSource;
  sourceRef: string | null;
  collectionId: string | null;
  status: VocabStatus;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  dueAt: string;
  lastReviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 0 = again, 1 = hard, 2 = good, 3 = easy */
export type ReviewGrade = 0 | 1 | 2 | 3;

export interface VocabularyReview {
  id: string;
  userId: string;
  itemId: string;
  grade: ReviewGrade;
  previousInterval: number;
  newInterval: number;
  reviewedAt: string;
}

/* ------------------------------------------------------------------ */
/* Translation                                                         */
/* ------------------------------------------------------------------ */

export const TRANSLATION_STYLES = ["natural", "casual", "formal", "academic", "professional"] as const;
export type TranslationStyle = (typeof TRANSLATION_STYLES)[number];
export type TranslationProvider = "libretranslate" | "ai" | "demo";

export interface TranslationEnrichment {
  literal?: string;
  alternatives: { text: string; note: string }[];
  formal?: string;
  informal?: string;
  grammar: { point: string; explanation: string }[];
  vocabulary: { term: string; translation: string; note?: string }[];
  context?: string;
  examples: { source: string; translation: string }[];
  usage?: string;
}

export interface TranslationRecord {
  id: string;
  userId: string;
  sourceText: string;
  sourceLang: string;
  detectedLang: string | null;
  targetLang: string;
  style: TranslationStyle;
  translatedText: string;
  /** Who produced the baseline translation. */
  provider: TranslationProvider;
  /** Whether AI enrichment was applied on top of the baseline. */
  enriched: boolean;
  enrichment: TranslationEnrichment | null;
  isFavorite: boolean;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Tutor                                                               */
/* ------------------------------------------------------------------ */

export const TUTOR_MODES = ["free", "grammar", "vocabulary", "writing", "translation", "roleplay", "daily"] as const;
export type TutorMode = (typeof TUTOR_MODES)[number];

export interface TutorCorrection {
  original: string;
  corrected: string;
  explanation: string;
}

export interface TutorMessageMeta {
  corrections?: TutorCorrection[];
  vocabulary?: { term: string; translation: string; example?: string }[];
  followUps?: string[];
  source?: "ai" | "demo";
}

export interface TutorConversation {
  id: string;
  userId: string;
  title: string;
  mode: TutorMode;
  createdAt: string;
  updatedAt: string;
}

export interface TutorMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: "user" | "assistant";
  content: string;
  meta: TutorMessageMeta | null;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Activity, streaks, recommendations                                  */
/* ------------------------------------------------------------------ */

export type ActivityKind = "lesson" | "review" | "translation" | "tutor" | "vocabulary" | "curriculum";

export interface LearningActivity {
  id: string;
  userId: string;
  kind: ActivityKind;
  minutes: number;
  refId: string | null;
  label: string;
  occurredAt: string;
  /** YYYY-MM-DD in UTC. */
  day: string;
}

export interface UserStreak {
  userId: string;
  current: number;
  longest: number;
  lastActiveDay: string | null;
}

export interface Recommendation {
  id: string;
  userId: string;
  kind: "review_vocabulary" | "practice_topic" | "continue_branch" | "retry_lesson" | "tutor_practice" | "start_lesson";
  title: string;
  description: string;
  href: string;
  /** Short, factual description of the recorded evidence this is based on. */
  basis: string;
  createdAt: string;
}

export interface GenerationJob {
  id: string;
  userId: string;
  kind: "curriculum" | "curriculum_update";
  idempotencyKey: string;
  status: "pending" | "succeeded" | "failed";
  resultRef: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}
