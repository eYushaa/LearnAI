import test from "node:test";
import assert from "node:assert/strict";
import { extractJson } from "../lib/ai/json.ts";
import {
  computeNodeStates,
  mergeCurriculumUpdate,
  normalizeCurriculumNodes,
  type RawCurriculumNode,
} from "../lib/services/progression.ts";
import { scheduleReview } from "../lib/services/srs.ts";
import { nextStreak } from "../lib/services/streak-pure.ts";
import { gradeDeterministicExercise } from "../lib/services/grading-pure.ts";
import {
  normalizeDatamuseResponse,
  normalizeDictionaryResponse,
  normalizeOpenLibraryResponse,
  normalizeWiktionaryResponse,
  stripHtml,
} from "../lib/external/open-apis-pure.ts";
import { deterministicUuid, signSignedPayload, verifySignedPayload } from "../lib/auth/demo-token.ts";
import { CurriculumOutlineSchema, CurriculumStageUnitsSchema, LessonContentSchema } from "../lib/ai/schemas.ts";
import {
  decryptUserModels,
  encryptUserModels,
  maskApiKey,
  orderEndpointsByCooldown,
  parseEnvModelEndpoints,
  validateEndpointBaseUrl,
  type AIModelEndpoint,
} from "../lib/ai/models-pure.ts";
import type { LearningNode, NodeProgress } from "../lib/types.ts";

test("extractJson parses fenced, wrapped, and trailing-comma JSON", () => {
  const fenced = "Here you go:\n```json\n{\"a\": 1, \"b\": [2, 3,]}\n```\nHope that helps!";
  assert.deepEqual(extractJson(fenced), { a: 1, b: [2, 3] });
});

test("normalizeCurriculumNodes breaks cycles and computes non-overlapping positions", () => {
  const raw: RawCurriculumNode[] = [
    {
      key: "unit_a",
      stageKey: "s1",
      stageTitle: "Stage 1",
      branchKey: "main",
      branchTitle: "Core",
      title: "Unit A",
      description: "First unit",
      type: "lesson",
      lessonType: "vocabulary",
      category: "tech",
      difficulty: "A2",
      order: 1,
      dependencies: ["unit_b"], // cycle!
      objectives: ["Obj 1"],
      estimatedMinutes: 12,
    },
    {
      key: "unit_b",
      stageKey: "s1",
      stageTitle: "Stage 1",
      branchKey: "main",
      branchTitle: "Core",
      title: "Unit B",
      description: "Second unit",
      type: "lesson",
      lessonType: "grammar",
      category: "tech",
      difficulty: "A2",
      order: 2,
      dependencies: ["unit_a", "non_existent"],
      objectives: ["Obj 2"],
      estimatedMinutes: 15,
    },
  ];

  const normalized = normalizeCurriculumNodes(raw, 1);
  assert.equal(normalized.length, 2);
  // Cycle must be broken and unknown references dropped.
  const a = normalized.find((n) => n.key === "unit_a")!;
  const b = normalized.find((n) => n.key === "unit_b")!;
  assert.ok(!(a.dependencies.includes("unit_b") && b.dependencies.includes("unit_a")));
  assert.ok(!b.dependencies.includes("non_existent"));
});

