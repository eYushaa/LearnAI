import type { LearnerContext } from "@/lib/db/profile";
import { languageName } from "@/lib/languages";
import { normalizeAnswer } from "@/lib/security/sanitize";
import type { RawCurriculumNode } from "@/lib/services/progression";
import type {
  CefrLevel,
  Exercise,
  ExerciseResult,
  LearningNode,
  LessonContent,
  Recommendation,
  TranslationEnrichment,
  TranslationStyle,
  TutorMessageMeta,
  TutorMode,
} from "@/lib/types";

/**
 * Deterministic DEMO MODE generators.
 *
 * Used ONLY when no OpenAI-compatible AI provider is configured
 * (`!isAIConfigured()`). They adapt dynamically to the learner's chosen
 * native/target language, CEFR level, goals, and interests so every demo user
 * gets a coherent personalized preview rather than a single static template.
 */

function labelList(keys: string[], custom: string[], locale: "tr" | "en", map: Record<string, string>): string[] {
  const mapped = keys.map((k) => map[k] ?? k);
  return [...mapped, ...custom].filter(Boolean);
}

const GOAL_NAMES: Record<"tr" | "en", Record<string, string>> = {
  tr: {
    everyday: "Günlük İletişim",
    professional: "Profesyonel İletişim",
    academic: "Akademik Dil",
    travel: "Seyahat",
    books: "Kitap Okuma",
    movies: "Film ve Diziler",
    games: "Oyunlar",
    technology: "Teknoloji",
    writing: "Yazma",
    speaking: "Akıcı Konuşma",
    vocabulary: "Kelime Geliştirme",
  },
  en: {
    everyday: "Everyday Communication",
    professional: "Professional Communication",
    academic: "Academic Language",
    travel: "Travel",
    books: "Reading Books",
    movies: "Movies & Series",
    games: "Understanding Games",
    technology: "Technology",
    writing: "Writing",
    speaking: "Speaking Fluently",
    vocabulary: "Vocabulary Building",
  },
};

const INTEREST_NAMES: Record<"tr" | "en", Record<string, string>> = {
  tr: {
    technology: "Teknoloji",
    software: "Yazılım Geliştirme",
    computer_science: "Bilgisayar Bilimi",
    gaming: "Oyun Dünyası",
    history: "Tarih",
    literature: "Edebiyat",
    science: "Bilim",
    ai: "Yapay Zekâ",
    business: "İş Dünyası",
    movies: "Sinema",
    music: "Müzik",
    sports: "Spor",
    art: "Sanat",
    travel: "Seyahat",
    culture: "Kültür",
    philosophy: "Felsefe",
    daily_life: "Günlük Yaşam",
  },
  en: {
    technology: "Technology",
    software: "Software Development",
    computer_science: "Computer Science",
    gaming: "Gaming",
    history: "History",
    literature: "Literature",
    science: "Science",
    ai: "Artificial Intelligence",
    business: "Business",
    movies: "Movies",
    music: "Music",
    sports: "Sports",
    art: "Art",
    travel: "Travel",
    culture: "Culture",
    philosophy: "Philosophy",
    daily_life: "Daily Life",
  },
};

function nextCefr(level: CefrLevel): CefrLevel {
  const order: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const idx = order.indexOf(level);
  return order[Math.min(order.length - 1, idx + 1)] ?? level;
}

