import React, { useState } from "react";
import { ArrowUpCircle, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import { useAppUpdates } from "../context/UpdateContext";

export const UpdateNotice: React.FC = () => {
  const { setCurrentView } = useApp();
  const { updateStatus } = useAppUpdates();
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  if (updateStatus.kind !== "available" || dismissedVersion === updateStatus.version) return null;

  return (
    <div className="update-notice" role="status" aria-live="polite">
      <ArrowUpCircle size={20} aria-hidden="true" />
      <div className="update-notice-text">
        <strong>Nova versão disponível: {updateStatus.version}</strong>
        <span>Uma atualização do Titus Notes está pronta para baixar.</span>
      </div>
      <button className="btn-primary" onClick={() => {
        setCurrentView("configuracoes");
        requestAnimationFrame(() => document.getElementById("section-updates")?.scrollIntoView({ behavior: "smooth", block: "start" }));
      }}>Ver atualização</button>
      <button className="update-notice-dismiss" aria-label="Dispensar aviso de atualização"
        onClick={() => setDismissedVersion(updateStatus.version)}><X size={16} /></button>
    </div>
  );
};