test("computeNodeStates enforces prerequisites and calculates progress", () => {
  const nodes: LearningNode[] = [
    {
      id: "n1",
      pathId: "p1",
      userId: "u1",
      key: "k1",
      stageKey: "s1",
      stageTitle: "S1",
      branchKey: "b1",
      branchTitle: "B1",
      title: "Intro",
      description: "Desc",
      type: "lesson",
      lessonType: "vocabulary",
      category: "tech",
      difficulty: "A2",
      order: 1,
      positionX: 0,
      positionY: 0,
      dependencies: [],
      objectives: ["O1"],
      estimatedMinutes: 10,
      addedInVersion: 1,
      createdAt: "2026-01-01T00:00:00Z",
    },
    {
      id: "n2",
      pathId: "p1",
      userId: "u1",
      key: "k2",
      stageKey: "s1",
      stageTitle: "S1",
      branchKey: "b1",
      branchTitle: "B1",
      title: "Next",
      description: "Desc",
      type: "lesson",
      lessonType: "grammar",
      category: "tech",
      difficulty: "B1",
      order: 2,
      positionX: 0,
      positionY: 160,
      dependencies: ["k1"],
      objectives: ["O2"],
      estimatedMinutes: 15,
      addedInVersion: 1,
      createdAt: "2026-01-01T00:00:00Z",
    },
  ];

  const initial = computeNodeStates(nodes, [], "A2");
  assert.equal(initial.nodes[0]!.status, "available");
  assert.equal(initial.nodes[1]!.status, "locked");
  assert.deepEqual(initial.nodes[1]!.missingPrerequisites, ["Intro"]);
  assert.equal(initial.summary.percent, 0);

  const progress: NodeProgress[] = [
    { userId: "u1", nodeId: "n1", status: "completed", bestScore: 90, attempts: 1, startedAt: "", completedAt: "" },
  ];
  const after = computeNodeStates(nodes, progress, "A2");
  assert.equal(after.nodes[0]!.status, "completed");
  assert.equal(after.nodes[1]!.status, "available");
  assert.equal(after.summary.percent, 50);
  assert.equal(after.summary.remainingMinutes, 15);
});

test("mergeCurriculumUpdate preserves completed nodes untouched", () => {
  const existing: LearningNode[] = [
    {
      id: "n1",
      pathId: "p1",
      userId: "u1",
      key: "k1",
      stageKey: "s1",
      stageTitle: "S1",
      branchKey: "b1",
      branchTitle: "B1",
      title: "Completed Title",
      description: "Original",
      type: "lesson",
      lessonType: "vocabulary",
      category: "tech",
      difficulty: "A2",
      order: 1,
      positionX: 0,
      positionY: 0,
      dependencies: [],
      objectives: ["O1"],
      estimatedMinutes: 10,
      addedInVersion: 1,
      createdAt: "",
    },
  ];
  const prog: NodeProgress[] = [
    { userId: "u1", nodeId: "n1", status: "completed", bestScore: 100, attempts: 1, startedAt: "", completedAt: "" },
  ];
  const incoming: RawCurriculumNode[] = [
    {
      key: "k1",
      stageKey: "s1",
      stageTitle: "S1",
      branchKey: "b1",
      branchTitle: "B1",
      title: "AI Tried To Overwrite",
      description: "Nope",
      type: "lesson",
      lessonType: "grammar",
      category: "tech",
      difficulty: "B1",
      order: 1,
      dependencies: [],
      objectives: ["X"],
      estimatedMinutes: 10,
    },
    {
      key: "k_new",
      stageKey: "s2",
      stageTitle: "S2",
      branchKey: "b2",
      branchTitle: "Gaming",
      title: "New Branch Unit",
      description: "Added",
      type: "lesson",
      lessonType: "conversation",
      category: "gaming",
      difficulty: "B1",
      order: 2,
      dependencies: ["k1"],
      objectives: ["O2"],
      estimatedMinutes: 12,
    },
  ];

  const merged = mergeCurriculumUpdate(existing, prog, incoming, 2);
  const k1 = merged.find((n) => n.key === "k1")!;
  const kNew = merged.find((n) => n.key === "k_new")!;
  assert.equal(k1.title, "Completed Title");
  assert.equal(k1.addedInVersion, 1);
  assert.equal(kNew.addedInVersion, 2);
});

test("scheduleReview advances SM-2 intervals and reaches mastered", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  const r1 = scheduleReview({ easeFactor: 2.5, intervalDays: 0, repetitions: 0, lapses: 0, status: "new" }, 2, now);
  assert.equal(r1.intervalDays, 1);
  assert.equal(r1.status, "learning");

  const r2 = scheduleReview(r1, 2, now);
  assert.equal(r2.intervalDays, 6);
  assert.equal(r2.status, "review");

  const r3 = scheduleReview(r2, 3, now);
  assert.ok(r3.intervalDays >= 20);

  const r4 = scheduleReview(r3, 2, now);
  assert.equal(r4.status, "mastered");

  const lapsed = scheduleReview(r4, 0, now);
  assert.equal(lapsed.repetitions, 0);
  assert.equal(lapsed.lapses, 1);
  assert.equal(lapsed.intervalDays, 0.5);
});

