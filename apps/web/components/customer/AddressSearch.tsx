"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { AddressSuggestion } from "@/lib/geo";
import styles from "./customer.module.css";

const DEBOUNCE_MS = 400;

type AddressSearchProps = {
  id?: string;
  value: string;
  disabled?: boolean;
  /** Optional lat/lng when the customer picks a suggestion (speeds ETA). */
  onChange: (value: string, coords?: { lat: number; lng: number }) => void;
};

export function AddressSearch({ id, value, disabled = false, onChange }: AddressSearchProps) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const requestSeq = useRef(0);
  /** After a pick, skip the suggest fetch for that exact label so the list stays closed. */
  const skipNextFetchRef = useRef<string | null>(null);

  useEffect(() => {
    const query = value.trim();
    if (query.length < 3) {
      setSuggestions([]);
      setLoading(false);
      setActiveIndex(-1);
      skipNextFetchRef.current = null;
      return;
    }

    if (skipNextFetchRef.current !== null && skipNextFetchRef.current === query) {
      skipNextFetchRef.current = null;
      setSuggestions([]);
      setLoading(false);
      setActiveIndex(-1);
      setOpen(false);
      return;
    }

    const seq = ++requestSeq.current;
    setLoading(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const response = await fetch(`/api/geo/suggest?q=${encodeURIComponent(query)}`, {
            cache: "no-store",
          });
          if (seq !== requestSeq.current) return;
          if (!response.ok) {
            setSuggestions([]);
            return;
          }
          const payload: unknown = await response.json();
          const list = readSuggestions(payload);
          setSuggestions(list);
          setActiveIndex(list.length > 0 ? 0 : -1);
          setOpen(true);
        } catch {
          if (seq !== requestSeq.current) return;
          setSuggestions([]);
        } finally {
          if (seq === requestSeq.current) setLoading(false);
        }
      })();
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [value]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function pick(suggestion: AddressSuggestion) {
    skipNextFetchRef.current = suggestion.label.trim();
    // Invalidate any in-flight suggest so a late response cannot reopen the list.
    requestSeq.current += 1;
    setLoading(false);
    setSuggestions([]);
    setOpen(false);
    setActiveIndex(-1);
    onChange(suggestion.label, { lat: suggestion.lat, lng: suggestion.lng });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % suggestions.length);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
      return;
    }
    if (event.key === "Enter" && activeIndex >= 0 && suggestions[activeIndex]) {
      event.preventDefault();
      pick(suggestions[activeIndex]);
      return;
    }
    if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className={styles.addressSearch} ref={rootRef}>
      <input
        id={id}
        className={styles.input}
        name="address"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open && suggestions.length > 0}
        aria-controls={listId}
        aria-activedescendant={
          activeIndex >= 0 && suggestions[activeIndex]
            ? `${listId}-${suggestions[activeIndex].id}`
            : undefined
        }
        autoComplete="off"
        value={value}
        required
        minLength={12}
        disabled={disabled}
        placeholder="Start typing a street address…"
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (suggestions.length > 0) setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {loading ? <p className={styles.addressHint}>Searching addresses…</p> : null}
      {open && suggestions.length > 0 ? (
        <ul className={styles.addressList} id={listId} role="listbox">
          {suggestions.map((suggestion, index) => {
            const active = index === activeIndex;
            return (
              <li key={suggestion.id} role="presentation">
                <button
                  type="button"
                  id={`${listId}-${suggestion.id}`}
                  role="option"
                  aria-selected={active}
                  className={active ? `${styles.addressOption} ${styles.addressOptionActive}` : styles.addressOption}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(event) => {
                    // Prevent input blur before the pick; one press fills and closes.
                    event.preventDefault();
                    pick(suggestion);
                  }}
                >
                  {suggestion.label}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {!loading && open && value.trim().length >= 3 && suggestions.length === 0 ? (
        <p className={styles.addressHint}>No street matches yet — keep typing number, street, city.</p>
      ) : null}
    </div>
  );
}

function readSuggestions(value: unknown): AddressSuggestion[] {
  if (!value || typeof value !== "object" || !("suggestions" in value)) return [];
  const list = (value as { suggestions: unknown }).suggestions;
  if (!Array.isArray(list)) return [];
  const out: AddressSuggestion[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Partial<AddressSuggestion>;
    if (
      typeof row.id !== "string" ||
      typeof row.label !== "string" ||
      typeof row.lat !== "number" ||
      typeof row.lng !== "number"
    ) {
      continue;
    }
    out.push({ id: row.id, label: row.label, lat: row.lat, lng: row.lng });
  }
  return out;
}
