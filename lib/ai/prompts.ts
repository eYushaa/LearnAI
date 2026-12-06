import type { LearnerContext } from "@/lib/db/profile";
import { languageNameEn } from "@/lib/languages";
import { quoteForPrompt } from "@/lib/security/sanitize";
import type { CurriculumOutline } from "./schemas";
import type { LearningNode, NodeProgress, TutorMode, TranslationStyle } from "@/lib/types";

function profileBlock(ctx: LearnerContext): string {
  const { profile, preferences } = ctx;
  const native = languageNameEn(profile.nativeLanguage ?? "tr");
  const target = languageNameEn(profile.targetLanguage ?? "en");
  const current = profile.currentLevel ?? "A1";
  const targetLvl = profile.targetLevel ?? "B2";
  const uiLang = profile.uiLocale === "tr" ? "Turkish" : "English";

  const goals = [...(preferences?.goals ?? []), ...(preferences?.customGoals ?? [])].join(", ") || "general fluency";
  const interests =
    [...(preferences?.interests ?? []), ...(preferences?.customInterests ?? [])].join(", ") || "everyday life";

  return [
    `Native language: ${native}`,
    `Target language: ${target}`,
    `UI / explanation preference language: ${preferences?.explanationLanguage === "target" ? target : native} (UI locale: ${uiLang})`,
    `Current CEFR level: ${current}${preferences?.levelUnknown ? " (learner wasn't sure; start gently)" : ""}`,
    `Target CEFR level: ${targetLvl}`,
    `Goals: ${quoteForPrompt(goals)}`,
    `Interests & topics: ${quoteForPrompt(interests)}`,
    `Daily study time: ${preferences?.dailyMinutes ?? 15} minutes`,
    `Lesson depth: ${preferences?.lessonLength ?? "short"}`,
    `Preferred focus: ${(preferences?.styles ?? ["examples", "exercises"]).join(", ")}`,
    `Register: ${preferences?.register ?? "mixed"}`,
  ].join("\n");
}

export function curriculumPrompt(ctx: LearnerContext) {
  const uiLang = ctx.profile.uiLocale === "tr" ? "Turkish" : "English";
  const native = languageNameEn(ctx.profile.nativeLanguage ?? "tr");
  const target = languageNameEn(ctx.profile.targetLanguage ?? "en");

  return [
    {
      role: "system" as const,
      content: `You are LinguaPath's curriculum architect. Design a genuinely personalized, branching language-learning curriculum tailored strictly to the learner's interests, goals, CEFR range, and daily study time.
Rules:
- Never output a generic textbook outline: weave the learner's stated interests into stages, branches, unit titles, and objectives.
- Produce 10 to 16 nodes organized across 3 to 4 stages with meaningful parallel branches (some branches can be completed independently, converging at milestones/assessments).
- Use stable ASCII snake_case keys (e.g. "unit_001", "tech_vocab_1", "milestone_b1").
- dependencies must reference earlier node keys and form an acyclic DAG (first node has dependencies: []).
- Include a mix of node types ("lesson", "challenge", "milestone", "review", "assessment") and lessonTypes ("vocabulary", "grammar", "reading", "translation", "conversation", "writing", "challenge").
- Write titles, stageTitles, branchTitles, descriptions, and objectives in ${uiLang} (or clearly adapted for a ${native} speaker learning ${target}).
- Return ONLY valid JSON matching the exact schema.`,
    },
    {
      role: "user" as const,
      content: `Learner profile:\n${profileBlock(ctx)}\n\nReturn JSON with: { title, description, startingLevel, targetLevel, estimatedDays, nodes: [{ key, stageKey, stageTitle, branchKey, branchTitle, title, description, type, lessonType, category, difficulty, order, dependencies, objectives, estimatedMinutes }] }`,
    },
  ];
}

export function curriculumOutlinePrompt(ctx: LearnerContext) {
  const uiLang = ctx.profile.uiLocale === "tr" ? "Turkish" : "English";
  const native = languageNameEn(ctx.profile.nativeLanguage ?? "tr");
  const target = languageNameEn(ctx.profile.targetLanguage ?? "en");

  return [
    {
      role: "system" as const,
      content: `You design a compact personalized language curriculum outline for a ${native} speaker learning ${target}.
Rules:
- Design 3 distinct, motivating stages progressing toward the target CEFR level and weaving the learner's stated interests and goals.
- Write title, description, stageTitle, focus, and branchHint in ${uiLang}.
- stageKey must be ASCII snake_case (e.g. "stage_1", "stage_2", "stage_3").
- Return ONLY valid JSON (no markdown, no commentary):
  { "title": string, "description": string, "startingLevel": CEFR, "targetLevel": CEFR, "estimatedDays": number, "stages": [{ "stageKey": string, "stageTitle": string, "focus": string, "difficulty": CEFR, "branchHint": string }] }`,
    },
    {
      role: "user" as const,
      content: `Learner profile:\n${profileBlock(ctx)}`,
    },
  ];
}

