import { z } from "zod";
import { CEFR_LEVELS, LESSON_TYPES, NODE_TYPES } from "../types.ts";

export const CefrSchema = z.enum(CEFR_LEVELS);
export const NodeTypeSchema = z.enum(NODE_TYPES);
export const LessonTypeSchema = z.enum(LESSON_TYPES);
export const SkillSchema = z.enum(["vocabulary", "grammar", "reading", "translation", "writing", "conversation"]);

export const CurriculumNodeSchema = z.object({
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

export const CurriculumStagePlanSchema = z.object({
  stageKey: z.string().min(1).max(60),
  stageTitle: z.string().min(2).max(120),
  focus: z.string().min(4).max(300),
  difficulty: CefrSchema,
  branchHint: z.string().min(1).max(120),
});

export const CurriculumOutlineSchema = z.object({
  title: z.string().min(3).max(140),
  description: z.string().min(8).max(500),
  startingLevel: CefrSchema,
  targetLevel: CefrSchema,
  estimatedDays: z.number().int().min(7).max(730),
  stages: z.array(CurriculumStagePlanSchema).min(2).max(4),
});

export const CurriculumStageUnitsSchema = z.object({
  nodes: z.array(CurriculumNodeSchema).min(2).max(6),
});

export type CurriculumStagePlan = z.infer<typeof CurriculumStagePlanSchema>;
export type CurriculumOutline = z.infer<typeof CurriculumOutlineSchema>;

export const CurriculumOutputSchema = z.object({
  title: z.string().min(3).max(140),
  description: z.string().min(8).max(500),
  startingLevel: CefrSchema,
  targetLevel: CefrSchema,
  estimatedDays: z.number().int().min(7).max(730),
  nodes: z.array(CurriculumNodeSchema).min(6).max(36),
});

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

export const LessonContentSchema = z.object({
  title: z.string().min(2).max(140),
  intro: z.string().min(6).max(500),
  lessonType: LessonTypeSchema,
  estimatedMinutes: z.number().int().min(5).max(90).default(12),
  sections: z.array(LessonSectionSchema).min(1).max(6),
  exercises: z.array(ExerciseSchema).min(3).max(10),
  summary: z.string().min(6).max(500),
});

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