test("nextStreak increments on consecutive UTC days and resets after a gap", () => {
  const s1 = nextStreak({ current: 0, longest: 0, lastActiveDay: null }, "2026-05-01");
  assert.equal(s1.current, 1);
  const s2 = nextStreak(s1, "2026-05-02");
  assert.equal(s2.current, 2);
  assert.equal(s2.longest, 2);
  const s3 = nextStreak(s2, "2026-05-02");
  assert.equal(s3.current, 2);
  const s4 = nextStreak(s3, "2026-05-05");
  assert.equal(s4.current, 1);
  assert.equal(s4.longest, 2);
});

test("gradeDeterministicExercise grades multiple_choice, fill_blank, ordering, and matching", () => {
  const mc = gradeDeterministicExercise(
    {
      id: "e1",
      type: "multiple_choice",
      skill: "vocabulary",
      topic: "core",
      prompt: "Pick",
      explanation: "Exp",
      options: ["A", "B", "C"],
      answerIndex: 1,
    },
    { exerciseId: "e1", type: "multiple_choice", choice: "b" },
  );
  assert.equal(mc.correct, true);

  const fb = gradeDeterministicExercise(
    {
      id: "e2",
      type: "fill_blank",
      skill: "grammar",
      topic: "tense",
      prompt: "Fill",
      explanation: "Exp",
      sentence: "We ___ code.",
      answers: ["write"],
    },
    { exerciseId: "e2", type: "fill_blank", text: "Write!" },
  );
  assert.equal(fb.correct, true);

  const ord = gradeDeterministicExercise(
    {
      id: "e3",
      type: "ordering",
      skill: "grammar",
      topic: "order",
      prompt: "Order",
      explanation: "Exp",
      tokens: ["We", "ship", "clean", "code"],
    },
    { exerciseId: "e3", type: "ordering", tokens: ["We", "ship", "clean", "code"] },
  );
  assert.equal(ord.correct, true);

  const mat = gradeDeterministicExercise(
    {
      id: "e4",
      type: "matching",
      skill: "vocabulary",
      topic: "pairs",
      prompt: "Match",
      explanation: "Exp",
      pairs: [
        { left: "a", right: "1" },
        { left: "b", right: "2" },
      ],
    },
    {
      exerciseId: "e4",
      type: "matching",
      pairs: [
        { left: "a", right: "1" },
        { left: "b", right: "wrong" },
      ],
    },
  );
  assert.equal(mat.correct, false);
  assert.equal(mat.score, 0.5);
});

test("normalizeDictionaryResponse extracts phonetic, audioUrl, and meanings", () => {
  const normalized = normalizeDictionaryResponse([
    {
      word: "algorithm",
      phonetic: "/ˈælɡəɹɪðəm/",
      phonetics: [{ audio: "" }, { audio: "https://api.dictionaryapi.dev/media/pronunciations/en/algorithm.mp3" }],
      meanings: [
        {
          partOfSpeech: "noun",
          definitions: [
            {
              definition: "A well-defined procedure to solve a problem.",
              example: "Sorting uses an efficient algorithm.",
              synonyms: ["procedure", "method"],
              antonyms: [],
            },
          ],
        },
      ],
    },
  ]);

  assert.ok(normalized);
  assert.equal(normalized.word, "algorithm");
  assert.equal(normalized.phonetic, "/ˈælɡəɹɪðəm/");
  assert.equal(normalized.audioUrl, "https://api.dictionaryapi.dev/media/pronunciations/en/algorithm.mp3");
  assert.equal(normalized.meanings[0]!.partOfSpeech, "noun");
  assert.deepEqual(normalized.meanings[0]!.definitions[0]!.synonyms, ["procedure", "method"]);
  assert.equal(normalizeDictionaryResponse([]), null);
});

