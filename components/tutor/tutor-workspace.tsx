"use client";

import * as React from "react";
import { BookPlus, Bot, Check, MessageSquarePlus, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { ErrorState, PageHeader } from "@/components/ui/states";
import { useI18n } from "@/lib/i18n/client";
import { apiFetch, errorMessage } from "@/lib/api/client";
import { TUTOR_MODES, type TutorConversation, type TutorMessage, type TutorMode } from "@/lib/types";

export function TutorWorkspace({
  initialConversations,
  initialMode,
  targetLanguage,
}: {
  initialConversations: TutorConversation[];
  initialMode: TutorMode;
  targetLanguage: string;
}) {
  const { t } = useI18n();
  const [conversations, setConversations] = React.useState<TutorConversation[]>(initialConversations);
  const [activeConv, setActiveConv] = React.useState<TutorConversation | null>(null);
  const [messages, setMessages] = React.useState<TutorMessage[]>([]);
  const [mode, setMode] = React.useState<TutorMode>(initialMode);
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [loadingConv, setLoadingConv] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [savedTerms, setSavedTerms] = React.useState<Set<string>>(() => new Set());
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, sending]);

  async function selectConversation(id: string) {
    setLoadingConv(true);
    setError(null);
    try {
      const res = await apiFetch<{ active: TutorConversation; messages: TutorMessage[] }>(
        `/api/tutor/conversations?id=${encodeURIComponent(id)}`,
      );
      setActiveConv(res.active);
      setMode(res.active.mode);
      setMessages(res.messages);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setLoadingConv(false);
    }
  }

  function startNewChat() {
    setActiveConv(null);
    setMessages([]);
    setError(null);
  }

  async function removeConversation(id: string) {
    try {
      await apiFetch(`/api/tutor/conversations/${id}`, { method: "DELETE" });
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConv?.id === id) startNewChat();
    } catch (err) {
      toast.error(errorMessage(err, t));
    }
  }

  async function sendMessage(textToSend?: string) {
    const body = (textToSend ?? input).trim();
    if (!body || sending) return;
    setError(null);
    setSending(true);
    if (!textToSend) setInput("");

    try {
      const res = await apiFetch<{
        conversation: TutorConversation;
        userMessage: TutorMessage;
        assistantMessage: TutorMessage;
      }>("/api/tutor/chat", {
        method: "POST",
        json: {
          conversationId: activeConv?.id,
          mode,
          message: body,
        },
      });
      setActiveConv(res.conversation);
      setConversations((prev) => [res.conversation, ...prev.filter((c) => c.id !== res.conversation.id)]);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
    } catch (err) {
      setError(errorMessage(err, t));
      if (!textToSend) setInput(body);
    } finally {
      setSending(false);
    }
  }

  async function saveVocab(v: { term: string; translation: string; example?: string }) {
    try {
      await apiFetch("/api/vocabulary", {
        method: "POST",
        json: {
          term: v.term,
          translation: v.translation,
          examples: v.example ? [v.example] : [],
          language: targetLanguage,
          source: "tutor",
          sourceRef: activeConv?.id ?? null,
        },
      });
      setSavedTerms((prev) => new Set(prev).add(v.term));
      toast.success(t.common.actions.savedToNotebook);
    } catch (err) {
      toast.error(errorMessage(err, t));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.tutor.title}
        description={t.tutor.subtitle}
        actions={
          <Button type="button" variant="secondary" size="sm" onClick={startNewChat}>
            <MessageSquarePlus /> {t.tutor.newChat}
          </Button>
        }
      />

      <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted/60 px-3.5 py-2 text-xs text-muted-foreground">
        <Bot className="size-4 shrink-0 text-accent" />
        <span>{t.tutor.aiNotice}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        {/* Conversations sidebar */}
        <Card className="p-3 space-y-2 h-fit lg:max-h-[620px] lg:overflow-y-auto">
          <p className="px-2 text-xs font-medium text-muted-foreground">{t.tutor.conversations}</p>
          {conversations.length === 0 ? (
            <p className="px-2 py-4 text-xs text-muted-foreground">{t.tutor.emptyConversations}</p>
          ) : (
            <ul className="space-y-1">
              {conversations.map((c) => {
                const isActive = activeConv?.id === c.id;
                return (
                  <li key={c.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => selectConversation(c.id)}
                      className={cn(
                        "min-w-0 flex-1 cursor-pointer rounded-md px-2.5 py-2 text-left text-xs transition-colors",
                        isActive ? "bg-accent-soft text-accent-soft-foreground font-medium" : "hover:bg-surface-muted",
                      )}
                    >
                      <p className="truncate">{c.title}</p>
                      <p className="truncate text-[10px] text-muted-foreground">{t.tutor.modes[c.mode].label}</p>
                    </button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="opacity-60 group-hover:opacity-100"
                      onClick={() => removeConversation(c.id)}
                      aria-label={t.tutor.deleteConversation}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Chat main panel */}
        <Card className="flex h-[620px] flex-col overflow-hidden">
          {/* Mode selector bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/40 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{t.tutor.modeLabel}:</span>
              <NativeSelect
                value={mode}
                disabled={Boolean(activeConv)}
                onChange={(e) => setMode(e.target.value as TutorMode)}
                className="h-8 w-52 text-xs"
              >
                {TUTOR_MODES.map((m) => (
                  <option key={m} value={m}>
                    {t.tutor.modes[m].label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <span className="text-xs text-muted-foreground">{t.tutor.modes[mode].desc}</span>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5 scrollbar-thin">
            {loadingConv ? (
              <p className="text-sm text-muted-foreground">{t.common.actions.loading}</p>
            ) : messages.length === 0 ? (
              <div className="space-y-4 py-6">
                <p className="text-xs font-medium text-muted-foreground">{t.tutor.startersTitle}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {t.tutor.starters.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => setInput(starter)}
                      className="cursor-pointer rounded-lg border border-border bg-surface p-3 text-left text-xs text-foreground transition-colors hover:bg-surface-muted"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div key={msg.id} className={cn("flex flex-col gap-2", isUser ? "items-end" : "items-start")}>
                    <div
                      className={cn(
                        "max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap",
                        isUser
                          ? "bg-foreground text-background"
                          : "border border-border bg-surface-muted/50 text-foreground",
                      )}
                    >
                      {msg.content}
                    </div>

                    {!isUser && msg.meta && (
                      <div className="max-w-[88%] space-y-2">
                        {msg.meta.corrections && msg.meta.corrections.length > 0 && (
                          <div className="rounded-lg border border-border bg-surface p-3 text-xs space-y-1.5">
                            <p className="font-medium text-muted-foreground">{t.tutor.correctionsTitle}</p>
                            {msg.meta.corrections.map((c, idx) => (
                              <div key={idx} className="space-y-0.5">
                                <p>
                                  <span className="text-danger line-through">{c.original}</span>{" "}
                                  <span className="font-medium text-success">→ {c.corrected}</span>
                                </p>
                                <p className="text-muted-foreground">{c.explanation}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        {msg.meta.vocabulary && msg.meta.vocabulary.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {msg.meta.vocabulary.map((v) => {
                              const saved = savedTerms.has(v.term);
                              return (
                                <Button
                                  key={v.term}
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  disabled={saved}
                                  onClick={() => saveVocab(v)}
                                  className="h-7 text-xs"
                                >
                                  {saved ? <Check className="size-3 text-success" /> : <BookPlus className="size-3" />}
                                  <span>{v.term}</span>
                                  <Badge variant="neutral" className="ml-0.5">
                                    {v.translation}
                                  </Badge>
                                </Button>
                              );
                            })}
                          </div>
                        )}

                        {msg.meta.followUps && msg.meta.followUps.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {msg.meta.followUps.map((q) => (
                              <button
                                key={q}
                                type="button"
                                onClick={() => sendMessage(q)}
                                className="cursor-pointer rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-accent hover:text-foreground"
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
            {sending && (
              <div className="flex items-start">
                <div className="rounded-xl border border-border bg-surface-muted/50 px-4 py-2.5 text-xs text-muted-foreground">
                  {t.tutor.sending}
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="px-4 pb-2">
              <ErrorState title={error} />
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-end gap-2 border-t border-border p-3"
          >
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={t.tutor.inputPlaceholder}
              className="min-h-[44px] max-h-32 resize-none py-2.5"
            />
            <Button type="submit" variant="accent" loading={sending} disabled={!input.trim()}>
              <Send /> {t.tutor.send}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