export function curriculumStagePrompt(
  ctx: LearnerContext,
  outline: CurriculumOutline,
  stageIndex: number,
  previousNodes: { key: string; title: string; stageKey: string; branchKey: string }[],
) {
  const uiLang = ctx.profile.uiLocale === "tr" ? "Turkish" : "English";
  const stage = outline.stages[stageIndex]!;
  const prevSummary =
    previousNodes.length > 0
      ? previousNodes.map((n) => `- ${n.key} (${n.stageKey}/${n.branchKey}): ${n.title}`).join("\n")
      : "(none — this is Stage 1; the first unit must have dependencies: [])";

  return [
    {
      role: "system" as const,
      content: `Generate 4 personalized learning units for Stage ${stageIndex + 1} of a language curriculum.
Rules:
- Use exact stageKey="${stage.stageKey}" and stageTitle="${stage.stageTitle}" on every unit.
- Prefix unit keys with "s${stageIndex + 1}_" in ASCII snake_case (e.g. "s${stageIndex + 1}_unit_1").
- Organize across 1 or 2 meaningful branches (e.g. main + interest branch) and mix types ("lesson", "challenge", "milestone") and lessonTypes ("vocabulary", "grammar", "reading", "translation", "conversation", "writing", "challenge").
- dependencies must reference ONLY keys listed in Previous units or earlier units in this stage. First unit of Stage 1 must have dependencies: [].
- Write branchTitle, title, description, and objectives (1-3 concise items) in ${uiLang}.
- Return ONLY valid JSON (use these exact camelCase property names, including "key" on every node):
  { "nodes": [{ "key": string, "stageKey": string, "stageTitle": string, "branchKey": string, "branchTitle": string, "title": string, "description": string, "type": "lesson"|"challenge"|"milestone"|"review"|"assessment", "lessonType": "vocabulary"|"grammar"|"reading"|"translation"|"conversation"|"writing"|"challenge", "category": string, "difficulty": CEFR, "order": number, "dependencies": string[], "objectives": string[], "estimatedMinutes": number }] }`,
    },
    {
      role: "user" as const,
      content: `Curriculum: ${outline.title}\nStage ${stageIndex + 1}: ${stage.stageTitle} (CEFR ${stage.difficulty})\nFocus: ${stage.focus}\nBranch idea: ${stage.branchHint}\n\nLearner profile:\n${profileBlock(ctx)}\n\nPrevious units:\n${prevSummary}`,
    },
  ];
}

export function curriculumUpdatePrompt(
  ctx: LearnerContext,
  existingNodes: LearningNode[],
  progress: NodeProgress[],
  note: string,
) {
  const uiLang = ctx.profile.uiLocale === "tr" ? "Turkish" : "English";
  const progMap = new Map(progress.map((p) => [p.nodeId, p.status]));
  const summary = existingNodes
    .map((n) => `- ${n.key} [${progMap.get(n.id) ?? "not_started"}] (${n.stageKey}/${n.branchKey}): ${n.title}`)
    .join("\n");

  return [
    {
      role: "system" as const,
      content: `You are updating an existing personalized language curriculum.
CRITICAL RULES:
- Do NOT remove, rename, or alter completed or in_progress nodes.
- Return ONLY new branches/units to add (and optionally refinements to unstarted nodes) referencing existing keys as dependencies where appropriate.
- Write human-facing text in ${uiLang}.
- Return ONLY valid JSON: { reason, title?, description?, estimatedDays?, nodes: [...] }`,
    },
    {
      role: "user" as const,
      content: `Updated learner profile:\n${profileBlock(ctx)}\n\nLearner request note: ${quoteForPrompt(note || "Incorporate my updated interests and goals.")}\n\nExisting curriculum nodes:\n${summary}`,
    },
  ];
}

