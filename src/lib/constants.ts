export const DEFAULT_CUSTOM_VOCABULARY =
  "CVL, CAVL, CA, MDLE, MDL, CD, CHS, CESCE, CPE, PLE, HSE, NSI, BTS CRCI, PMR, CDI, Pronote, Atrium, M. Fernandez, M. Amalric, Mme Dejean, M. Antar, M. Baccam, Mme Ennasri, M. Barbier, Mandela, Pagnol, Joliot-Curie, Lycée Jean Perrin";

export const TRANSCRIPTION_MODEL = "gemini-transcribe-1";
export const DEFAULT_LANGUAGE_CODE = "fr-FR";
export const MAX_CUSTOM_VOCABULARY_TERMS = 1000;
export const MAX_HISTORY_ITEMS = 10;

export const STORAGE_KEYS = {
  CUSTOM_VOCABULARY: "cvl_transcribe_custom_vocabulary_v1",
  TRANSCRIPTION_MODE: "cvl_transcribe_mode_v1",
  HISTORY: "cvl_transcribe_history_v1",
} as const;

export const ACCEPTED_AUDIO_EXTENSIONS = [
  ".mp3",
  ".m4a",
  ".wav",
  ".ogg",
  ".webm",
] as const;

export const ACCEPTED_AUDIO_INPUT =
  ".mp3,.m4a,.wav,.ogg,.webm,audio/mpeg,audio/mp3,audio/mp4,audio/m4a,audio/x-m4a,audio/wav,audio/x-wav,audio/ogg,audio/webm";

/**
 * Parses a comma- or newline-separated vocabulary string into a deduplicated array
 * capped at Gemini Transcribe 1's 1,000-term limit.
 */
export function parseCustomVocabulary(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const token of raw.split(/[,\n]+/)) {
    const cleaned = token.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= MAX_CUSTOM_VOCABULARY_TERMS) break;
  }

  return result;
}

/**
 * Formats seconds as MM:SS or HH:MM:SS for long meetings.
 */
export function formatDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Builds the API URL, supporting relative paths for web/PWA and optional remote base URL for Capacitor.
 */
export function getApiUrl(path: string): string {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (!base) return path;
  return `${base.replace(/\/+$/, "")}${path}`;
}