export function buildDemoCurriculum(ctx: LearnerContext): {
  title: string;
  description: string;
  startingLevel: CefrLevel;
  targetLevel: CefrLevel;
  estimatedDays: number;
  nodes: RawCurriculumNode[];
} {
  const loc = ctx.profile.uiLocale;
  const targetLang = languageName(ctx.profile.targetLanguage ?? "en", loc);
  const start = ctx.profile.currentLevel ?? "A1";
  const target = ctx.profile.targetLevel ?? "B2";
  const mid = nextCefr(start);
  const prefs = ctx.preferences;
  const interests = labelList(prefs?.interests ?? ["technology"], prefs?.customInterests ?? [], loc, INTEREST_NAMES[loc]);
  const goals = labelList(prefs?.goals ?? ["everyday"], prefs?.customGoals ?? [], loc, GOAL_NAMES[loc]);
  const topicA = interests[0] ?? (loc === "tr" ? "Günlük Yaşam" : "Daily Life");
  const topicB = interests[1] ?? goals[0] ?? (loc === "tr" ? "İletişim" : "Communication");
  const mins = prefs?.lessonLength === "detailed" ? 20 : 12;

  const isTr = loc === "tr";
  const nodes: RawCurriculumNode[] = [
    {
      key: "foundations_core",
      stageKey: "stage_1",
      stageTitle: isTr ? `${targetLang} Temelleri` : `${targetLang} Foundations`,
      branchKey: "core",
      branchTitle: isTr ? "Temel Yapılar" : "Core Structures",
      title: isTr ? "Temel Kalıplar ve Kendini Tanıtma" : "Core Patterns & Introductions",
      description: isTr
        ? `${topicA} bağlamında temel cümle kurma ve günlük ifadeler.`
        : `Building essential sentences and everyday expressions around ${topicA}.`,
      type: "lesson",
      lessonType: "vocabulary",
      category: "foundations",
      difficulty: start,
      order: 1,
      dependencies: [],
      objectives: isTr
        ? ["Temel tanışma ve günlük ifadeleri kullanmak", `${topicA} hakkında ilk cümleleri kurmak`]
        : ["Use core greetings and everyday phrases", `Form initial sentences about ${topicA}`],
      estimatedMinutes: mins,
    },
    {
      key: "foundations_grammar",
      stageKey: "stage_1",
      stageTitle: isTr ? `${targetLang} Temelleri` : `${targetLang} Foundations`,
      branchKey: "core",
      branchTitle: isTr ? "Temel Yapılar" : "Core Structures",
      title: isTr ? "Zamanlar ve Cümle Düzeni" : "Core Tenses & Word Order",
      description: isTr
        ? "Şimdiki ve geçmiş zaman yapılarıyla net ifadeler kurma."
        : "Forming clear present and past statements with accurate word order.",
      type: "lesson",
      lessonType: "grammar",
      category: "grammar",
      difficulty: start,
      order: 2,
      dependencies: ["foundations_core"],
      objectives: isTr
        ? ["Soru ve olumsuz cümle yapılarını kavramak", "Sık yapılan dizilim hatalarını önlemek"]
        : ["Master question and negative forms", "Avoid common word-order pitfalls"],
      estimatedMinutes: mins,
    },
    {
      key: "branch_a_vocab",
      stageKey: "stage_2",
      stageTitle: isTr ? "İlgi Alanı Dalları" : "Interest Branches",
      branchKey: "branch_a",
      branchTitle: topicA,
      title: isTr ? `${topicA}: Temel Terimler` : `${topicA}: Essential Vocabulary`,
      description: isTr
        ? `${topicA} ile ilgili sık kullanılan kelimeler ve doğal kalıplar.`
        : `High-frequency words and natural collocations in ${topicA}.`,
      type: "lesson",
      lessonType: "vocabulary",
      category: topicA.toLowerCase(),
      difficulty: start,
      order: 3,
      dependencies: ["foundations_grammar"],
      objectives: isTr
        ? [`${topicA} alanında 15+ temel ifadeyi tanımak`, "Gerçek cümlelerde kullanmak"]
        : [`Recognize 15+ key terms in ${topicA}`, "Use them in realistic sentences"],
      estimatedMinutes: mins,
    },
    {
      key: "branch_a_reading",
      stageKey: "stage_2",
      stageTitle: isTr ? "İlgi Alanı Dalları" : "Interest Branches",
      branchKey: "branch_a",
      branchTitle: topicA,
      title: isTr ? `${topicA} Okuma ve Anlama` : `${topicA} Reading Comprehension`,
      description: isTr
        ? `${topicA} üzerine seviyenize uygun kısa metin analizi.`
        : `Level-calibrated reading passage focused on ${topicA}.`,
      type: "lesson",
      lessonType: "reading",
      category: topicA.toLowerCase(),
      difficulty: mid,
      order: 4,
      dependencies: ["branch_a_vocab"],
      objectives: isTr
        ? ["Bağlamdan kelime anlamı çıkarmak", "Ana fikri ve detayları özetlemek"]
        : ["Infer vocabulary from context", "Summarize main ideas and details"],
      estimatedMinutes: mins + 3,
    },
    {
      key: "branch_b_conv",
      stageKey: "stage_2",
      stageTitle: isTr ? "İlgi Alanı Dalları" : "Interest Branches",
      branchKey: "branch_b",
      branchTitle: topicB,
      title: isTr ? `${topicB}: Gerçek Diyaloglar` : `${topicB}: Real-World Dialogues`,
      description: isTr
        ? `${topicB} ekseninde doğal diyaloglar ve tepki kalıpları.`
        : `Natural dialogues and conversational responses centered on ${topicB}.`,
      type: "lesson",
      lessonType: "conversation",
      category: topicB.toLowerCase(),
      difficulty: start,
      order: 5,
      dependencies: ["foundations_grammar"],
      objectives: isTr
        ? ["Soru sorma ve takip yanıtı verme", "Doğal konuşma akışını yakalamak"]
        : ["Ask follow-up questions naturally", "Respond smoothly in realistic exchanges"],
      estimatedMinutes: mins,
    },
    {
      key: "branch_b_translation",
      stageKey: "stage_2",
      stageTitle: isTr ? "İlgi Alanı Dalları" : "Interest Branches",
      branchKey: "branch_b",
      branchTitle: topicB,
      title: isTr ? `${topicB} Çeviri Pratiği` : `${topicB} Translation Practice`,
      description: isTr
        ? "Ana dil ile hedef dil arasında doğal ifadelerle çift yönlü çeviri."
        : "Two-way translation focusing on natural phrasing instead of literal word swaps.",
      type: "lesson",
      lessonType: "translation",
      category: topicB.toLowerCase(),
      difficulty: mid,
      order: 6,
      dependencies: ["branch_b_conv"],
      objectives: isTr
        ? ["Doğal ve birebir çeviri farkını görmek", "Cümle içi bağlaçları doğru kurmak"]
        : ["Distinguish natural vs. literal phrasing", "Use connectors accurately"],
      estimatedMinutes: mins,
    },
    {
      key: "milestone_review",
      stageKey: "stage_3",
      stageTitle: isTr ? "Pekiştirme ve Uygulama" : "Synthesis & Practice",
      branchKey: "synthesis",
      branchTitle: isTr ? "Karma Pekiştirme" : "Mixed Review",
      title: isTr ? "Ara Tekrar ve Meydan Okuma" : "Midpoint Review & Challenge",
      description: isTr
        ? "İki dalda öğrenilen kelime ve dilbilgisi yapılarının karma pratiği."
        : "Mixed drills combining vocabulary and grammar from both branches.",
      type: "milestone",
      lessonType: "challenge",
      category: "review",
      difficulty: mid,
      order: 7,
      dependencies: ["branch_a_reading", "branch_b_translation"],
      objectives: isTr
        ? ["Öğrenilen iki alanı tek bağlamda birleştirmek", "Eksik noktaları tespit etmek"]
        : ["Combine both topic branches in context", "Identify weak spots early"],
      estimatedMinutes: mins + 2,
    },
    {
      key: "writing_studio",
      stageKey: "stage_3",
      stageTitle: isTr ? "Pekiştirme ve Uygulama" : "Synthesis & Practice",
      branchKey: "synthesis",
      branchTitle: isTr ? "Üretim" : "Production",
      title: isTr ? "Kısa Paragraf ve Fikir Yazımı" : "Paragraph & Opinion Writing",
      description: isTr
        ? `${topicA} ve ${topicB} hakkında akıcı kısa paragraflar yazma.`
        : `Drafting clear short paragraphs about ${topicA} and ${topicB}.`,
      type: "lesson",
      lessonType: "writing",
      category: "writing",
      difficulty: mid,
      order: 8,
      dependencies: ["milestone_review"],
      objectives: isTr
        ? ["Bağlaçlarla akıcı paragraf kurmak", "Yazım ve ton tutarlılığını sağlamak"]
        : ["Link ideas with clear connectors", "Maintain consistent register"],
      estimatedMinutes: mins + 4,
    },
    {
      key: "final_assessment",
      stageKey: "stage_4",
      stageTitle: isTr ? "Değerlendirme" : "Assessment",
      branchKey: "assessment",
      branchTitle: isTr ? "Seviye Geçişi" : "Level Check",
      title: isTr ? `${mid} Hazırlık Değerlendirmesi` : `${mid} Readiness Assessment`,
      description: isTr
        ? "Okuma, çeviri, kelime ve yazma becerilerini ölçen kapsamlı kontrol."
        : "Comprehensive check across reading, translation, vocabulary, and writing.",
      type: "assessment",
      lessonType: "challenge",
      category: "assessment",
      difficulty: mid,
      order: 9,
      dependencies: ["writing_studio"],
      objectives: isTr
        ? [`${mid} seviyesine geçiş hazırbulunuşluğunu ölçmek`, "Sonraki aşamayı belirlemek"]
        : [`Validate readiness for ${mid}`, "Guide the next curriculum phase"],
      estimatedMinutes: mins + 5,
    },
  ];

  const days = Math.max(21, Math.round((nodes.length * mins * 3) / Math.max(10, prefs?.dailyMinutes ?? 15)));
  return {
    title: isTr ? `Kişisel ${targetLang} Yolculuğum (${topicA} & ${topicB})` : `My ${targetLang} Path (${topicA} & ${topicB})`,
    description: isTr
      ? `${start} seviyesinden ${target} hedefine doğru; ${interests.slice(0, 3).join(", ")} odaklı uyarlanmış demo müfredat.`
      : `Personalized demo curriculum from ${start} toward ${target}, focused on ${interests.slice(0, 3).join(", ")}.`,
    startingLevel: start,
    targetLevel: target,
    estimatedDays: days,
    nodes,
  };
}

