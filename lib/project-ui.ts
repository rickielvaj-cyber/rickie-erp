// Keadaan UI halaman Proyek: fase yang dilipat. Pilihan disimpan per proyek di localStorage (per perangkat). Murni (tanpa DOM) supaya bisa diuji.

export type CollapseState = Record<string, boolean>;
export const collapseKey = (projectId: string) => `project-collapse-v1:${projectId}`;
export const COLLAPSE_EVENT = "project-collapse-change";

/** Fase yang sudah selesai terlipat secara bawaan (mengurangi kebisingan); yang lain terbuka. Pilihan pengguna selalu menang. */
export const defaultCollapsedFor = (status: string): boolean => status === "done";

/** Baca dari localStorage (tidak dipercaya): hanya pasangan id->boolean, dibatasi jumlah dan panjang kuncinya. */
export function parseCollapseState(raw: string | null): CollapseState {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const out: CollapseState = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>).slice(0, 200)) if (typeof v === "boolean" && k.length <= 64) out[k] = v;
    return out;
  } catch {
    return {};
  }
}

export const isPhaseCollapsed = (state: CollapseState, phaseId: string, defaultCollapsed: boolean): boolean => state[phaseId] ?? defaultCollapsed;

export const withPhase = (state: CollapseState, phaseId: string, collapsed: boolean): CollapseState => ({ ...state, [phaseId]: collapsed });

/** Lipat atau buka semua fase sekaligus; fase yang sudah tidak ada ikut dibersihkan dari penyimpanan. */
export function withAll(phaseIds: readonly string[], collapsed: boolean): CollapseState {
  return Object.fromEntries(phaseIds.map((id) => [id, collapsed]));
}