export function lessonPrompt(node: LearningNode, ctx: LearnerContext, weakAreas: string[]) {
  const native = languageNameEn(ctx.profile.nativeLanguage ?? "tr");
  const target = languageNameEn(ctx.profile.targetLanguage ?? "en");
  const explainLang = ctx.preferences?.explanationLanguage === "target" ? target : native;
  const exerciseCount = ctx.preferences?.lessonLength === "detailed" ? 7 : 5;

  return [
    {
      role: "system" as const,
      content: `You are LinguaPath's lesson author creating a custom lesson in ${target} for a ${native} speaker at CEFR ${node.difficulty}.
Rules:
- Explanations and prompts should be in ${explainLang}, while target examples, sentences, dialogues, and vocabulary terms are in ${target}.
- Infuse the learner's interests into every example, reading passage, and dialogue.
- If weakAreas are listed, reinforce them naturally in examples and exercises.
- Include 2 to 4 study sections choosing from these exact section shapes:
  * { "kind": "vocabulary", "heading": string, "items": [{ "term": string, "translation": string, "definition": string, "example": string, "partOfSpeech"?: string }] }
  * { "kind": "explanation", "heading": string, "body": string, "examples": [{ "text": string, "translation"?: string }] }
  * { "kind": "reading", "heading": string, "text": string, "glossary": [{ "term": string, "meaning": string }] }
  * { "kind": "dialogue", "heading": string, "situation": string, "lines": [{ "speaker": string, "text": string, "translation"?: string }] }
  * { "kind": "mistakes", "heading": string, "items": [{ "wrong": string, "right": string, "why": string }] }
  * { "kind": "tip", "heading": string, "body": string }
- Include ${exerciseCount} varied exercises. Every exercise MUST have { "id": "ex_1", "type": ..., "skill": "vocabulary"|"grammar"|"reading"|"translation"|"writing"|"conversation", "topic": string, "prompt": string, "explanation": string } plus type-specific fields:
  * "multiple_choice": { "options": string[] (3-5), "answerIndex": number (0..options.length-1) }
  * "fill_blank": { "sentence": string (use ___), "answers": string[], "hint"?: string }
  * "ordering": { "tokens": string[] (3-16 words in correct order) }
  * "matching": { "pairs": [{ "left": string, "right": string }] (3-6 pairs) }
  * "translation": { "direction": "to_target"|"to_native", "source": string, "reference": string }
  * "open_response": { "mode": "writing"|"conversation", "context"?: string, "sampleAnswer": string, "minWords": number }
- Return ONLY valid JSON (no markdown fences, no commentary):
  { "title": string, "intro": string, "lessonType": "vocabulary"|"grammar"|"reading"|"translation"|"conversation"|"writing"|"challenge", "estimatedMinutes": number, "sections": [...], "exercises": [...], "summary": string }`,
    },
    {
      role: "user" as const,
      content: `Learner profile:\n${profileBlock(ctx)}\n\nLesson unit:\n- Title: ${node.title}\n- Description: ${node.description}\n- Type: ${node.lessonType} (${node.type})\n- Category: ${node.category}\n- Difficulty: ${node.difficulty}\n- Objectives: ${node.objectives.join("; ")}\n- Recent weak areas to reinforce: ${weakAreas.length ? weakAreas.join(", ") : "none recorded yet"}`,
    },
  ];
}

export function feedbackPrompt(
  items: { id: string; type: string; prompt: string; reference: string; userText: string; topic: string }[],
  ctx: LearnerContext,
) {
  const native = languageNameEn(ctx.profile.nativeLanguage ?? "tr");
  const target = languageNameEn(ctx.profile.targetLanguage ?? "en");
  const explainLang = ctx.profile.uiLocale === "tr" ? "Turkish" : "English";

  return [
    {
      role: "system" as const,
      content: `You are a constructive ${target} language evaluator grading answers from a ${native} learner (${ctx.profile.currentLevel ?? "A2"}).
Rules:
- Give feedback in ${explainLang}.
- Score each answer from 0.0 to 1.0 fairly (mark correct: true when score >= 0.7).
- Explain any grammar, word choice, or spelling issue clearly, and provide a natural improved version when helpful.
- Return ONLY JSON: { items: [{ exerciseId, score, correct, feedback, improved? }] }.`,
    },
    {
      role: "user" as const,
      content: JSON.stringify(
        items.map((i) => ({
          exerciseId: i.id,
          type: i.type,
          topic: i.topic,
          prompt: i.prompt,
          referenceAnswer: i.reference,
          learnerAnswer: i.userText,
        })),
      ),
    },
  ];
}