test("normalizeOpenLibraryResponse maps docs into OpenBookItem cards", () => {
  const books = normalizeOpenLibraryResponse({
    docs: [
      {
        key: "/works/OL123W",
        title: "Clean Architecture",
        author_name: ["Robert C. Martin"],
        first_publish_year: 2017,
        edition_count: 14,
        cover_i: 99999,
        subject: ["Software engineering", "Computers"],
      },
    ],
  });

  assert.equal(books.length, 1);
  assert.equal(books[0]!.title, "Clean Architecture");
  assert.equal(books[0]!.coverUrl, "https://covers.openlibrary.org/b/id/99999-M.jpg");
  assert.equal(books[0]!.openLibraryUrl, "https://openlibrary.org/works/OL123W");
});

test("signSignedPayload verifies valid payloads, rejects tampering, and deterministicUuid is stable", () => {
  const token = signSignedPayload({ id: "u1", email: "a@b.com" });
  const parsed = verifySignedPayload<{ id: string; email: string }>(token);
  assert.deepEqual(parsed, { id: "u1", email: "a@b.com" });
  assert.equal(verifySignedPayload(token + "x"), null);
  assert.equal(deterministicUuid("user1:path"), deterministicUuid("user1:path"));
  assert.notEqual(deterministicUuid("user1:path"), deterministicUuid("user2:path"));
});

test("stripHtml cleans tags and decodes entities", () => {
  assert.equal(
    stripHtml("<span>Lasting &amp; fleeting&#39;s &quot;moment&quot;&nbsp;here.</span>"),
    `Lasting & fleeting's "moment" here.`,
  );
});

test("normalizeWiktionaryResponse extracts meanings and examples without HTML", () => {
  const entry = normalizeWiktionaryResponse("ephemeral", {
    en: [
      {
        partOfSpeech: "Adjective",
        definitions: [
          {
            definition: "Lasting for a <a href='/wiki/short'>short</a> period of time.",
            examples: ["<i>ephemeral</i> fame &amp; fortune"],
          },
        ],
      },
    ],
  });

  assert.ok(entry);
  assert.equal(entry.word, "ephemeral");
  assert.equal(entry.meanings[0]!.partOfSpeech, "Adjective");
  assert.equal(entry.meanings[0]!.definitions[0]!.definition, "Lasting for a short period of time.");
  assert.equal(entry.meanings[0]!.definitions[0]!.example, "ephemeral fame & fortune");
  assert.equal(normalizeWiktionaryResponse("ephemeral", { en: [] }), null);
});

test("normalizeDatamuseResponse maps POS tags and verifies exact word match", () => {
  const entry = normalizeDatamuseResponse("ephemeral", [
    {
      word: "ephemeral",
      defs: ["adj\tLasting a very short time.", "n\tAnything short-lived."],
    },
  ]);

  assert.ok(entry);
  assert.equal(entry.word, "ephemeral");
  assert.equal(entry.meanings[0]!.partOfSpeech, "adjective");
  assert.equal(entry.meanings[0]!.definitions[0]!.definition, "Lasting a very short time.");
  assert.equal(entry.meanings[1]!.partOfSpeech, "noun");
  assert.equal(normalizeDatamuseResponse("ephemeral", [{ word: "other", defs: ["n\tNope"] }]), null);
});

test("parseEnvModelEndpoints supports comma-separated, fallback, numbered providers, and deduplication", () => {
  const endpoints = parseEnvModelEndpoints({
    AI_BASE_URL: "https://openrouter.ai/api/v1/",
    AI_API_KEY: "sk-primary-1234",
    AI_MODEL: "model-a, model-b",
    AI_FALLBACK_MODELS: "model-b, model-c",
    AI_PROVIDER_2_LABEL: "Groq Backup",
    AI_PROVIDER_2_BASE_URL: "https://api.groq.com/openai/v1",
    AI_PROVIDER_2_API_KEY: "gsk-secret",
    AI_PROVIDER_2_MODEL: "llama-3.3-70b",
    AI_PROVIDERS_JSON: JSON.stringify([
      { label: "JSON DeepSeek", baseUrl: "https://api.deepseek.com/v1", apiKey: "ds-1", model: "deepseek-chat" },
    ]),
  });

  assert.equal(endpoints.length, 5);
  assert.deepEqual(
    endpoints.map((e) => `${e.baseUrl}|${e.model}`),
    [
      "https://openrouter.ai/api/v1|model-a",
      "https://openrouter.ai/api/v1|model-b",
      "https://openrouter.ai/api/v1|model-c",
      "https://api.groq.com/openai/v1|llama-3.3-70b",
      "https://api.deepseek.com/v1|deepseek-chat",
    ],
  );
  assert.equal(endpoints[3]!.label, "Groq Backup");
});

