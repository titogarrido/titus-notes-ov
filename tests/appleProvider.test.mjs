import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const { outputFiles } = await build({
  entryPoints: ["src/lib/ai.ts"], bundle: true, write: false, format: "esm", platform: "node",
  plugins: [{
    name: "mock-tauri",
    setup(build) {
      build.onResolve({ filter: /^@tauri-apps\/api\/core$/ }, () => ({ path: "core", namespace: "mock" }));
      build.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
        contents: "export const invoke = (...args) => globalThis.appleTestInvoke(...args);",
      }));
    },
  }],
});
const ai = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"));
const settings = { provider: "apple", url: "", model: "", language: "pt-BR" };

test("Apple routes chat, generation, action items, summary and availability through the native service", async () => {
  const calls = [];
  globalThis.appleTestInvoke = async (command, args) => {
    calls.push({ command, ...args });
    return { text: args.prompt === "tarefas" ? '[{"title":"Enviar relatório","assignee":"Maria","due":null,"owner":"other"}]' : "Resposta" };
  };
  assert.equal(await ai.generateSummary(settings, "perfil"), "Resposta");
  const history = [{ role: "system", content: "Contexto" }, { role: "user", content: "Pergunta" }];
  assert.equal(await ai.chat(settings, history), "Resposta");
  assert.deepEqual(JSON.parse(calls[1].prompt), history);
  assert.equal(calls[1].operation, "chat");
  assert.equal((await ai.extractActionItems(settings, "tarefas"))[0].assignee, "Maria");
  assert.equal(await ai.generateDocumentSummary(settings, ["reunião"], ([s]) => s), "Resposta");
  assert.deepEqual(await ai.pingProvider(settings), ["Modelo local"]);
  assert.ok(calls.every(c => c.command === "apple_service" && c.locale === "pt-BR"));
});

test("legacy summary preference maps to Apple while normal providers keep their identity", () => {
  assert.equal(ai.aiProvider({ ...settings, provider: "ollama", appleSummaries: true }), "apple");
  for (const provider of ["ollama", "openai", "codex", "apple"]) {
    assert.equal(ai.aiProvider({ ...settings, provider }), provider);
  }
  assert.equal(ai.aiProvider({}), "ollama");
  assert.equal(ai.summaryIdentity(settings).provider, "apple");
});

test("context overflow reports an error and cancellation signals the native request", async () => {
  globalThis.appleTestInvoke = async () => ({ overflow: true });
  await assert.rejects(ai.generateSummary(settings, "longo"), /limite/);
  const calls = [];
  globalThis.appleTestInvoke = (command, args) => {
    calls.push({ command, ...args });
    return command === "apple_cancel" ? Promise.resolve() : new Promise(() => {});
  };
  const ctrl = new AbortController();
  const request = ai.chat(settings, [{ role: "user", content: "Pergunta" }], { signal: ctrl.signal });
  ctrl.abort();
  await assert.rejects(request, { name: "AbortError" });
  assert.equal(calls[1].command, "apple_cancel");
  assert.equal(calls[0].requestId, calls[1].requestId);
});
