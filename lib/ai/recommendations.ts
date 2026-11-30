import "server-only";
import type { Db } from "@/lib/auth/session";
import type { LearnerContext } from "@/lib/db/profile";
import { getActivePath, getNodes, getProgress } from "@/lib/db/curriculum";
import { listAttempts, listRecentExerciseAnswers } from "@/lib/db/lessons";
import { countVocabularyStats } from "@/lib/db/vocabulary";
import { replaceRecommendations } from "@/lib/db/recommendations";
import { computeNodeStates } from "@/lib/services/progression";
import { isAIConfigured } from "./config";
import { generateStructured } from "./client";
import { RecommendationsAISchema } from "./schemas";
import { quoteForPrompt } from "@/lib/security/sanitize";
import type { Recommendation } from "@/lib/types";

/**
 * Produces personalized learning recommendations strictly grounded in real
 * recorded performance (due vocabulary count, failed exercise topics,
 * unfinished nodes, and low-scoring lesson attempts). Never invents statistics.
 */
export async function refreshRecommendations(db: Db, ctx: LearnerContext): Promise<Recommendation[]> {
  const isTr = ctx.profile.uiLocale === "tr";
  const [path, vocabStats, attempts, answers] = await Promise.all([
    getActivePath(db),
    countVocabularyStats(db),
    listAttempts(db, { limit: 15 }),
    listRecentExerciseAnswers(db, 80),
  ]);

  const candidates: Omit<Recommendation, "id" | "userId" | "createdAt">[] = [];

  if (vocabStats.due > 0) {
    candidates.push({
      kind: "review_vocabulary",
      title: isTr ? `${vocabStats.due} kelime tekrar bekliyor` : `${vocabStats.due} vocabulary item(s) due`,
      description: isTr
        ? "Aralıklı tekrar oturumunu tamamlayarak kelimeleri kalıcı hafızaya taşıyın."
        : "Complete your spaced repetition queue to keep recall sharp.",
      href: "/vocabulary?review=1",
      basis: isTr
        ? `Kelime defterinizde tekrar zamanı gelmiş ${vocabStats.due} kayıt var.`
        : `${vocabStats.due} saved item(s) have reached their scheduled review time.`,
    });
  }

  // Find most frequent missed topic from actual exercise answers.
  const missedTopics = new Map<string, number>();
  for (const ans of answers) {
    if (!ans.isCorrect) {
      const k = ans.topic || ans.skill;
      missedTopics.set(k, (missedTopics.get(k) ?? 0) + 1);
    }
  }
  const topMissed = Array.from(missedTopics.entries()).sort((a, b) => b[1] - a[1])[0];
  if (topMissed) {
    candidates.push({
      kind: "practice_topic",
      title: isTr ? `"${topMissed[0]}" konusunu pekiştirin` : `Reinforce "${topMissed[0]}"`,
      description: isTr
        ? "Yapay zekâ eğitmeninden bu konu için özel örnekler ve kısa alıştırmalar isteyin."
        : "Ask the AI tutor for targeted examples and quick drills on this topic.",
      href: `/tutor?mode=grammar`,
      basis: isTr
        ? `Son alıştırmalarda "${topMissed[0]}" etiketinde ${topMissed[1]} hata kaydedildi.`
        : `${topMissed[1]} incorrect answer(s) recorded under "${topMissed[0]}".`,
    });
  }

  if (path) {
    const nodes = await getNodes(db, path.id);
    const prog = await getProgress(
      db,
      nodes.map((n) => n.id),
    );
    const { nodes: withState, summary } = computeNodeStates(nodes, prog, path.startingLevel);

    const lowAttempt = attempts.find((a) => !a.passed);
    if (lowAttempt) {
      const targetNode = withState.find((n) => n.id === lowAttempt.nodeId);
      if (targetNode && targetNode.status !== "completed") {
        candidates.push({
          kind: "retry_lesson",
          title: isTr ? `"${targetNode.title}" dersini tekrarlayın` : `Retry "${targetNode.title}"`,
          description: isTr
            ? "Önceki denemedeki geri bildirimleri inceleyip birimi tamamlayın."
            : "Review your previous feedback and clear this unit.",
          href: `/lessons/${targetNode.id}`,
          basis: isTr
            ? `Son deneme puanı: %${lowAttempt.score}.`
            : `Last recorded attempt scored ${lowAttempt.score}%.`,
        });
      }
    }

    if (summary.nextNode) {
      candidates.push({
        kind: summary.nextNode.status === "in_progress" ? "continue_branch" : "start_lesson",
        title: isTr ? `Sıradaki birim: ${summary.nextNode.title}` : `Next up: ${summary.nextNode.title}`,
        description: summary.nextNode.description,
        href: `/lessons/${summary.nextNode.id}`,
        basis: isTr
          ? `Müfredatınızın %${summary.percent} kadarı tamamlandı (${summary.completedNodes}/${summary.totalNodes}).`
          : `Path is ${summary.percent}% complete (${summary.completedNodes}/${summary.totalNodes} units).`,
      });
    }
  }

  // If AI is configured and we have real evidence, let AI refine the wording while preserving exact href/basis facts.
  if ((await isAIConfigured()) && candidates.length > 0) {
    try {
      const uiLang = isTr ? "Turkish" : "English";
      const { data } = await generateStructured({
        operation: "recommendations.refine",
        messages: [
          {
            role: "system",
            content: `Refine these data-backed study recommendations in ${uiLang}. Do NOT invent statistics or change href paths. Keep basis factual.`,
          },
          { role: "user", content: quoteForPrompt(JSON.stringify(candidates)) },
        ],
        schema: RecommendationsAISchema,
        temperature: 0.3,
        maxTokens: 1200,
      });
      return replaceRecommendations(db, data.items.slice(0, 4));
    } catch {
      // Fall back to deterministic data-backed candidates if AI polishing fails.
    }
  }

  return replaceRecommendations(db, candidates.slice(0, 4));
}