test("encryptUserModels and decryptUserModels round-trip safely and reject tampering", () => {
  const secret = "test-secret-123";
  const models = [
    {
      id: "m1",
      label: "Primary",
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "sk-secret-abcd",
      model: "google/gemini-2.5-flash",
      enabled: true,
    },
  ];
  const token = encryptUserModels(models, secret);
  assert.deepEqual(decryptUserModels(token, secret), models);
  assert.deepEqual(decryptUserModels(token + "x", secret), []);
  assert.deepEqual(decryptUserModels(token, "wrong-secret"), []);
});

test("validateEndpointBaseUrl allows valid URLs and blocks metadata/non-http hosts", () => {
  assert.equal(validateEndpointBaseUrl("https://api.openai.com/v1/").ok, true);
  assert.equal(validateEndpointBaseUrl("http://localhost:11434/v1").ok, true);
  assert.equal(validateEndpointBaseUrl("http://169.254.169.254/latest").ok, false);
  assert.equal(validateEndpointBaseUrl("http://metadata.google.internal").ok, false);
  assert.equal(validateEndpointBaseUrl("file:///etc/passwd").ok, false);
  assert.equal(maskApiKey("sk-1234567890abcd"), "sk-1…abcd");
  assert.equal(maskApiKey("short"), "••••");
  assert.equal(maskApiKey(""), null);
});

test("orderEndpointsByCooldown prioritizes healthy models and orders cooled models by soonest expiry", () => {
  const mk = (id: string, model: string): AIModelEndpoint => ({
    id,
    label: id,
    baseUrl: "https://api.openai.com/v1",
    apiKey: "k",
    model,
    enabled: true,
    source: "user",
  });
  const m1 = mk("1", "m1");
  const m2 = mk("2", "m2");
  const m3 = mk("3", "m3");
  const now = 10000;
  const cooldowns = new Map<string, number>([
    ["https://api.openai.com/v1|m1", now + 40000],
    ["https://api.openai.com/v1|m2", now + 10000],
  ]);

  const ordered = orderEndpointsByCooldown([m1, m2, m3], cooldowns, now);
  assert.deepEqual(
    ordered.map((m) => m.id),
    ["3", "2", "1"],
  );
});

test("extractJson ignores <think> reasoning blocks with braces before parsing real JSON", () => {
  const output = "<think>Let me analyze {fake: true} and plan carefully.</think>\n```json\n{\"ok\": true, \"count\": 2}\n```";
  assert.deepEqual(extractJson(output), { ok: true, count: 2 });
});

test("validateEndpointBaseUrl strips trailing /chat/completions suffix cleanly", () => {
  const res = validateEndpointBaseUrl("https://api.evren.example/v1/chat/completions/");
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.url, "https://api.evren.example/v1");
  }
});

