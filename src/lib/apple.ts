import { invoke } from "@tauri-apps/api/core";
import type { AiSettings } from "../types";
import type { ChatMessage, GenerateOptions } from "./aiCore";
import { DEFAULT_TIMEOUT_MS, withTimeout } from "./aiCore";

type Reply = { text: string } | { overflow: true };

export async function appleRequest(
  settings: AiSettings, operation: string, prompt: string, opts: GenerateOptions = {},
): Promise<Reply> {
  const { signal, cancel } = withTimeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS, opts.signal);
  const requestId = crypto.randomUUID();
  let onAbort: () => void = () => {};
  try {
    signal.throwIfAborted();
    const pending = invoke<Reply>("apple_service", {
      operation, locale: settings.language || "pt-BR", prompt, requestId,
    });
    return await Promise.race([pending, new Promise<never>((_, reject) => {
      onAbort = () => {
        void invoke("apple_cancel", { requestId }).catch(() => {});
        reject(signal.reason);
      };
      signal.addEventListener("abort", onAbort, { once: true });
      if (signal.aborted) onAbort();
    })]);
  } catch (error) {
    throw typeof error === "string" ? new Error(error) : error;
  } finally {
    signal.removeEventListener("abort", onAbort);
    cancel();
  }
}

function content(reply: Reply): string {
  if ("overflow" in reply) throw new Error("O conteúdo excede o limite do Apple Intelligence. Reduza o contexto ou escolha outro provedor de IA.");
  return reply.text;
}

export async function generateWithApple(settings: AiSettings, prompt: string, opts: GenerateOptions = {}): Promise<string> {
  return content(await appleRequest(settings, "summary", prompt, opts));
}

export async function chatWithApple(settings: AiSettings, messages: ChatMessage[], opts: GenerateOptions = {}): Promise<string> {
  return content(await appleRequest(settings, "chat", JSON.stringify(messages), opts));
}