export function buildDemoCurriculumUpdate(
  existingNodes: LearningNode[],
  ctx: LearnerContext,
  note: string,
): { reason: string; nodes: RawCurriculumNode[] } {
  const loc = ctx.profile.uiLocale;
  const isTr = loc === "tr";
  const last = existingNodes[existingNodes.length - 1];
  const interests = labelList(
    ctx.preferences?.interests ?? [],
    ctx.preferences?.customInterests ?? [],
    loc,
    INTEREST_NAMES[loc],
  );
  const focus = note.trim() || interests[interests.length - 1] || (isTr ? "Yeni Konu" : "New Focus");
  const keyBase = `update_${existingNodes.length + 1}`;

  return {
    reason: isTr
      ? `Yeni odak ("${focus.slice(0, 50)}") mevcut ilerlemeniz korunarak eklendi.`
      : `Added a new branch for "${focus.slice(0, 50)}" while preserving existing progress.`,
    nodes: [
      {
        key: `${keyBase}_vocab`,
        stageKey: "stage_3",
        stageTitle: isTr ? "Genişletilmiş Dallar" : "Extended Branches",
        branchKey: keyBase,
        branchTitle: focus.slice(0, 40),
        title: isTr ? `${focus.slice(0, 32)}: İleri İfadeler` : `${focus.slice(0, 32)}: Key Expressions`,
        description: isTr
          ? "Güncellenen ilgi alanlarınıza göre eklenen yeni pratik birimi."
          : "New unit added from your updated interests and goals.",
        type: "lesson",
        lessonType: "vocabulary",
        category: "custom",
        difficulty: ctx.profile.currentLevel ?? "A2",
        order: existingNodes.length + 1,
        dependencies: last ? [last.key] : [],
        objectives: isTr
          ? ["Yeni konuya özgü ifadeleri öğrenmek", "Örnek cümlelerle pekiştirmek"]
          : ["Learn expressions specific to the new topic", "Reinforce through contextual examples"],
        estimatedMinutes: 14,
      },
      {
        key: `${keyBase}_practice`,
        stageKey: "stage_3",
        stageTitle: isTr ? "Genişletilmiş Dallar" : "Extended Branches",
        branchKey: keyBase,
        branchTitle: focus.slice(0, 40),
        title: isTr ? `${focus.slice(0, 32)}: Uygulamalı Diyalog` : `${focus.slice(0, 32)}: Applied Dialogue`,
        description: isTr
          ? "Öğrenilen yeni ifadelerin canlı senaryo içinde kullanımı."
          : "Applying the newly added expressions in a realistic scenario.",
        type: "challenge",
        lessonType: "conversation",
        category: "custom",
        difficulty: ctx.profile.currentLevel ?? "A2",
        order: existingNodes.length + 2,
        dependencies: [`${keyBase}_vocab`],
        objectives: isTr
          ? ["Yeni terimleri konuşmada kullanmak"]
          : ["Use new expressions naturally in dialogue"],
        estimatedMinutes: 12,
      },
    ],
  };
}