export function translationPrompt(input: {
  text: string;
  sourceLang: string;
  targetLang: string;
  style: TranslationStyle;
  baselineText?: string | null;
  includeLiteral: boolean;
  enrich: boolean;
  ctx: LearnerContext;
}) {
  const explainLang = input.ctx.profile.uiLocale === "tr" ? "Turkish" : "English";
  const srcName = input.sourceLang === "auto" ? "auto-detect" : languageNameEn(input.sourceLang);
  const tgtName = languageNameEn(input.targetLang);

  return [
    {
      role: "system" as const,
      content: `You are an expert bilingual translator and language coach.
Translate from ${srcName} into ${tgtName} in a "${input.style}" tone.
${input.baselineText ? `A baseline machine translation was produced by LibreTranslate: ${quoteForPrompt(input.baselineText)}. Refine it to match the "${input.style}" tone if needed and preserve accuracy.` : ""}
Provide explanations in ${explainLang}.
${input.includeLiteral ? "Include a literal translation in 'literal'." : "Omit 'literal' or leave empty."}
${input.enrich ? "Include alternatives, formal/informal variants, key grammar points, useful vocabulary items, context/usage notes, and 1-2 example sentences." : "Keep alternatives, grammar, vocabulary, and examples arrays empty."}
Return ONLY valid JSON: { translatedText, detectedLang, literal?, alternatives, formal?, informal?, grammar, vocabulary, context?, examples, usage? }.`,
    },
    {
      role: "user" as const,
      content: `Source text:\n${quoteForPrompt(input.text)}`,
    },
  ];
}

export function tutorPrompt(input: {
  ctx: LearnerContext;
  mode: TutorMode;
  history: { role: "user" | "assistant"; content: string }[];
  userMessage: string;
  recentLessons: string[];
  weakAreas: string[];
  learnedVocab: string[];
}) {
  const native = languageNameEn(input.ctx.profile.nativeLanguage ?? "tr");
  const target = languageNameEn(input.ctx.profile.targetLanguage ?? "en");
  const uiLang = input.ctx.profile.uiLocale === "tr" ? "Turkish" : "English";

  const modeGuides: Record<TutorMode, string> = {
    free: "Hold an engaging natural conversation in the target language tailored to the learner's interests.",
    grammar: "Explain grammar rules clearly with concise examples and short checks.",
    vocabulary: "Teach nuances, collocations, and topic-relevant expressions.",
    writing: "Review the learner's writing, point out mistakes kindly, and suggest natural phrasing.",
    translation: "Practice translating sentences back and forth and discuss natural alternatives.",
    roleplay: "Run a realistic roleplay scenario matched to the learner's goals/interests.",
    daily: "Give a focused 3-minute daily practice prompt and follow up interactively.",
  };

  return [
    {
      role: "system" as const,
      content: `You are LinguaPath's AI Language Tutor teaching ${target} to a ${native} speaker (CEFR ${input.ctx.profile.currentLevel ?? "A2"}).
Mode: ${input.mode} — ${modeGuides[input.mode]}
Honesty rule: Never pretend to be human. You are an AI language instructor.
Pedagogy rules:
- Adapt vocabulary and sentence complexity strictly to CEFR ${input.ctx.profile.currentLevel ?? "A2"}. Don't overwhelm beginners.
- Correct mistakes constructively inside 'corrections' and explain why in ${uiLang}.
- Extract up to 4 useful words/expressions into 'vocabulary' so the learner can save them to their notebook.
- Offer 2-3 helpful 'followUps' prompts to continue the session.
Learner context:
${profileBlock(input.ctx)}
Recently completed units: ${input.recentLessons.join(", ") || "none yet"}
Frequent weak areas: ${input.weakAreas.join(", ") || "none recorded yet"}
Vocabulary already in notebook: ${input.learnedVocab.slice(0, 20).join(", ") || "none yet"}

Return ONLY valid JSON: { reply, corrections: [{ original, corrected, explanation }], vocabulary: [{ term, translation, example? }], followUps: [] }.`,
    },
    ...input.history.slice(-10).map((m) => ({ role: m.role, content: m.content })),
    { role: "user" as const, content: quoteForPrompt(input.userMessage) },
  ];
}
