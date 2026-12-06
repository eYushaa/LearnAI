import { z } from "zod";
import { CEFR_LEVELS, LESSON_TYPES, NODE_TYPES } from "../types.ts";

export const CefrSchema = z.enum(CEFR_LEVELS);
export const NodeTypeSchema = z.enum(NODE_TYPES);
export const LessonTypeSchema = z.enum(LESSON_TYPES);
export const SkillSchema = z.enum(["vocabulary", "grammar", "reading", "translation", "writing", "conversation"]);

type CefrCode = (typeof CEFR_LEVELS)[number];

function strVal(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function asciiSlug(text: string, fallback: string): string {
  const s = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return s.length >= 2 ? s : fallback;
}

function coerceCefr(val: unknown, fallback: CefrCode = "B1"): CefrCode {
  if (typeof val !== "string") return fallback;
  const m = val.toUpperCase().match(/\b(A1|A2|B1|B2|C1|C2)\b/);
  return (m?.[1] as CefrCode | undefined) ?? fallback;
}

function coerceNodeType(val: unknown): (typeof NODE_TYPES)[number] {
  const s = strVal(val).toLowerCase();
  if ((NODE_TYPES as readonly string[]).includes(s)) return s as (typeof NODE_TYPES)[number];
  if (s === "quiz" || s === "test" || s === "exam") return "assessment";
  return "lesson";
}

function coerceLessonType(val: unknown): (typeof LESSON_TYPES)[number] {
  const s = strVal(val).toLowerCase();
  if ((LESSON_TYPES as readonly string[]).includes(s)) return s as (typeof LESSON_TYPES)[number];
  if (s === "vocab" || s === "words") return "vocabulary";
  if (s === "speaking" || s === "listening" || s === "dialogue" || s === "dialog") return "conversation";
  if (s === "quiz" || s === "test") return "challenge";
  return "vocabulary";
}

function coerceSkill(val: unknown): "vocabulary" | "grammar" | "reading" | "translation" | "writing" | "conversation" {
  const s = strVal(val).toLowerCase();
  if (s === "vocabulary" || s === "vocab" || s === "words") return "vocabulary";
  if (s === "grammar") return "grammar";
  if (s === "reading") return "reading";
  if (s === "translation" || s === "translate") return "translation";
  if (s === "writing") return "writing";
  if (s === "conversation" || s === "speaking" || s === "listening" || s === "dialogue") return "conversation";
  return "vocabulary";
}

function coerceStringArray(val: unknown, max: number): string[] {
  if (Array.isArray(val)) {
    return val
      .map((x) => (typeof x === "string" ? x.trim() : ""))
      .filter(Boolean)
      .slice(0, max);
  }
  if (typeof val === "string" && val.trim()) {
    return [val.trim()];
  }
  return [];
}

function coerceCurriculumNode(raw: unknown, idx = 0): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const r = raw as Record<string, unknown>;
  const title = strVal(r.title ?? r.name ?? r.heading);
  const key =
    strVal(r.key ?? r.id ?? r.nodeKey ?? r.node_key ?? r.unitKey ?? r.unit_key ?? r.slug) ||
    (title ? asciiSlug(title, `unit_${idx + 1}`) : `unit_${idx + 1}`);
  const stageKey = strVal(r.stageKey ?? r.stage_key ?? r.stage) || "stage_1";
  const stageTitle = strVal(r.stageTitle ?? r.stage_title) || "Stage 1";
  const branchKey = strVal(r.branchKey ?? r.branch_key ?? r.branch) || "main";
  const branchTitle = strVal(r.branchTitle ?? r.branch_title) || "Core";
  const rawDesc = strVal(r.description ?? r.summary ?? r.desc) || title || key;
  const description = rawDesc.length >= 4 ? rawDesc.slice(0, 400) : `${rawDesc} unit`.slice(0, 400);
  const category = strVal(r.category ?? r.topic) || branchKey || "general";
  const orderNum = Number(r.order ?? r.index ?? idx + 1);
  const order = Number.isFinite(orderNum) ? Math.max(1, Math.min(200, Math.round(orderNum))) : idx + 1;
  const minsNum = Number(r.estimatedMinutes ?? r.estimated_minutes ?? r.duration ?? r.minutes ?? 15);
  const estimatedMinutes = Number.isFinite(minsNum) ? Math.max(5, Math.min(90, Math.round(minsNum))) : 15;
  const rawObjs = coerceStringArray(r.objectives ?? r.goals, 6).filter((o) => o.length >= 2);
  const objectives = rawObjs.length > 0 ? rawObjs : [description.slice(0, 200)];

  return {
    ...r,
    key: key.slice(0, 80),
    stageKey: stageKey.slice(0, 60),
    stageTitle: (stageTitle.length >= 2 ? stageTitle : `${stageTitle} 1`).slice(0, 120),
    branchKey: branchKey.slice(0, 60),
    branchTitle: (branchTitle.length >= 2 ? branchTitle : `${branchTitle} Core`).slice(0, 120),
    title: (title || key).slice(0, 120),
    description,
    type: coerceNodeType(r.type),
    lessonType: coerceLessonType(r.lessonType ?? r.lesson_type),
    category: category.slice(0, 60),
    difficulty: coerceCefr(r.difficulty ?? r.level ?? r.cefr, "B1"),
    order,
    dependencies: coerceStringArray(r.dependencies ?? r.prereqs ?? r.prerequisites, 8),
    objectives,
    estimatedMinutes,
  };
}

