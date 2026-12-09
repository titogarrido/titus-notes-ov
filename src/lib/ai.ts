// Camada agnóstica de provedor: despacha geração/chat/itens de ação/teste para
// Ollama, OpenAI, Codex ou Apple Intelligence conforme `settings.provider`. Os pontos de uso do app
// importam daqui em vez de falar diretamente com um provedor específico.
import { appleRequest, generateWithApple, chatWithApple } from "./apple";
import { localSummary } from "./appleSummary";
import { OllamaSettings, AiProvider } from "../types";
import {
  generateSummaryWithOllama,
  chatWithOllama,
  pingOllama,
  parseActionItemsJson,
  type ExtractedActionItem,
} from "./ollama";
import { generateWithOpenAI, chatWithOpenAI, pingOpenAI } from "./openai";
import { DEFAULT_CODEX_MODEL, generateWithCodex, chatWithCodex, pingCodex } from "./codex";
import type { ChatMessage, GenerateOptions } from "./aiCore";

export type { ChatMessage, GenerateOptions } from "./aiCore";

export function aiProvider(settings: OllamaSettings): AiProvider {
  return settings.appleSummaries ? "apple" : settings.provider ?? "ollama";
}

/** Rótulos amigáveis dos provedores, para labels/mensagens. */
export const PROVIDER_LABELS: Record<AiProvider, string> = {
  apple: "Apple Intelligence",
  ollama: "Ollama",
  openai: "OpenAI",
  codex: "Codex (ChatGPT)",
};

/** Modelo efetivo do provedor ativo (espelha os defaults de cada transporte). */
export function activeModel(settings: OllamaSettings): string {
  switch (aiProvider(settings)) {
    case "apple":
      return "Modelo local";
    case "openai":
      return settings.openaiModel?.trim() || "gpt-4o-mini";
    case "codex":
      return settings.codexModel?.trim() || DEFAULT_CODEX_MODEL;
    default:
      return settings.model?.trim() || "llama3.2";
  }
}

/** Rótulo curto do provedor+modelo ativos, ex.: "OpenAI · gpt-4o-mini". */
export function activeAiLabel(settings: OllamaSettings): string {
  return `${PROVIDER_LABELS[aiProvider(settings)]} · ${activeModel(settings)}`;
}

export function summaryIdentity(settings: OllamaSettings) {
  return { provider: aiProvider(settings), model: activeModel(settings) };
}

export function summaryLabel(settings: OllamaSettings) {
  return activeAiLabel(settings);
}

export function generateDocumentSummary(
  settings: OllamaSettings, fields: string[], render: (fields: string[]) => string,
): Promise<string> {
  if (aiProvider(settings) !== "apple") return generateSummary(settings, render(fields));
  return localSummary(fields, render, (prompt, compress) =>
    appleRequest(settings, compress ? "compress" : "summary", prompt));
}

export function generateSummary(
  settings: OllamaSettings,
  prompt: string,
  opts: GenerateOptions = {},
): Promise<string> {
  switch (aiProvider(settings)) {
    case "apple":
      return generateWithApple(settings, prompt, opts);
    case "openai":
      return generateWithOpenAI(settings, prompt, opts);
    case "codex":
      return generateWithCodex(settings, prompt, opts);
    default:
      return generateSummaryWithOllama(settings, prompt, opts);
  }
}

export function chat(
  settings: OllamaSettings,
  messages: ChatMessage[],
  opts: GenerateOptions = {},
): Promise<string> {
  switch (aiProvider(settings)) {
    case "apple":
      return chatWithApple(settings, messages, opts);
    case "openai":
      return chatWithOpenAI(settings, messages, opts);
    case "codex":
      return chatWithCodex(settings, messages, opts);
    default:
      return chatWithOllama(settings, messages, opts);
  }
}

export async function extractActionItems(
  settings: OllamaSettings,
  prompt: string,
  opts: GenerateOptions = {},
): Promise<ExtractedActionItem[]> {
  const raw = await generateSummary(settings, prompt, opts);
  return parseActionItemsJson(raw);
}

/**
 * Testa o provedor ativo. Devolve a lista de modelos disponíveis (Ollama/OpenAI)
 * ou a sessão do ChatGPT (Codex), para exibir no botão "Testar conexão".
 */
export function pingProvider(settings: OllamaSettings): Promise<string[]> {
  switch (aiProvider(settings)) {
    case "apple":
      return appleRequest(settings, "model", "").then(() => ["Modelo local"]);
    case "openai":
      return pingOpenAI(settings);
    case "codex":
      return pingCodex();
    default:
      return pingOllama(settings);
  }
}
