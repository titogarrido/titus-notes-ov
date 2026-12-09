import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useApp } from "../context/AppContext";

type SpeechStatus = { locales: string[]; supported: boolean; ready: boolean };

export function AppleModelStatus({ language }: { language: string }) {
  const [status, setStatus] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setStatus("Verificando Apple Intelligence…");
    invoke("apple_service", { operation: "model", locale: language })
      .then(() => { if (active) setStatus("Modelo local pronto. As notas ficam neste Mac durante a geração."); })
      .catch(error => { if (active) setStatus(String(error)); });
    return () => { active = false; };
  }, [language, retry]);
  return <div className="settings-desc" role="status">
    {status} <button className="btn-secondary" onClick={() => setRetry(n => n + 1)}>Verificar novamente</button>
  </div>;
}

export function SpeechSettings() {
  const { db, saveDatabase } = useApp();
  const locale = db.appleSpeechLocale;
  const [status, setStatus] = useState<SpeechStatus>();
  const [error, setError] = useState("");
  const [installing, setInstalling] = useState(false);
  const [retry, setRetry] = useState(0);
  const select = (value?: string) => saveDatabase(prev => ({ ...prev, appleSpeechLocale: value }));

  useEffect(() => {
    let active = true;
    setStatus(undefined);
    setError("");
    if (!locale) return;
    invoke<SpeechStatus>("apple_service", { operation: "speech", locale })
      .then(value => { if (active) setStatus(value); })
      .catch(error => { if (active) setError(String(error)); });
    return () => { active = false; };
  }, [locale, retry]);

  async function install() {
    setInstalling(true);
    setError("");
    try {
      await invoke("apple_service", { operation: "install", locale });
      setRetry(n => n + 1);
    } catch (e) { setError(String(e)); }
    finally { setInstalling(false); }
  }

  const names = new Intl.DisplayNames(["pt-BR"], { type: "language" });
  return <div style={{ marginBottom: 16, display: "grid", gap: 8, justifyItems: "start" }}>
    <label className="settings-title">Motor de transcrição
      <select className="form-select" value={locale ? "apple" : "parakeet"} disabled={installing}
        onChange={e => void select(e.target.value === "apple" ? "pt-BR" : undefined)}>
        <option value="parakeet">Parakeet v3 (local)</option>
        <option value="apple">Apple Speech (local)</option>
      </select>
    </label>
    {locale ? <>
      <span className="settings-desc">Requer macOS 26 ou posterior. Escolha o idioma falado na reunião.</span>
      <label className="settings-title">Idioma da fala
        <select className="form-select" value={locale} disabled={installing}
          onChange={e => void select(e.target.value)}>
          {[...new Set([locale, ...(status?.locales ?? [])])].map(id =>
            <option key={id} value={id}>{names.of(id) ?? id}</option>)}
        </select>
      </label>
      <span className="settings-desc" role="status">
        {error || (installing ? "Instalando idioma…" : !status ? "Verificando Apple Speech…"
          : status.ready ? "Idioma instalado. Pronto para transcrever neste Mac."
          : status.supported ? "Baixe o idioma antes de transcrever."
          : "Idioma indisponível neste Mac. Escolha outro idioma ou use Parakeet.")}
      </span>
      {status?.supported && !status.ready &&
        <button className="btn-primary" disabled={installing} onClick={install}>Baixar idioma</button>}
      <button className="btn-secondary" disabled={installing} onClick={() => setRetry(n => n + 1)}>Verificar novamente</button>
      <span className="settings-desc">A identificação de participantes por voz continua usando Parakeet e Nemotron.</span>
    </> : <span className="settings-desc">O Parakeet reconhece vários idiomas, incluindo português, e funciona offline após o download.</span>}
  </div>;
}
