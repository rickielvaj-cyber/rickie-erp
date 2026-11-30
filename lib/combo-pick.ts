// Pencarian untuk pemilih berketik (klien, proyek, ...). Murni supaya mudah diuji.

export type ComboOption = { id: string; label: string; hint?: string; keywords?: string[] };

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Pilihan yang cocok dengan ketikan: semua kata ketikan harus ada di label atau kata kunci (urutan bebas, huruf besar-kecil
 * dan tanda baca diabaikan). Label yang diawali ketikan lebih dulu, lalu abjad. Ketikan kosong = semua pilihan.
 */
export function filterOptions(options: ComboOption[], query: string): ComboOption[] {
  const words = norm(query).split(" ").filter(Boolean);
  const matches = options.filter((o) => {
    if (words.length === 0) return true;
    const hay = [o.label, ...(o.keywords ?? [])].map(norm);
    return words.every((w) => hay.some((h) => h.includes(w)));
  });
  const q = norm(query);
  const starts = (o: ComboOption) => (q && norm(o.label).startsWith(q) ? 0 : 1);
  return matches.sort((a, b) => starts(a) - starts(b) || a.label.localeCompare(b.label));
}

/** Label persis (abaikan huruf besar-kecil dan spasi ganda) -> pilihan; null bila tidak ada. */
export function exactOption(options: ComboOption[], text: string): ComboOption | null {
  const t = norm(text);
  return t ? (options.find((o) => norm(o.label) === t) ?? null) : null;
}