test("normalizeCurriculumNodes combines multiple staged batches into a valid ordered tree", () => {
  const stage1: RawCurriculumNode[] = [
    {
      key: "s1_unit_1",
      stageKey: "stage_1",
      stageTitle: "Stage 1",
      branchKey: "main",
      branchTitle: "Core",
      title: "Stage 1 Intro",
      description: "First unit",
      type: "lesson",
      lessonType: "vocabulary",
      category: "core",
      difficulty: "B1",
      order: 1,
      dependencies: [],
      objectives: ["Obj 1"],
      estimatedMinutes: 12,
    },
  ];
  const stage2: RawCurriculumNode[] = [
    {
      key: "s2_unit_1",
      stageKey: "stage_2",
      stageTitle: "Stage 2",
      branchKey: "cyber",
      branchTitle: "Cybersecurity",
      title: "Security Briefings",
      description: "Second stage unit",
      type: "challenge",
      lessonType: "reading",
      category: "cybersecurity",
      difficulty: "B2",
      order: 2,
      dependencies: ["s1_unit_1"],
      objectives: ["Obj 2"],
      estimatedMinutes: 15,
    },
  ];

  const normalized = normalizeCurriculumNodes([...stage1, ...stage2], 1);
  assert.equal(normalized.length, 2);
  assert.deepEqual(normalized[1]!.dependencies, ["s1_unit_1"]);
  assert.ok(normalized[1]!.positionY > normalized[0]!.positionY);
});

test("CurriculumOutlineSchema and CurriculumStageUnitsSchema validate staged generation payloads", () => {
  const outline = CurriculumOutlineSchema.parse({
    title: "Siber Güvenlik İngilizcesi",
    description: "Teknik metinler ve pratik diyaloglarla B1 -> B2.",
    startingLevel: "B1",
    targetLevel: "B2",
    estimatedDays: 45,
    stages: [
      {
        stageKey: "stage_1",
        stageTitle: "Temel Kavramlar",
        focus: "Ağ ve güvenlik terimleri",
        difficulty: "B1",
        branchHint: "Siber Güvenlik",
      },
      {
        stageKey: "stage_2",
        stageTitle: "Teknik Okuma ve Diyalog",
        focus: "Olay analizi ve ekip iletişimi",
        difficulty: "B2",
        branchHint: "Profesyonel İletişim",
      },
    ],
  });
  assert.equal(outline.stages.length, 2);

  const stageUnits = CurriculumStageUnitsSchema.parse({
    nodes: [
      {
        key: "s1_unit_1",
        stageKey: "stage_1",
        stageTitle: "Temel Kavramlar",
        branchKey: "security",
        branchTitle: "Siber Güvenlik",
        title: "Tehdit Analizi Terimleri",
        description: "Güvenlik raporlarındaki temel kelimeler.",
        type: "lesson",
        lessonType: "vocabulary",
        category: "security",
        difficulty: "B1",
        order: 1,
        dependencies: [],
        objectives: ["Temel kavramları tanımak"],
        estimatedMinutes: 15,
      },
      {
        key: "s1_unit_2",
        stageKey: "stage_1",
        stageTitle: "Temel Kavramlar",
        branchKey: "security",
        branchTitle: "Siber Güvenlik",
        title: "Olay Raporu Okuma",
        description: "Gerçek vaka özetlerini anlamak.",
        type: "lesson",
        lessonType: "reading",
        category: "security",
        difficulty: "B1",
        order: 2,
        dependencies: ["s1_unit_1"],
        objectives: ["Kısa raporları özetlemek"],
        estimatedMinutes: 15,
      },
    ],
  });
  assert.equal(stageUnits.nodes.length, 2);
});

test("CurriculumStageUnitsSchema and LessonContentSchema coerce LLM aliases and snake_case keys", () => {
  const coercedStage = CurriculumStageUnitsSchema.parse({
    units: [
      {
        id: "s1_u1",
        stage_key: "stage_1",
        stage_title: "Basics",
        title: "Security Vocabulary",
        lesson_type: "vocab",
        estimated_minutes: 10,
      },
      {
        title: "Incident Briefings",
        lesson_type: "speaking",
        dependencies: "s1_u1",
      },
    ],
  });
  assert.equal(coercedStage.nodes[0]!.key, "s1_u1");
  assert.equal(coercedStage.nodes[0]!.lessonType, "vocabulary");
  assert.equal(coercedStage.nodes[1]!.key, "incident_briefings");
  assert.equal(coercedStage.nodes[1]!.lessonType, "conversation");
  assert.deepEqual(coercedStage.nodes[1]!.dependencies, ["s1_u1"]);

  const coercedLesson = LessonContentSchema.parse({
    title: "Phishing Alerts",
    lesson_type: "vocab",
    sections: [
      {
        kind: "explanation",
        heading: "Key Concept",
        body: "Always verify sender domains carefully.",
      },
    ],
    exercises: [
      {
        type: "multiple_choice",
        skill: "vocab",
        prompt: "Pick the safe habit",
        options: ["Click links", "Verify sender", "Ignore updates"],
        answer_index: 1,
      },
      {
        type: "fill_blank",
        prompt: "Complete the rule",
        sentence: "Always ___ URLs.",
        answers: ["verify"],
      },
      {
        type: "translation",
        prompt: "Translate to English",
        direction: "native_to_target",
        source: "Şifreyi sıfırla.",
        reference: "Reset the password.",
      },
    ],
  });
  assert.equal(coercedLesson.lessonType, "vocabulary");
  assert.equal(coercedLesson.exercises[0]!.id, "ex_1");
  assert.equal(coercedLesson.exercises[0]!.type === "multiple_choice" && coercedLesson.exercises[0]!.answerIndex, 1);
  assert.equal(coercedLesson.exercises[2]!.type === "translation" && coercedLesson.exercises[2]!.direction, "to_target");
});

