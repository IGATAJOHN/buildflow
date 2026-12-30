/** The language model behind the builder, kept behind an interface so handlers can be tested. */
export interface ModelResult {
  text: string;
  stopReason: string | null;
  inputTokens: number;
  outputTokens: number;
}

export interface SiteModel {
  generate(input: {
    system: string;
    prompt: string;
    signal: AbortSignal;
    onText: (delta: string) => void;
    /** Called as soon as usage is known, so aborted requests are still accounted for. */
    onUsage: (usage: { inputTokens: number; outputTokens: number }) => void;
  }): Promise<ModelResult>;
}