/** Sample vocabulary triplets per target language for authentic Demo lessons. */
function demoVocabBank(targetCode: string, uiLocale: "tr" | "en") {
  const isTr = uiLocale === "tr";
  switch (targetCode) {
    case "de":
      return [
        { term: "die Schnittstelle", trans: isTr ? "arayüz" : "interface", pos: "noun", ex: "Die neue Schnittstelle ist sehr klar." },
        { term: "entwickeln", trans: isTr ? "geliştirmek" : "to develop", pos: "verb", ex: "Wir entwickeln eine kleine Anwendung." },
        { term: "zuverlässig", trans: isTr ? "güvenilir" : "reliable", pos: "adj", ex: "Das System läuft heute zuverlässig." },
        { term: "nachvollziehen", trans: isTr ? "anlamak / takip etmek" : "to follow / trace", pos: "verb", ex: "Ich kann diesen Schritt gut nachvollziehen." },
      ];
    case "fr":
      return [
        { term: "mettre à jour", trans: isTr ? "güncellemek" : "to update", pos: "verb", ex: "Nous devons mettre à jour le document." },
        { term: "pertinent", trans: isTr ? "alakalı / yerinde" : "relevant", pos: "adj", ex: "C'est un exemple très pertinent." },
        { term: "échanger", trans: isTr ? "fikir alışverişi yapmak" : "to exchange", pos: "verb", ex: "On peut échanger nos idées demain." },
        { term: "quotidien", trans: isTr ? "günlük" : "daily", pos: "adj", ex: "La pratique quotidienne aide beaucoup." },
      ];
    case "es":
      return [
        { term: "compartir", trans: isTr ? "paylaşmak" : "to share", pos: "verb", ex: "Quiero compartir una idea contigo." },
        { term: "herramienta", trans: isTr ? "araç" : "tool", pos: "noun", ex: "Esta herramienta facilita el trabajo." },
        { term: "claro", trans: isTr ? "açık / net" : "clear", pos: "adj", ex: "El mensaje es muy claro." },
        { term: "mejorar", trans: isTr ? "geliştirmek / iyileştirmek" : "to improve", pos: "verb", ex: "Podemos mejorar esta parte juntos." },
      ];
    case "tr":
      return [
        { term: "geliştirmek", trans: "to improve / develop", pos: "verb", ex: "Her gün düzenli pratik yaparak dilimizi geliştirebiliriz." },
        { term: "bağlam", trans: "context", pos: "noun", ex: "Bir kelimeyi bağlam içinde görmek çok yardımcı olur." },
        { term: "tutarlı", trans: "consistent", pos: "adj", ex: "Tutarlı çalışma kalıcı öğrenme sağlar." },
        { term: "paylaşmak", trans: "to share", pos: "verb", ex: "Notlarını arkadaşlarınla paylaşabilirsin." },
      ];
    default: // English & other target languages
      return [
        { term: "iterate", trans: isTr ? "yineleyerek geliştirmek" : "to refine repeatedly", pos: "verb", ex: "We iterate on the design every week." },
        { term: "clarity", trans: isTr ? "açıklık, netlik" : "clearness of expression", pos: "noun", ex: "Short sentences improve clarity." },
        { term: "collaborate", trans: isTr ? "iş birliği yapmak" : "to work together", pos: "verb", ex: "Teams collaborate better with clear notes." },
        { term: "reliable", trans: isTr ? "güvenilir" : "consistently trustworthy", pos: "adj", ex: "Automated checks keep releases reliable." },
      ];
  }
}

