export type TranscriptionMode = "smart" | "speaker";

export type ProcessingStage =
  | "idle"
  | "uploading"
  | "transcribing"
  | "done"
  | "error";

export type AudioSourceType = "recording" | "file";

export interface TranscriptionHistoryItem {
  id: string;
  createdAt: string;
  title: string;
  durationSeconds: number | null;
  sourceType: AudioSourceType;
  mode: TranscriptionMode;
  transcript: string;
  fileName: string;
}

export type TranscribeServerEvent =
  | { stage: "uploading"; message: string }
  | { stage: "transcribing"; message: string }
  | {
      stage: "done";
      transcript: string;
      mode: TranscriptionMode;
      language: string;
    }
  | { stage: "error"; message: string };