const BaseCurriculumNodeSchema = z.object({
  key: z.string().min(2).max(80),
  stageKey: z.string().min(1).max(60),
  stageTitle: z.string().min(2).max(120),
  branchKey: z.string().min(1).max(60),
  branchTitle: z.string().min(2).max(120),
  title: z.string().min(2).max(120),
  description: z.string().min(4).max(400),
  type: NodeTypeSchema,
  lessonType: LessonTypeSchema,
  category: z.string().min(1).max(60),
  difficulty: CefrSchema,
  order: z.number().int().min(1).max(200),
  dependencies: z.array(z.string().min(1).max(80)).max(8),
  objectives: z.array(z.string().min(2).max(200)).min(1).max(6),
  estimatedMinutes: z.number().int().min(5).max(90),
});

export const CurriculumNodeSchema = z.preprocess((val) => coerceCurriculumNode(val, 0), BaseCurriculumNodeSchema);

export const CurriculumStagePlanSchema = z.object({
  stageKey: z.string().min(1).max(60),
  stageTitle: z.string().min(2).max(120),
  focus: z.string().min(4).max(300),
  difficulty: CefrSchema,
  branchHint: z.string().min(1).max(120),
});

function coerceOutlinePayload(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const r = raw as Record<string, unknown>;
  const estDaysNum = Number(r.estimatedDays ?? r.estimated_days ?? 45);
  const estimatedDays = Number.isFinite(estDaysNum) ? Math.max(7, Math.min(730, Math.round(estDaysNum))) : 45;
  const rawStages = Array.isArray(r.stages) ? r.stages : [];
  const stages = rawStages.map((s, idx) => {
    if (!s || typeof s !== "object") return s;
    const st = s as Record<string, unknown>;
    const stageTitle = strVal(st.stageTitle ?? st.stage_title ?? st.title) || `Stage ${idx + 1}`;
    const stageKey = strVal(st.stageKey ?? st.stage_key ?? st.key) || `stage_${idx + 1}`;
    const focusRaw = strVal(st.focus ?? st.description) || stageTitle;
    const focus = focusRaw.length >= 4 ? focusRaw.slice(0, 300) : `${focusRaw} focus`.slice(0, 300);
    return {
      stageKey: stageKey.slice(0, 60),
      stageTitle: stageTitle.slice(0, 120),
      focus,
      difficulty: coerceCefr(st.difficulty ?? st.level ?? r.targetLevel ?? r.target_level, "B1"),
      branchHint: (strVal(st.branchHint ?? st.branch_hint ?? st.branch) || "main").slice(0, 120),
    };
  });

  const title = strVal(r.title ?? r.name) || "Personalized Path";
  const rawDesc = strVal(r.description ?? r.summary) || title;
  const description = rawDesc.length >= 8 ? rawDesc.slice(0, 500) : `${rawDesc} curriculum`.slice(0, 500);

  return {
    ...r,
    title: title.slice(0, 140),
    description,
    startingLevel: coerceCefr(r.startingLevel ?? r.starting_level, "A2"),
    targetLevel: coerceCefr(r.targetLevel ?? r.target_level, "B2"),
    estimatedDays,
    stages,
  };
}

