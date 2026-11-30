"use client";

import { useSyncExternalStore } from "react";
import { COLLAPSE_EVENT, collapseKey, parseCollapseState, type CollapseState } from "@/lib/project-ui";

// Keadaan lipat fase per proyek di localStorage; dibaca lewat useSyncExternalStore supaya semua fase dan tombol "Collapse all" selalu sepakat dan
// server (yang tidak punya localStorage) merender keadaan bawaan tanpa ketidakcocokan hidrasi.

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(COLLAPSE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(COLLAPSE_EVENT, onChange);
  };
}

function read(projectId: string): string | null {
  try {
    return window.localStorage.getItem(collapseKey(projectId));
  } catch {
    return null;
  }
}

/** Isi mentah localStorage (string stabil); di server selalu null. */
export function useCollapseRaw(projectId: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => read(projectId),
    () => null,
  );
}

export const readCollapse = (projectId: string): CollapseState => parseCollapseState(read(projectId));

export function writeCollapse(projectId: string, state: CollapseState): void {
  try {
    window.localStorage.setItem(collapseKey(projectId), JSON.stringify(state));
  } catch {
    /* penyimpanan diblokir: keadaan hanya berlaku selama halaman terbuka */
  }
  window.dispatchEvent(new Event(COLLAPSE_EVENT));
}