test("LessonContentSchema coerces choices, words, and {term, definition} aliases", () => {
  const coerced = LessonContentSchema.parse({
    title: "Network Alerts",
    lessonType: "vocabulary",
    sections: [
      {
        kind: "vocabulary",
        heading: "Terms",
        words: [
          { word: "firewall", meaning: "güvenlik duvarı", example: "Check the firewall logs." },
        ],
      },
    ],
    exercises: [
      {
        type: "mcq",
        prompt: "Choose the firewall action",
        choices: ["Allow all", "Block port", "Delete OS"],
        correctAnswer: "Block port",
      },
      {
        type: "order",
        prompt: "Order the sentence",
        words: ["Inspect", "every", "alert", "carefully"],
      },
      {
        type: "match",
        prompt: "Match terms",
        pairs: [
          { term: "log", definition: "kayıt" },
          { term: "port", definition: "bağlantı noktası" },
          { term: "patch", definition: "yama" },
        ],
      },
    ],
  });
  assert.equal(coerced.sections[0]!.kind === "vocabulary" && coerced.sections[0]!.items[0]!.term, "firewall");
  assert.equal(coerced.exercises[0]!.type === "multiple_choice" && coerced.exercises[0]!.answerIndex, 1);
  assert.equal(coerced.exercises[1]!.type === "ordering" && coerced.exercises[1]!.tokens.length, 4);
  assert.equal(coerced.exercises[2]!.type === "matching" && coerced.exercises[2]!.pairs[0]!.left, "log");
});

test("LessonContentSchema unwraps nested section and exercise objects", () => {
  const unwrapped = LessonContentSchema.parse({
    title: "Nested Test Lesson",
    lessonType: "vocabulary",
    sections: [
      {
        vocabulary: {
          heading: "Core Terms",
          items: [{ term: "latency", translation: "gecikme", definition: "delay", example: "Low latency matters." }],
        },
      },
    ],
    exercises: [
      {
        multiple_choice: {
          id: "ex_1",
          type: "multiple_choice",
          prompt: "Pick latency meaning",
          options: ["Speed", "Delay", "Bandwidth"],
          answerIndex: 1,
        },
      },
      {
        id: "ex_2",
        type: "fill_blank",
        fill_blank: {
          prompt: "Complete sentence",
          sentence: "Reduce network ___.",
          answers: ["latency"],
        },
      },
      {
        ordering: {
          prompt: "Order words",
          tokens: ["Check", "the", "server", "logs"],
        },
      },
    ],
  });
  assert.equal(unwrapped.sections[0]!.kind, "vocabulary");
  assert.equal(unwrapped.exercises[0]!.type === "multiple_choice" && unwrapped.exercises[0]!.options[1], "Delay");
  assert.equal(unwrapped.exercises[1]!.type === "fill_blank" && unwrapped.exercises[1]!.answers[0], "latency");
  assert.equal(unwrapped.exercises[2]!.type === "ordering" && unwrapped.exercises[2]!.tokens.length, 4);
});