export function buildDemoLesson(node: LearningNode, ctx: LearnerContext): LessonContent {
  const loc = ctx.profile.uiLocale;
  const isTr = loc === "tr";
  const target = ctx.profile.targetLanguage ?? "en";
  const bank = demoVocabBank(target, loc);

  const w0 = bank[0]!;
  const w1 = bank[1]!;
  const w2 = bank[2]!;
  const w3 = bank[3]!;

  const sampleTokens = w0.ex.replace(/[.!?]+$/, "").split(/\s+/);

  return {
    title: node.title,
    intro: isTr
      ? `[Demo Modu] "${node.title}" birimi için hedef dil (${languageName(target, loc)}) seviyesine (${node.difficulty}) uygun örnek içerik.`
      : `[Demo Mode] Calibrated sample lesson for "${node.title}" at CEFR ${node.difficulty}.`,
    lessonType: node.lessonType,
    estimatedMinutes: node.estimatedMinutes,
    sections: [
      {
        kind: "vocabulary",
        heading: isTr ? "Odak Kelimeler ve Kalıplar" : "Key Vocabulary & Expressions",
        items: bank.map((b) => ({
          term: b.term,
          translation: b.trans,
          definition: isTr ? `${b.pos} · Bağlam içinde sık kullanılan ifade` : `${b.pos} · Frequently used in real context`,
          partOfSpeech: b.pos,
          example: b.ex,
          exampleTranslation: isTr ? `${b.term} → ${b.trans}` : undefined,
        })),
      },
      {
        kind: "explanation",
        heading: isTr ? "Yapı ve Kullanım Notu" : "Pattern & Usage Note",
        body: isTr
          ? `${node.difficulty} düzeyinde kısa ve net cümleler kurarken özne-yüklem uyumuna ve bağlaçlara dikkat edin. Aşağıdaki örnekleri yüksek sesle tekrar edin.`
          : `At CEFR ${node.difficulty}, prioritize clear subject-verb agreement and concise connectors. Read the examples aloud to build rhythm.`,
        examples: bank.slice(0, 2).map((b) => ({ text: b.ex, translation: b.trans })),
      },
      {
        kind: "mistakes",
        heading: isTr ? "Kaçınılması Gereken Yaygın Hatalar" : "Common Pitfalls to Avoid",
        items: [
          {
            wrong: target === "en" ? "We are iterate on this feature." : `${w1.term} ... (yanlış ek / dizilim)`,
            right: w0.ex,
            why: isTr
              ? "Yalın fiil kullanırken yardımcı fiili gereksiz yere eklemeyin."
              : "Avoid doubling auxiliary verbs with a base action verb.",
          },
        ],
      },
    ],
    exercises: [
      {
        id: "ex_1",
        type: "multiple_choice",
        skill: "vocabulary",
        topic: node.category,
        prompt: isTr ? `"${w0.term}" ifadesinin en yakın karşılığı hangisidir?` : `Which meaning best matches "${w0.term}"?`,
        explanation: isTr ? `"${w0.term}" günlük ve teknik bağlamda "${w0.trans}" anlamına gelir.` : `"${w0.term}" means "${w0.trans}" in context.`,
        options: [w0.trans, w1.trans, w2.trans, w3.trans],
        answerIndex: 0,
      },
      {
        id: "ex_2",
        type: "fill_blank",
        skill: "grammar",
        topic: `${node.category} usage`,
        prompt: isTr ? "Boşluğa en uygun kelimeyi yazın:" : "Complete the sentence with the fitting word:",
        explanation: isTr ? `Doğru kullanım: "${w3.ex}"` : `Expected sentence: "${w3.ex}"`,
        sentence: w3.ex.replace(new RegExp(w3.term, "i"), "___"),
        answers: [w3.term],
        hint: w3.trans,
      },
      {
        id: "ex_3",
        type: "ordering",
        skill: "grammar",
        topic: "word order",
        prompt: isTr ? "Kelimeleri doğru cümle oluşturacak şekilde sıralayın:" : "Arrange the words into a natural sentence:",
        explanation: isTr ? `Doğal dizilim: "${sampleTokens.join(" ")}"` : `Natural order: "${sampleTokens.join(" ")}"`,
        tokens: sampleTokens,
      },
      {
        id: "ex_4",
        type: "matching",
        skill: "vocabulary",
        topic: node.category,
        prompt: isTr ? "İfadeleri anlamlarıyla eşleştirin:" : "Match each expression with its meaning:",
        explanation: isTr ? "Tüm eşleştirmeler odak kelime listesindendir." : "All pairs come from this unit's focus list.",
        pairs: bank.map((b) => ({ left: b.term, right: b.trans })),
      },
      {
        id: "ex_5",
        type: "open_response",
        skill: "writing",
        topic: `${node.category} writing`,
        prompt: isTr
          ? `Öğrendiğiniz kelimelerden en az birini (${w0.term} veya ${w2.term}) kullanarak kısa bir cümle yazın.`
          : `Write a short sentence using at least one focus word (${w0.term} or ${w2.term}).`,
        explanation: isTr ? "Kısa ve net cümleler kurmak kalıcılığı artırır." : "Writing your own sentence reinforces recall.",
        mode: "writing",
        sampleAnswer: w0.ex,
        minWords: 4,
      },
    ],
    summary: isTr
      ? `Bu demo dersinde "${node.title}" için 4 odak kelime ve 5 farklı alıştırma tipi tamamladınız.`
      : `In this demo lesson for "${node.title}", you practiced 4 core terms across 5 exercise formats.`,
  };
}