export const CurriculumOutlineSchema = z.preprocess(
  coerceOutlinePayload,
  z.object({
    title: z.string().min(3).max(140),
    description: z.string().min(8).max(500),
    startingLevel: CefrSchema,
    targetLevel: CefrSchema,
    estimatedDays: z.number().int().min(7).max(730),
    stages: z.array(CurriculumStagePlanSchema).min(2).max(4),
  }),
);

function coerceStageUnitsPayload(raw: unknown): unknown {
  if (Array.isArray(raw)) {
    return { nodes: raw.map((item, idx) => coerceCurriculumNode(item, idx)) };
  }
  if (!raw || typeof raw !== "object") return raw;
  const r = raw as Record<string, unknown>;
  const list = r.nodes ?? r.units ?? r.lessons ?? r.items ?? r.modules;
  if (!Array.isArray(list)) return raw;
  return {
    nodes: list.map((item, idx) => coerceCurriculumNode(item, idx)),
  };
}

export const CurriculumStageUnitsSchema = z.preprocess(
  coerceStageUnitsPayload,
  z.object({
    nodes: z.array(BaseCurriculumNodeSchema).min(2).max(6),
  }),
);

export type CurriculumStagePlan = z.infer<typeof CurriculumStagePlanSchema>;
export type CurriculumOutline = z.infer<typeof CurriculumOutlineSchema>;

export const CurriculumOutputSchema = z.preprocess(
  coerceStageUnitsPayload,
  z.object({
    title: z.string().min(3).max(140),
    description: z.string().min(8).max(500),
    startingLevel: CefrSchema,
    targetLevel: CefrSchema,
    estimatedDays: z.number().int().min(7).max(730),
    nodes: z.array(BaseCurriculumNodeSchema).min(6).max(36),
  }),
);

export const CurriculumUpdateOutputSchema = z.object({
  reason: z.string().min(4).max(300),
  title: z.string().min(3).max(140).optional(),
  description: z.string().min(8).max(500).optional(),
  estimatedDays: z.number().int().min(7).max(730).optional(),
  nodes: z.array(CurriculumNodeSchema).min(1).max(20),
});

const VocabEntrySchema = z.object({
  term: z.string().min(1).max(120),
  translation: z.string().min(1).max(200),
  definition: z.string().min(2).max(300),
  pronunciation: z.string().max(120).optional(),
  partOfSpeech: z.string().max(40).optional(),
  example: z.string().min(2).max(300),
  exampleTranslation: z.string().max(300).optional(),
});

const LessonSectionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("vocabulary"),
    heading: z.string().min(1).max(120),
    items: z.array(VocabEntrySchema).min(1).max(12),
  }),
  z.object({
    kind: z.literal("explanation"),
    heading: z.string().min(1).max(120),
    body: z.string().min(10).max(2500),
    examples: z
      .array(z.object({ text: z.string().min(1).max(400), translation: z.string().max(400).optional() }))
      .max(8)
      .default([]),
  }),
  z.object({
    kind: z.literal("reading"),
    heading: z.string().min(1).max(120),
    text: z.string().min(20).max(3500),
    glossary: z
      .array(z.object({ term: z.string().min(1).max(120), meaning: z.string().min(1).max(240) }))
      .max(12)
      .default([]),
  }),
  z.object({
    kind: z.literal("dialogue"),
    heading: z.string().min(1).max(120),
    situation: z.string().min(2).max(300),
    lines: z
      .array(
        z.object({
          speaker: z.string().min(1).max(60),
          text: z.string().min(1).max(500),
          translation: z.string().max(500).optional(),
        }),
      )
      .min(2)
      .max(14),
  }),
  z.object({
    kind: z.literal("mistakes"),
    heading: z.string().min(1).max(120),
    items: z
      .array(
        z.object({
          wrong: z.string().min(1).max(300),
          right: z.string().min(1).max(300),
          why: z.string().min(2).max(400),
        }),
      )
      .min(1)
      .max(6),
  }),
  z.object({
    kind: z.literal("tip"),
    heading: z.string().min(1).max(120),
    body: z.string().min(5).max(1000),
  }),
]);

