import { GoogleGenAI } from "@google/genai";
import { normalizeAudioMimeType } from "@/lib/audio";
import {
  DEFAULT_LANGUAGE_CODE,
  MAX_CUSTOM_VOCABULARY_TERMS,
  TRANSCRIPTION_MODEL,
  parseCustomVocabulary,
} from "@/lib/constants";
import type {
  TranscribeServerEvent,
  TranscriptionMode,
} from "@/types/transcription";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface WordInfoLike {
  type?: string;
  text?: string;
  speaker?: string;
}

function formatSpeakerLabel(
  rawSpeaker: string,
  speakerMap: Map<string, string>,
): string {
  const existing = speakerMap.get(rawSpeaker);
  if (existing) return existing;
  const label = `Intervenant ${speakerMap.size + 1}`;
  speakerMap.set(rawSpeaker, label);
  return label;
}

function extractFormattedTranscript(
  interaction: {
    output_text?: string;
    steps?: Array<{
      content?: Array<{
        annotations?: Array<WordInfoLike>;
      }>;
    }>;
  },
  mode: TranscriptionMode,
): string {
  const fallbackText = interaction.output_text?.trim() ?? "";
  if (mode !== "speaker") {
    return fallbackText;
  }

  const wordInfos: WordInfoLike[] = [];
  for (const step of interaction.steps ?? []) {
    for (const content of step.content ?? []) {
      for (const annotation of content.annotations ?? []) {
        if (annotation?.type === "word_info" && annotation.text) {
          wordInfos.push(annotation);
        }
      }
    }
  }

  const hasSpeakers = wordInfos.some((item) => Boolean(item.speaker));
  if (!hasSpeakers) {
    return fallbackText;
  }

  const speakerMap = new Map<string, string>();
  const turns: Array<{ label: string; parts: string[] }> = [];

  for (const item of wordInfos) {
    const text = item.text?.trim();
    if (!text) continue;
    const rawSpeaker = item.speaker || "Intervenant";
    const label = formatSpeakerLabel(rawSpeaker, speakerMap);

    const lastTurn = turns[turns.length - 1];
    if (lastTurn && lastTurn.label === label) {
      lastTurn.parts.push(text);
    } else {
      turns.push({ label, parts: [text] });
    }
  }

  if (turns.length === 0) {
    return fallbackText;
  }

  return turns
    .map((turn) => `${turn.label} :\n${turn.parts.join(" ").trim()}`)
    .join("\n\n");
}

function resolveLanguageCode(rawLanguage: FormDataEntryValue | null): string {
  if (typeof rawLanguage !== "string" || !rawLanguage.trim()) {
    return DEFAULT_LANGUAGE_CODE;
  }
  const normalized = rawLanguage.trim();
  if (normalized.toLowerCase() === "fr") {
    return "fr-FR";
  }
  return normalized;
}

function parseVocabularyField(rawValue: FormDataEntryValue | null): string[] {
  if (typeof rawValue !== "string" || !rawValue.trim()) {
    return [];
  }
  const trimmed = rawValue.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parseCustomVocabulary(
          parsed.filter((t): t is string => typeof t === "string").join(", "),
        ).slice(0, MAX_CUSTOM_VOCABULARY_TERMS);
      }
    } catch {
      // Fall through to comma-separated parser
    }
  }
  return parseCustomVocabulary(trimmed);
}

function toDetailedErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const anyErr = err as Error & { status?: unknown; code?: unknown; cause?: unknown };
    const statusPrefix =
      typeof anyErr.status === "number" ? `[HTTP ${anyErr.status}] ` : "";
    const detail = err.message || "Erreur sans message";
    return `${statusPrefix}${detail}`;
  }
  if (typeof err === "string") {
    return err;
  }
  try {
    return JSON.stringify(err);
  } catch {
    return "Erreur inconnue lors de la transcription audio.";
  }
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return Response.json(
      {
        stage: "error",
        message:
          "Clé API manquante côté serveur : définissez GEMINI_API_KEY dans .env.local.",
      } satisfies TranscribeServerEvent,
      { status: 500 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      {
        stage: "error",
        message: "Corps de requête invalide ou fichier audio trop volumineux.",
      } satisfies TranscribeServerEvent,
      { status: 400 },
    );
  }

  const audioEntry = formData.get("audio");
  if (!(audioEntry instanceof Blob) || audioEntry.size === 0) {
    return Response.json(
      {
        stage: "error",
        message: "Aucun fichier audio reçu pour la transcription.",
      } satisfies TranscribeServerEvent,
      { status: 400 },
    );
  }

  const rawMode = formData.get("mode");
  const mode: TranscriptionMode = rawMode === "speaker" ? "speaker" : "smart";
  const languageCode = resolveLanguageCode(formData.get("language"));
  const customVocabulary = parseVocabularyField(
    formData.get("customVocabulary"),
  );

  const fileName =
    audioEntry instanceof File && audioEntry.name
      ? audioEntry.name
      : "audio.webm";
  const mimeType = normalizeAudioMimeType(audioEntry.type, fileName);

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (event: TranscribeServerEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: "v1beta" },
      });

      let uploadedFileName: string | undefined;

      try {
        sendEvent({
          stage: "uploading",
          message: "Upload de l'audio…",
        });

        const arrayBuffer = await audioEntry.arrayBuffer();
        const uploadBlob = new Blob([arrayBuffer], { type: mimeType });

        let uploadedFile = await ai.files.upload({
          file: uploadBlob,
          config: {
            mimeType,
            displayName: fileName,
          },
        });

        uploadedFileName = uploadedFile.name;

        // Wait briefly if Gemini marks the uploaded file as PROCESSING
        let pollAttempts = 0;
        while (
          uploadedFile.state === "PROCESSING" &&
          uploadedFile.name &&
          pollAttempts < 20
        ) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          uploadedFile = await ai.files.get({ name: uploadedFile.name });
          pollAttempts += 1;
        }

        if (uploadedFile.state === "FAILED" || !uploadedFile.uri) {
          throw new Error(
            "Le fichier audio n'a pas pu être préparé par la Files API Gemini.",
          );
        }

        sendEvent({
          stage: "transcribing",
          message: "Transcription en cours…",
        });

        const interaction = await ai.interactions.create({
          model: TRANSCRIPTION_MODEL,
          store: false,
          input: [
            {
              type: "audio",
              uri: uploadedFile.uri,
              mime_type: uploadedFile.mimeType || mimeType,
            },
          ],
          generation_config: {
            transcription_config: {
              language_codes: [languageCode],
              ...(customVocabulary.length > 0
                ? { custom_vocabulary: customVocabulary }
                : {}),
              mode:
                mode === "speaker"
                  ? {
                      type: "verbatim",
                      diarization_mode: "speaker",
                    }
                  : "smart",
            },
          },
        });

        const transcript = extractFormattedTranscript(
          interaction as Parameters<typeof extractFormattedTranscript>[0],
          mode,
        );

        if (!transcript) {
          throw new Error(
            "Aucune parole détectée dans cet enregistrement audio.",
          );
        }

        sendEvent({
          stage: "done",
          transcript,
          mode,
          language: languageCode,
        });
      } catch (err) {
        console.error("[transcribe error]", err);
        sendEvent({
          stage: "error",
          message: toDetailedErrorMessage(err),
        });
      } finally {
        if (uploadedFileName) {
          await ai.files
            .delete({ name: uploadedFileName })
            .catch(() => undefined);
        }
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
