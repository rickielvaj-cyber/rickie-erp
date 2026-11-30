// Daftar proyek di sisi kiri halaman proyek: pengelompokan per klien dan penyaringan. Murni supaya mudah diuji.

export type SwitcherProject = {
  id: string;
  name: string;
  clientName: string;
  status: "planning" | "active" | "on_hold" | "done";
  phasesDone: number;
  phasesTotal: number;
};

export type SwitcherGroup = { client: string; projects: SwitcherProject[] };

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Saring dan kelompokkan per klien (abjad; urutan proyek di dalam klien dipertahankan).
 * Tanpa ketikan, proyek selesai disembunyikan kecuali `showDone` atau proyek yang sedang dibuka; dengan ketikan, semua
 * proyek yang cocok tampil (semua kata harus ada di nama proyek atau klien).
 */
export function groupForSwitcher(projects: SwitcherProject[], query: string, showDone: boolean, currentId: string): SwitcherGroup[] {
  const words = norm(query).split(" ").filter(Boolean);
  const keep = projects.filter((p) => {
    if (words.length > 0) {
      const hay = norm(`${p.name} ${p.clientName}`);
      return words.every((w) => hay.includes(w));
    }
    return showDone || p.status !== "done" || p.id === currentId;
  });
  const by = new Map<string, SwitcherProject[]>();
  for (const p of keep) by.set(p.clientName, [...(by.get(p.clientName) ?? []), p]);
  return Array.from(by.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([client, list]) => ({ client, projects: list }));
}
