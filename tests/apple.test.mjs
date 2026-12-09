import assert from "node:assert/strict";
import test from "node:test";
import { localSummary } from "../src/lib/appleSummary.ts";
import { LiveTranscript } from "../src/lib/liveTranscript.ts";

test("late microphone results interleave with remote turns without reordering prior notes", () => {
  const session = new LiveTranscript();
  const original = "Observação anterior\n\n[1:00] outra reunião";
  let text = session.append(original, 12, "(Outros) Combinado");
  text = session.append(text, 4, "(Você) Entrego sexta");
  assert.equal(text, original + "\n\n(Você) Entrego sexta\n\n(Outros) Combinado");
  assert.equal(session.append("Texto substituído", 20, "Fim"), "Texto substituído\n\nFim");
});

test("short summaries send the original template and sources exactly once", async () => {
  const calls = [];
  const result = await localSummary(["fala"], ([speech]) => "Decisões: " + speech, async (...args) => {
    calls.push(args);
    return { text: "Resultado" };
  });
  assert.equal(result, "Resultado");
  assert.deepEqual(calls, [["Decisões: fala", false]]);
});

test("context overflow splits the included source and keeps both ends and custom instructions", async () => {
  const transcript = "Maria " + "pauta ".repeat(900) + " João";
  const result = await localSummary(["ignorar".repeat(2000), transcript],
    ([, speech]) => "## Responsáveis\n" + speech, async (prompt, compress) => {
      assert.ok(!prompt.includes("ignorar"));
      if (prompt.length > 4000) return { overflow: true };
      if (compress) return { text: prompt.includes("Maria") ? "Maria" : "João" };
      return { text: prompt };
    });
  assert.match(result, /## Responsáveis\nMaria\n\nJoão/);
});

test("model failures propagate and an oversized template terminates without losing text", async () => {
  await assert.rejects(localSummary(["fala"], String, async () => { throw Error("indisponível"); }), /indisponível/);
  await assert.rejects(localSummary(["fala"], () => "instrução fixa", async () => ({ overflow: true })), /limite/);
});
