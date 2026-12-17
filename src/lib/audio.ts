const EXTENSION_MIME_MAP: Record<string, string> = {
  mp3: "audio/mp3",
  m4a: "audio/m4a",
  mp4: "audio/m4a",
  wav: "audio/wav",
  ogg: "audio/ogg",
  opus: "audio/opus",
  webm: "audio/webm",
  aac: "audio/aac",
  flac: "audio/flac",
};

const MIME_NORMALIZATION_MAP: Record<string, string> = {
  "audio/mp3": "audio/mp3",
  "audio/mpeg": "audio/mpeg",
  "audio/mp4": "audio/m4a",
  "audio/x-m4a": "audio/m4a",
  "audio/m4a": "audio/m4a",
  "audio/aac": "audio/aac",
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/ogg": "audio/ogg",
  "audio/opus": "audio/opus",
  "audio/webm": "audio/webm",
  "video/webm": "audio/webm",
  "audio/flac": "audio/flac",
  "audio/x-flac": "audio/flac",
};

/**
 * Normalizes browser/OS MIME types (stripping codec params and fixing aliases like x-m4a or audio/mp4)
 * to MIME types accepted by Gemini Transcribe 1.
 */
export function normalizeAudioMimeType(
  rawMimeType: string | undefined | null,
  fileName?: string | null,
): string {
  const baseMime = rawMimeType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (baseMime && MIME_NORMALIZATION_MAP[baseMime]) {
    return MIME_NORMALIZATION_MAP[baseMime];
  }

  const ext = fileName?.split(".").pop()?.trim().toLowerCase() ?? "";
  if (ext && EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }

  return baseMime || "audio/webm";
}

/**
 * Returns the preferred MediaRecorder MIME type supported by the current mobile/desktop browser.
 */
export function getPreferredRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;

  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];

  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

/**
 * Maps a MIME type to an appropriate file extension for recorded audio uploads.
 */
export function getExtensionFromMimeType(mimeType: string): string {
  const normalized = normalizeAudioMimeType(mimeType);
  switch (normalized) {
    case "audio/mp3":
    case "audio/mpeg":
      return "mp3";
    case "audio/m4a":
      return "m4a";
    case "audio/wav":
      return "wav";
    case "audio/ogg":
      return "ogg";
    case "audio/aac":
      return "aac";
    default:
      return "webm";
  }
}

/**
 * Validates that an uploaded/selected file looks like a supported audio format.
 */
export function isSupportedAudioFile(file: File): boolean {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (["mp3", "m4a", "wav", "ogg", "webm"].includes(ext)) {
    return true;
  }
  const baseMime = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  return Boolean(MIME_NORMALIZATION_MAP[baseMime]);
}
