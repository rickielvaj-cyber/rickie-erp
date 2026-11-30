"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { exactOption, filterOptions, type ComboOption } from "@/lib/combo-pick";

/**
 * Pengganti <select> yang bisa diketik: ketik sebagian kata, daftar menyempit, pilih dengan klik atau panah + Enter.
 * Nilai yang dikirim form adalah id pilihan (input tersembunyi `name`). `emptyLabel` (mis. "No project") menambahkan
 * pilihan kosong dengan nilai `emptyValue`; tanpa itu pilihan wajib. Ketikan yang tidak cocok dengan pilihan mana pun
 * tidak diterima (pesan validasi peramban), jadi tidak ada nilai setengah jadi yang ikut terkirim.
 */
export function ComboSelect({
  id,
  name,
  options,
  defaultId,
  emptyLabel,
  emptyValue = "",
  placeholder = "Type to search",
  noMatchText = "No match.",
  invalidText = "Choose an option from the list.",
  inputClass,
  onSelect,
}: {
  id?: string;
  name: string;
  options: ComboOption[];
  defaultId?: string | null;
  emptyLabel?: string;
  emptyValue?: string;
  placeholder?: string;
  noMatchText?: React.ReactNode;
  invalidText?: string;
  inputClass: string;
  onSelect?: (id: string) => void;
}) {
  const required = emptyLabel === undefined;
  const listId = useId();
  const initial = options.find((o) => o.id === defaultId) ?? null;
  const [text, setText] = useState(initial?.label ?? "");
  const [selected, setSelected] = useState<ComboOption | null>(initial);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  const EMPTY: ComboOption = useMemo(() => ({ id: emptyValue, label: emptyLabel ?? "" }), [emptyValue, emptyLabel]);
  const typing = !(selected && text === selected.label) && text.trim() !== "";
  const rows = useMemo(() => {
    const found = filterOptions(options, selected && text === selected.label ? "" : text);
    return emptyLabel !== undefined && !typing ? [EMPTY, ...found] : found;
  }, [options, text, selected, emptyLabel, typing, EMPTY]);

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    if (selected || (!required && text.trim() === "")) el.setCustomValidity("");
    else el.setCustomValidity(invalidText);
  }, [selected, text, required, invalidText]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  const pick = (o: ComboOption) => {
    const isEmpty = emptyLabel !== undefined && o === EMPTY;
    setSelected(isEmpty ? null : o);
    setText(isEmpty ? "" : o.label);
    setOpen(false);
    onSelect?.(o.id);
  };

  const onChange = (value: string) => {
    setText(value);
    const exact = exactOption(options, value);
    setSelected(exact);
    onSelect?.(exact ? exact.id : emptyValue);
    setActive(0);
    setOpen(true);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(rows.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && rows[active]) {
      e.preventDefault(); // jangan mengirim form: Enter di sini berarti memilih
      pick(rows[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const showNoMatch = rows.length === 0;
  return (
    <div ref={root} className="relative">
      <input type="hidden" name={name} value={selected?.id ?? emptyValue} />
      <input
        id={id}
        ref={input}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && rows[active] ? `${listId}-${rows[active].id || "empty"}` : undefined}
        required={required}
        autoComplete="off"
        placeholder={emptyLabel !== undefined ? emptyLabel : placeholder}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={inputClass}
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-border bg-background py-1 shadow-pop">
          {showNoMatch && <li className="px-3.5 py-2 text-sm text-muted">{noMatchText}</li>}
          {rows.map((o, i) => (
            <li
              key={o.id || "empty"}
              id={`${listId}-${o.id || "empty"}`}
              role="option"
              aria-selected={o === EMPTY ? !selected : selected?.id === o.id}
              onPointerDown={(e) => {
                e.preventDefault(); // jangan memindahkan fokus dari input sebelum memilih
                pick(o);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-baseline justify-between gap-3 px-3.5 py-2 text-base ${i === active ? "bg-surface" : ""} ${o === EMPTY ? "text-muted" : ""}`}
            >
              <span className="min-w-0 truncate">{o.label}</span>
              {o.hint && <span className="shrink-0 text-xs text-muted">{o.hint}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