const ExerciseSchema = z.discriminatedUnion("type", [
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal("multiple_choice"),
    skill: SkillSchema,
    topic: z.string().min(1).max(80),
    prompt: z.string().min(2).max(400),
    explanation: z.string().min(2).max(500),
    options: z.array(z.string().min(1).max(200)).min(3).max(5),
    answerIndex: z.number().int().min(0).max(4),
  }),
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal("fill_blank"),
    skill: SkillSchema,
    topic: z.string().min(1).max(80),
    prompt: z.string().min(2).max(400),
    explanation: z.string().min(2).max(500),
    sentence: z.string().min(3).max(400),
    answers: z.array(z.string().min(1).max(120)).min(1).max(5),
    hint: z.string().max(120).optional(),
  }),
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal("ordering"),
    skill: SkillSchema,
    topic: z.string().min(1).max(80),
    prompt: z.string().min(2).max(400),
    explanation: z.string().min(2).max(500),
    tokens: z.array(z.string().min(1).max(60)).min(3).max(16),
  }),
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal("matching"),
    skill: SkillSchema,
    topic: z.string().min(1).max(80),
    prompt: z.string().min(2).max(400),
    explanation: z.string().min(2).max(500),
    pairs: z.array(z.object({ left: z.string().min(1).max(120), right: z.string().min(1).max(160) })).min(3).max(6),
  }),
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal("translation"),
    skill: SkillSchema,
    topic: z.string().min(1).max(80),
    prompt: z.string().min(2).max(400),
    explanation: z.string().min(2).max(500),
    direction: z.enum(["to_target", "to_native"]),
    source: z.string().min(2).max(400),
    reference: z.string().min(2).max(400),
  }),
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal("open_response"),
    skill: SkillSchema,
    topic: z.string().min(1).max(80),
    prompt: z.string().min(2).max(400),
    explanation: z.string().min(2).max(500),
    mode: z.enum(["writing", "conversation"]),
    context: z.string().max(500).optional(),
    sampleAnswer: z.string().min(4).max(600),
    minWords: z.number().int().min(3).max(80).default(10),
  }),
]);

function coerceExerciseType(val: unknown): string {
  const s = strVal(val).toLowerCase().replace(/[\s-]+/g, "_");
  if (s === "mcq" || s === "multiplechoice" || s === "choice") return "multiple_choice";
  if (s === "fill_in_the_blank" || s === "fill_in_blank" || s === "blank" || s === "cloze") return "fill_blank";
  if (s === "order" || s === "word_order" || s === "reorder" || s === "sentence_order") return "ordering";
  if (s === "match" || s === "pairs") return "matching";
  if (s === "translate") return "translation";
  if (s === "open" || s === "writing" || s === "free_response" || s === "essay") return "open_response";
  return s;
}

function coerceOptionStrings(raw: unknown, max = 5): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim()) {
      out.push(item.trim().slice(0, 200));
    } else if (item && typeof item === "object") {
      const o = item as Record<string, unknown>;
      const t = strVal(o.text ?? o.label ?? o.value ?? o.option ?? o.choice);
      if (t) out.push(t.slice(0, 200));
    }
    if (out.length >= max) break;
  }
  return out;
}