export function gradeDemoOpenAnswer(
  ex: Extract<Exercise, { type: "translation" | "open_response" }>,
  userText: string,
  uiLocale: "tr" | "en",
): ExerciseResult {
  const isTr = uiLocale === "tr";
  const cleaned = userText.trim();
  const words = cleaned ? cleaned.split(/\s+/).length : 0;

  if (!cleaned) {
    return {
      exerciseId: ex.id,
      type: ex.type,
      skill: ex.skill,
      topic: ex.topic,
      correct: false,
      score: 0,
      userAnswer: "",
      expected: ex.type === "translation" ? ex.reference : ex.sampleAnswer,
      feedback: isTr ? "Yanıt boş bırakıldı." : "No answer was provided.",
    };
  }

  if (ex.type === "translation") {
    const uWords = new Set(normalizeAnswer(cleaned, true).split(" ").filter(Boolean));
    const rWords = normalizeAnswer(ex.reference, true).split(" ").filter(Boolean);
    const overlap = rWords.filter((w) => uWords.has(w)).length / Math.max(1, rWords.length);
    const score = Math.min(1, Math.round((0.35 + overlap * 0.65) * 100) / 100);
    return {
      exerciseId: ex.id,
      type: ex.type,
      skill: ex.skill,
      topic: ex.topic,
      correct: score >= 0.7,
      score,
      userAnswer: cleaned,
      expected: ex.reference,
      improved: ex.reference,
      feedback: isTr
        ? "[Demo Modu] Referans çeviriyle karşılaştırıldı. Ayrıntılı yapay zekâ değerlendirmesi için AI_BASE_URL ve AI_MODEL ayarlayın."
        : "[Demo Mode] Compared against the reference translation. Configure AI_BASE_URL and AI_MODEL for full AI feedback.",
    };
  }

  const metMin = words >= ex.minWords;
  const score = metMin ? 1 : Math.max(0.4, Math.round((words / ex.minWords) * 100) / 100);
  return {
    exerciseId: ex.id,
    type: ex.type,
    skill: ex.skill,
    topic: ex.topic,
    correct: score >= 0.7,
    score,
    userAnswer: cleaned,
    expected: ex.sampleAnswer,
    improved: ex.sampleAnswer,
    feedback: metMin
      ? isTr
        ? "[Demo Modu] Yanıtınız uzunluk hedefini karşıladı. Örnek ifadeyle karşılaştırabilirsiniz."
        : "[Demo Mode] Your response meets the length target. Compare it with the sample answer."
      : isTr
        ? `[Demo Modu] En az ${ex.minWords} kelime hedefleyin (şu an ${words}).`
        : `[Demo Mode] Aim for at least ${ex.minWords} words (currently ${words}).`,
  };
}

