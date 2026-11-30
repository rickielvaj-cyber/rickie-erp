"use client";

import { useMemo } from "react";
import type { PickOption } from "@/lib/client-pick";
import { ComboSelect } from "@/components/ui/ComboSelect";

/**
 * Pemilih klien/partner yang bisa diketik (nama atau alias). `emptyLabel` membuat pilihan kosong sah (mis. "Select client or partner").
 * Nilai yang dikirim form adalah id klien.
 */
export function ClientPicker({
  id,
  name,
  options,
  defaultId,
  required = true,
  emptyLabel,
  emptyValue,
  extra,
  inputClass,
}: {
  id?: string;
  name: string;
  options: PickOption[];
  defaultId?: string | null;
  required?: boolean;
  emptyLabel?: string;
  emptyValue?: string;
  /** Pilihan tambahan di akhir daftar (mis. "(not in client list)" untuk filter). */
  extra?: { id: string; label: string }[];
  inputClass: string;
}) {
  const combo = useMemo(
    () => [
      ...options.map((o) => ({ id: o.id, label: o.name, hint: o.kind === "partner" ? "Partner" : "Client", keywords: o.aliases })),
      ...(extra ?? []),
    ],
    [options, extra],
  );
  return (
    <ComboSelect
      id={id}
      name={name}
      options={combo}
      defaultId={defaultId}
      emptyLabel={required ? undefined : (emptyLabel ?? "No client")}
      emptyValue={emptyValue}
      placeholder="Type to search clients and partners"
      noMatchText="No match. Use “Add a client or partner” below."
      invalidText="Choose a client or partner from the list."
      inputClass={inputClass}
    />
  );
}