const SECTION_WRAPPER_KEYS = ["vocabulary", "explanation", "reading", "dialogue", "mistakes", "tip"] as const;
const EXERCISE_WRAPPER_KEYS = [
  "multiple_choice",
  "fill_blank",
  "ordering",
  "matching",
  "translation",
  "open_response",
  "mcq",
  "order",
  "match",
] as const;

/**
 * Flattens nested LLM outputs like `{ multiple_choice: { id, options, answerIndex } }`
 * or `{ id, type: "fill_blank", fill_blank: { sentence, answers } }` into one object.
 */
function unwrapNestedObject(
  obj: Record<string, unknown>,
  wrapperKeys: readonly string[],
  typeField: "kind" | "type",
): Record<string, unknown> {
  const candidates = [...wrapperKeys, "data", "details", "payload", "config"];
  let current: Record<string, unknown> = { ...obj };

  for (const key of candidates) {
    const nested = current[key];
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      const rest = { ...current };
      delete rest[key];
      current = { ...rest, ...(nested as Record<string, unknown>) };
      if (!strVal(current[typeField]) && (wrapperKeys as readonly string[]).includes(key)) {
        current[typeField] = key;
      }
      break;
    }
  }
  return current;
}

function coerceLessonPayload(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const r = raw as Record<string, unknown>;
  const title = strVal(r.title ?? r.name) || "Lesson";
  const rawIntro = strVal(r.intro ?? r.introduction ?? r.description ?? r.overview) || title;
  const intro = rawIntro.length >= 6 ? rawIntro.slice(0, 500) : `${rawIntro} overview`.slice(0, 500);
  const rawSummary = strVal(r.summary ?? r.conclusion ?? r.takeaway) || intro;
  const summary = rawSummary.length >= 6 ? rawSummary.slice(0, 500) : `${rawSummary} summary`.slice(0, 500);
  const minsNum = Number(r.estimatedMinutes ?? r.estimated_minutes ?? r.duration ?? 12);
  const estimatedMinutes = Number.isFinite(minsNum) ? Math.max(5, Math.min(90, Math.round(minsNum))) : 12;

  const coercedSections = Array.isArray(r.sections)
    ? r.sections.map((sec) => {
        if (!sec || typeof sec !== "object") return sec;
        const s = unwrapNestedObject(sec as Record<string, unknown>, SECTION_WRAPPER_KEYS, "kind");
        const kind = strVal(s.kind ?? s.type).toLowerCase();
        const heading = (strVal(s.heading ?? s.title) || kind || "Study").slice(0, 120);

        if (kind === "vocabulary") {
          const rawItems = Array.isArray(s.items ?? s.words ?? s.entries ?? s.terms)
            ? ((s.items ?? s.words ?? s.entries ?? s.terms) as unknown[])
            : [];
          const items = rawItems.map((it) => {
            if (!it || typeof it !== "object") return it;
            const v = it as Record<string, unknown>;
            const term = strVal(v.term ?? v.word ?? v.phrase) || "term";
            const translation = strVal(v.translation ?? v.meaning) || term;
            const definition = strVal(v.definition ?? v.meaning ?? v.explanation) || translation;
            const example = strVal(v.example ?? v.sentence) || term;
            return {
              ...v,
              term: term.slice(0, 120),
              translation: translation.slice(0, 200),
              definition: (definition.length >= 2 ? definition : `${definition}.`).slice(0, 300),
              example: (example.length >= 2 ? example : `${example}.`).slice(0, 300),
              partOfSpeech: v.partOfSpeech ?? v.part_of_speech,
              exampleTranslation: v.exampleTranslation ?? v.example_translation,
            };
          });
          return { ...s, kind: "vocabulary", heading, items };
        }

        if (kind === "explanation") {
          const rawBody = strVal(s.body ?? s.content ?? s.text) || heading;
          const body = rawBody.length >= 10 ? rawBody.slice(0, 2500) : `${rawBody} — lesson explanation.`.slice(0, 2500);
          const rawEx = Array.isArray(s.examples) ? s.examples : [];
          const examples = rawEx.map((ex) => {
            if (typeof ex === "string") return { text: ex.trim().slice(0, 400) };
            if (!ex || typeof ex !== "object") return ex;
            const e = ex as Record<string, unknown>;
            const text = strVal(e.text ?? e.sentence ?? e.example);
            return {
              ...e,
              text: (text || body.slice(0, 80)).slice(0, 400),
              translation: typeof e.translation === "string" ? e.translation.slice(0, 400) : undefined,
            };
          });
          return { ...s, kind: "explanation", heading, body, examples };
        }

        if (kind === "reading") {
          const rawText = strVal(s.text ?? s.passage ?? s.content ?? s.body) || heading;
          const text = rawText.length >= 20 ? rawText.slice(0, 3500) : `${rawText} — short reading passage.`.slice(0, 3500);
          const rawGlossary = Array.isArray(s.glossary) ? s.glossary : [];
          const glossary = rawGlossary.map((g) => {
            if (!g || typeof g !== "object") return g;
            const gr = g as Record<string, unknown>;
            const term = strVal(gr.term ?? gr.word) || "term";
            const meaning = strVal(gr.meaning ?? gr.definition ?? gr.translation) || term;
            return { term: term.slice(0, 120), meaning: meaning.slice(0, 240) };
          });
          return { ...s, kind: "reading", heading, text, glossary };
        }

        if (kind === "dialogue") {
          const situation = (strVal(s.situation ?? s.context) || heading).slice(0, 300);
          const rawLines = Array.isArray(s.lines ?? s.turns ?? s.messages ?? s.conversation)
            ? ((s.lines ?? s.turns ?? s.messages ?? s.conversation) as unknown[])
            : [];
          const lines = rawLines.map((ln, lIdx) => {
            if (!ln || typeof ln !== "object") return ln;
            const l = ln as Record<string, unknown>;
            return {
              speaker: (strVal(l.speaker ?? l.role ?? l.name) || `Speaker ${lIdx + 1}`).slice(0, 60),
              text: (strVal(l.text ?? l.line ?? l.content) || "...").slice(0, 500),
              translation: typeof l.translation === "string" ? l.translation.slice(0, 500) : undefined,
            };
          });
          return { ...s, kind: "dialogue", heading, situation, lines };
        }

        if (kind === "mistakes") {
          const rawItems = Array.isArray(s.items ?? s.examples ?? s.errors)
            ? ((s.items ?? s.examples ?? s.errors) as unknown[])
            : [];
          const items = rawItems.map((it) => {
            if (!it || typeof it !== "object") return it;
            const m = it as Record<string, unknown>;
            return {
              wrong: (strVal(m.wrong ?? m.incorrect ?? m.mistake) || "-").slice(0, 300),
              right: (strVal(m.right ?? m.correct ?? m.fix) || "-").slice(0, 300),
              why: (strVal(m.why ?? m.explanation ?? m.reason) || "Common mistake.").slice(0, 400),
            };
          });
          return { ...s, kind: "mistakes", heading, items };
        }

        if (kind === "tip") {
          const rawBody = strVal(s.body ?? s.content ?? s.text) || heading;
          const body = rawBody.length >= 5 ? rawBody.slice(0, 1000) : `${rawBody} tip.`.slice(0, 1000);
          return { ...s, kind: "tip", heading, body };
        }

        return { ...s, heading };
      })
    : r.sections;

  const validSections = Array.isArray(coercedSections)
    ? coercedSections.filter((sec) => LessonSectionSchema.safeParse(sec).success)
    : [];
  const sections =
    validSections.length >= 1 ? validSections.slice(0, 6) : coercedSections;

  const coercedExercises = Array.isArray(r.exercises)
    ? r.exercises.map((ex, idx) => {
        if (!ex || typeof ex !== "object") return ex;
        const e = unwrapNestedObject(ex as Record<string, unknown>, EXERCISE_WRAPPER_KEYS, "type");
        const exType = coerceExerciseType(e.type);
        const id = strVal(e.id) || `ex_${idx + 1}`;
        const topic = strVal(e.topic) || "core";
        const rawPrompt = strVal(e.prompt ?? e.question ?? e.instruction) || "Complete the exercise";
        const prompt = (rawPrompt.length >= 2 ? rawPrompt : `${rawPrompt}.`).slice(0, 400);
        const explanation = strVal(e.explanation) || "Review the lesson example.";
        const base = {
          ...e,
          id: id.slice(0, 40),
          type: exType,
          skill: coerceSkill(e.skill),
          topic: topic.slice(0, 80),
          prompt,
          explanation: (explanation.length >= 2 ? explanation : `${explanation}.`).slice(0, 500),
        } as Record<string, unknown>;

        if (exType === "multiple_choice") {
          const opts = coerceOptionStrings(e.options ?? e.choices ?? e.alternatives ?? e.answers, 5);
          base.options = opts;
          const rawIdx = e.answerIndex ?? e.answer_index ?? e.correctIndex ?? e.correct_index;
          let safeIdx = typeof rawIdx === "number" && Number.isFinite(rawIdx) ? Math.round(rawIdx) : NaN;
          if (!Number.isFinite(safeIdx) && typeof rawIdx === "string" && /^\d+$/.test(rawIdx.trim())) {
            safeIdx = Number(rawIdx.trim());
          }
          if (!Number.isFinite(safeIdx)) {
            const ansText = strVal(e.correctAnswer ?? e.correct_answer ?? e.answer).toLowerCase();
            if (ansText) {
              const found = opts.findIndex((o) => o.toLowerCase() === ansText);
              if (found >= 0) safeIdx = found;
            }
          }
          base.answerIndex =
            opts.length > 0 && Number.isFinite(safeIdx)
              ? Math.max(0, Math.min(opts.length - 1, safeIdx))
              : 0;
        } else if (exType === "fill_blank") {
          const sentence = strVal(e.sentence ?? e.text ?? e.question ?? e.prompt) || prompt;
          const answers = coerceStringArray(
            e.answers ?? e.answer ?? e.correctAnswers ?? e.correct_answers ?? e.correctAnswer ?? e.correct_answer,
            5,
          );
          base.sentence = (sentence.length >= 3 ? sentence : `${sentence} ___`).slice(0, 400);
          base.answers = answers;
        } else if (exType === "ordering") {
          let tokens = coerceStringArray(e.tokens ?? e.words ?? e.parts ?? e.items, 16);
          if (tokens.length === 0 && typeof (e.sentence ?? e.text) === "string") {
            tokens = String(e.sentence ?? e.text)
              .trim()
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 16);
          }
          base.tokens = tokens.map((t) => t.slice(0, 60));
        } else if (exType === "matching") {
          const rawPairs = Array.isArray(e.pairs ?? e.items ?? e.matches)
            ? ((e.pairs ?? e.items ?? e.matches) as unknown[])
            : [];
          base.pairs = rawPairs
            .map((p) => {
              if (!p || typeof p !== "object") return null;
              const pr = p as Record<string, unknown>;
              const left = strVal(pr.left ?? pr.term ?? pr.word ?? pr.source ?? pr.a);
              const right = strVal(pr.right ?? pr.definition ?? pr.meaning ?? pr.translation ?? pr.target ?? pr.b);
              if (!left || !right) return null;
              return { left: left.slice(0, 120), right: right.slice(0, 160) };
            })
            .filter((x): x is { left: string; right: string } => Boolean(x))
            .slice(0, 6);
        } else if (exType === "translation") {
          const dir = strVal(e.direction).toLowerCase();
          base.direction = dir === "to_native" || dir === "target_to_native" ? "to_native" : "to_target";
          base.source = (strVal(e.source ?? e.text ?? e.sentence ?? e.sourceText ?? e.source_text) || prompt).slice(0, 400);
          base.reference = strVal(
            e.reference ?? e.answer ?? e.translation ?? e.target ?? e.expected ?? e.correctAnswer ?? e.correct_answer,
          ).slice(0, 400);
        } else if (exType === "open_response") {
          const mode = strVal(e.mode).toLowerCase();
          base.mode = mode === "conversation" || mode === "dialogue" ? "conversation" : "writing";
          base.sampleAnswer = (
            strVal(e.sampleAnswer ?? e.sample_answer ?? e.exampleAnswer ?? e.reference ?? e.answer) || "Sample response"
          ).slice(0, 600);
          const mw = Number(e.minWords ?? e.min_words ?? 10);
          base.minWords = Number.isFinite(mw) ? Math.max(3, Math.min(80, Math.round(mw))) : 10;
        }
        return base;
      })
    : r.exercises;

  const validExercises = Array.isArray(coercedExercises)
    ? coercedExercises.filter((ex) => ExerciseSchema.safeParse(ex).success)
    : [];
  const exercises =
    validExercises.length >= 3 ? validExercises.slice(0, 10) : coercedExercises;

  return {
    ...r,
    title: (title.length >= 2 ? title : `${title} Lesson`).slice(0, 140),
    intro,
    lessonType: coerceLessonType(r.lessonType ?? r.lesson_type),
    estimatedMinutes,
    sections,
    exercises,
    summary,
  };
}

