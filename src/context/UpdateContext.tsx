import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { createAppUpdater, UpdateStatus } from "../lib/appUpdater";
import { useApp } from "./AppContext";

interface UpdateContextValue {
  updateStatus: UpdateStatus;
  checkForUpdates: () => Promise<void>;
  installUpdate: () => Promise<void>;
}

const UpdateContext = createContext<UpdateContextValue | null>(null);

export const UpdateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { prepareToExit } = useApp();
  const prepareRef = useRef(prepareToExit);
  prepareRef.current = prepareToExit;
  const updaterRef = useRef<ReturnType<typeof createAppUpdater> | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ kind: "idle" });

  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | undefined;
    const checkIfDue = () => {
      if (document.visibilityState !== "hidden") void updaterRef.current?.checkForUpdates();
    };
    void getVersion().then((currentVersion) => {
      if (cancelled) return;
      updaterRef.current = createAppUpdater({
        currentVersion,
        storage: localStorage,
        check: () => check({ timeout: 15_000 }),
        prepareToExit: () => prepareRef.current(),
        relaunch,
        onState: setUpdateStatus,
      });
      checkIfDue();
      interval = setInterval(checkIfDue, 60_000);
      window.addEventListener("focus", checkIfDue);
      window.addEventListener("online", checkIfDue);
      document.addEventListener("visibilitychange", checkIfDue);
    }).catch((error) => console.warn("Não foi possível iniciar a verificação de atualizações:", error));
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener("focus", checkIfDue);
      window.removeEventListener("online", checkIfDue);
      document.removeEventListener("visibilitychange", checkIfDue);
      updaterRef.current?.dispose();
      updaterRef.current = null;
    };
  }, []);

  return (
    <UpdateContext.Provider value={{
      updateStatus,
      checkForUpdates: () => updaterRef.current?.checkForUpdates(true) ?? Promise.resolve(),
      installUpdate: () => updaterRef.current?.installUpdate() ?? Promise.resolve(),
    }}>
      {children}
    </UpdateContext.Provider>
  );
};

export const useAppUpdates = () => {
  const context = useContext(UpdateContext);
  if (!context) throw new Error("useAppUpdates deve ser usado dentro de UpdateProvider");
  return context;
};