export function buildDemoTranslation(input: {
  text: string;
  sourceLang: string;
  targetLang: string;
  style: TranslationStyle;
  uiLocale: "tr" | "en";
  baselineText?: string | null;
  detectedLang?: string | null;
}): {
  translatedText: string;
  detectedLang: string | null;
  enrichment: TranslationEnrichment;
} {
  const isTr = input.uiLocale === "tr";
  const tgtName = languageName(input.targetLang, input.uiLocale);
  const words = input.text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);

  const translatedText =
    input.baselineText ??
    (isTr
      ? `[Demo · ${tgtName} · ${input.style}] ${input.text.trim()}`
      : `[Demo · ${tgtName} · ${input.style}] ${input.text.trim()}`);

  return {
    translatedText,
    detectedLang: input.detectedLang ?? (input.sourceLang === "auto" ? "en" : input.sourceLang),
    enrichment: {
      literal: input.baselineText ?? translatedText,
      alternatives: [
        {
          text: translatedText,
          note: isTr ? `${input.style} üslup (demo önizlemesi)` : `${input.style} style (demo preview)`,
        },
      ],
      formal: `${translatedText} (${isTr ? "resmi ton" : "formal"})`,
      informal: `${translatedText} (${isTr ? "günlük ton" : "casual"})`,
      grammar: [
        {
          point: isTr ? "Demo Analizi" : "Demo Analysis",
          explanation: isTr
            ? "Gerçek zamanlı yapay zekâ dilbilgisi ve ton analizi için AI_BASE_URL ve AI_MODEL ortam değişkenlerini ekleyin."
            : "Configure AI_BASE_URL and AI_MODEL to unlock live AI grammar breakdowns and tone rewrites.",
        },
      ],
      vocabulary: words.map((w) => ({
        term: w.replace(/[.,!?;:"'()]/g, ""),
        translation: isTr ? "Örnek sözcük (demo)" : "Sample token (demo)",
      })),
      context: isTr
        ? "Demo Modu: Üslup ve bağlam analizi yapay zekâ sağlayıcısı bağlandığında otomatik zenginleşir."
        : "Demo Mode: Context and nuance notes expand automatically when an AI provider is connected.",
      examples: [
        {
          source: input.text.trim().slice(0, 140),
          translation: translatedText.slice(0, 140),
        },
      ],
      usage: isTr ? `Seçili üslup: ${input.style}` : `Selected style: ${input.style}`,
    },
  };
}

export function buildDemoTutorReply(
  userMessage: string,
  mode: TutorMode,
  ctx: LearnerContext,
): { reply: string; meta: TutorMessageMeta } {
  const isTr = ctx.profile.uiLocale === "tr";
  const target = languageName(ctx.profile.targetLanguage ?? "en", ctx.profile.uiLocale);
  const level = ctx.profile.currentLevel ?? "A2";
  const bank = demoVocabBank(ctx.profile.targetLanguage ?? "en", ctx.profile.uiLocale);

  const reply = isTr
    ? `[Demo Modu · ${mode}] Ben LinguaPath yapay zekâ eğitmeniyim (insan değilim). ${target} ${level} seviyenize göre mesajınızı inceledim:\n\n"${userMessage.slice(0, 180)}"\n\nPratik için şu odak kelimeden bir cümle kurmayı deneyin: **${bank[0]!.term}** (${bank[0]!.trans}). Gerçek yapay zekâ sohbeti için AI_BASE_URL ve AI_MODEL ayarlayabilirsiniz.`
    : `[Demo Mode · ${mode}] I'm LinguaPath's AI tutor (an AI assistant, not a human). At your ${target} ${level} level, here is a practice response to:\n\n"${userMessage.slice(0, 180)}"\n\nTry building a sentence with **${bank[0]!.term}** (${bank[0]!.trans}). Configure AI_BASE_URL and AI_MODEL for live AI tutoring.`;

  return {
    reply,
    meta: {
      source: "demo",
      corrections: [],
      vocabulary: bank.slice(0, 2).map((b) => ({
        term: b.term,
        translation: b.trans,
        example: b.ex,
      })),
      followUps: isTr
        ? [`"${bank[0]!.term}" kelimesiyle bir örnek daha verir misin?`, "Seviyeme uygun kısa bir soru sor."]
        : [`Can you give another example with "${bank[0]!.term}"?`, "Ask me a short question at my level."],
    },
  };
}

export function buildDemoRecommendationsNotice(ctx: LearnerContext): Recommendation[] {
  void ctx;
  return [];
}