export const LessonContentSchema = z.preprocess(
  coerceLessonPayload,
  z.object({
    title: z.string().min(2).max(140),
    intro: z.string().min(6).max(500),
    lessonType: LessonTypeSchema,
    estimatedMinutes: z.number().int().min(5).max(90).default(12),
    sections: z.array(LessonSectionSchema).min(1).max(6),
    exercises: z.array(ExerciseSchema).min(3).max(10),
    summary: z.string().min(6).max(500),
  }),
);

export const FeedbackBatchSchema = z.object({
  items: z.array(
    z.object({
      exerciseId: z.string().min(1),
      score: z.number().min(0).max(1),
      correct: z.boolean(),
      feedback: z.string().min(4).max(600),
      improved: z.string().max(500).optional(),
    }),
  ),
});

export const TranslationAISchema = z.object({
  translatedText: z.string().min(1).max(6000),
  detectedLang: z.string().max(12).nullable().optional(),
  literal: z.string().max(6000).optional(),
  alternatives: z.array(z.object({ text: z.string().min(1).max(2000), note: z.string().min(1).max(200) })).max(5),
  formal: z.string().max(4000).optional(),
  informal: z.string().max(4000).optional(),
  grammar: z.array(z.object({ point: z.string().min(1).max(120), explanation: z.string().min(2).max(500) })).max(6),
  vocabulary: z
    .array(z.object({ term: z.string().min(1).max(120), translation: z.string().min(1).max(200), note: z.string().max(200).optional() }))
    .max(8),
  context: z.string().max(600).optional(),
  examples: z.array(z.object({ source: z.string().min(1).max(300), translation: z.string().min(1).max(300) })).max(4),
  usage: z.string().max(400).optional(),
});

export const TutorReplySchema = z.object({
  reply: z.string().min(2).max(5000),
  corrections: z
    .array(
      z.object({
        original: z.string().min(1).max(400),
        corrected: z.string().min(1).max(400),
        explanation: z.string().min(2).max(500),
      }),
    )
    .max(5),
  vocabulary: z
    .array(
      z.object({
        term: z.string().min(1).max(120),
        translation: z.string().min(1).max(200),
        example: z.string().max(300).optional(),
      }),
    )
    .max(6),
  followUps: z.array(z.string().min(2).max(200)).max(3),
});

export const RecommendationsAISchema = z.object({
  items: z
    .array(
      z.object({
        kind: z.enum(["review_vocabulary", "practice_topic", "continue_branch", "retry_lesson", "tutor_practice", "start_lesson"]),
        title: z.string().min(3).max(120),
        description: z.string().min(6).max(300),
        href: z.string().min(1).max(120),
        basis: z.string().min(4).max(200),
      }),
    )
    .min(1)
    .max(5),
});
