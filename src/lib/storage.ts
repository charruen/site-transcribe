import {
  DEFAULT_CUSTOM_VOCABULARY,
  MAX_HISTORY_ITEMS,
  STORAGE_KEYS,
} from "./constants";
import type {
  TranscriptionHistoryItem,
  TranscriptionMode,
} from "@/types/transcription";

const STORAGE_CHANGE_EVENT = "cvl-transcribe-storage-change";
export const EMPTY_HISTORY: TranscriptionHistoryItem[] = [];

let cachedHistoryRaw: string | null = null;
let cachedHistoryItems: TranscriptionHistoryItem[] = EMPTY_HISTORY;

function notifyStorageChange(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(STORAGE_CHANGE_EVENT));
}

export function subscribeStorage(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(STORAGE_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(STORAGE_CHANGE_EVENT, onStoreChange);
  };
}

export function loadCustomVocabulary(): string {
  if (typeof window === "undefined") return DEFAULT_CUSTOM_VOCABULARY;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.CUSTOM_VOCABULARY);
    return saved !== null ? saved : DEFAULT_CUSTOM_VOCABULARY;
  } catch {
    return DEFAULT_CUSTOM_VOCABULARY;
  }
}

export function saveCustomVocabulary(value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.CUSTOM_VOCABULARY, value);
    notifyStorageChange();
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadTranscriptionMode(): TranscriptionMode {
  if (typeof window === "undefined") return "smart";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.TRANSCRIPTION_MODE);
    return saved === "speaker" ? "speaker" : "smart";
  } catch {
    return "smart";
  }
}

export function saveTranscriptionMode(mode: TranscriptionMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.TRANSCRIPTION_MODE, mode);
    notifyStorageChange();
  } catch {
    // Ignore storage errors
  }
}

export function loadHistory(): TranscriptionHistoryItem[] {
  if (typeof window === "undefined") return EMPTY_HISTORY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.HISTORY);
    if (!raw) {
      cachedHistoryRaw = null;
      cachedHistoryItems = EMPTY_HISTORY;
      return EMPTY_HISTORY;
    }
    if (raw === cachedHistoryRaw) {
      return cachedHistoryItems;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedHistoryRaw = raw;
      cachedHistoryItems = EMPTY_HISTORY;
      return EMPTY_HISTORY;
    }
    cachedHistoryRaw = raw;
    cachedHistoryItems = parsed
      .filter(
        (item): item is TranscriptionHistoryItem =>
          Boolean(item) &&
          typeof item.id === "string" &&
          typeof item.transcript === "string" &&
          typeof item.createdAt === "string",
      )
      .slice(0, MAX_HISTORY_ITEMS);
    return cachedHistoryItems;
  } catch {
    return EMPTY_HISTORY;
  }
}

export function saveHistory(items: TranscriptionHistoryItem[]): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = items.slice(0, MAX_HISTORY_ITEMS);
    const serialized = JSON.stringify(trimmed);
    cachedHistoryRaw = serialized;
    cachedHistoryItems = trimmed;
    window.localStorage.setItem(STORAGE_KEYS.HISTORY, serialized);
    notifyStorageChange();
  } catch {
    // Ignore quota errors
  }
}

export function appendHistoryItem(
  item: TranscriptionHistoryItem,
): TranscriptionHistoryItem[] {
  const current = loadHistory();
  const next = [item, ...current.filter((entry) => entry.id !== item.id)].slice(
    0,
    MAX_HISTORY_ITEMS,
  );
  saveHistory(next);
  return next;
}

export function removeHistoryItem(id: string): TranscriptionHistoryItem[] {
  const next = loadHistory().filter((entry) => entry.id !== id);
  saveHistory(next);
  return next;
}

export function clearHistory(): TranscriptionHistoryItem[] {
  saveHistory([]);
  return EMPTY_HISTORY;
}

/**
 * Formats a clean header + transcript block ready to paste as a source into NotebookLM.
 */
export function formatForNotebookLM(
  transcript: string,
  meta?: { title?: string; createdAt?: string; mode?: TranscriptionMode },
): string {
  const trimmed = transcript.trim();
  if (!trimmed) return "";

  const dateLabel = meta?.createdAt
    ? new Date(meta.createdAt).toLocaleString("fr-FR", {
        dateStyle: "long",
        timeStyle: "short",
      })
    : new Date().toLocaleString("fr-FR", {
        dateStyle: "long",
        timeStyle: "short",
      });

  const titleLine =
    meta?.title?.trim() || "Transcription de réunion — Lycée Jean Perrin";
  const modeLabel =
    meta?.mode === "speaker"
      ? "Identification des intervenants"
      : "Transcription intelligente";

  return [
    `# ${titleLine}`,
    `Date : ${dateLabel}`,
    `Mode : ${modeLabel} (Gemini Transcribe 1)`,
    "",
    trimmed,
  ].join("\n");
}
