export type AIErrorKind =
  | "not_configured"
  | "timeout"
  | "network"
  | "rate_limited"
  | "upstream"
  | "invalid_response";

/** Error raised by the AI layer. Never contains prompts, user content or keys. */
export class AIError extends Error {
  constructor(
    public kind: AIErrorKind,
    message: string,
    public status?: number,
    public retryable = false,
  ) {
    super(message);
    this.name = "AIError";
  }
}
