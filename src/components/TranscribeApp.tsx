"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Clock,
  FileAudio,
  Mic,
  ShieldAlert,
  Square,
  Upload,
  WifiOff,
} from "lucide-react";
import { HistorySheet } from "@/components/HistorySheet";
import { ProcessingStatus } from "@/components/ProcessingStatus";
import { SettingsAccordion } from "@/components/SettingsAccordion";
import { TranscriptResult } from "@/components/TranscriptResult";
import {
  isSupportedAudioFile,
  getExtensionFromMimeType,
  getPreferredRecorderMimeType,
  normalizeAudioMimeType,
} from "@/lib/audio";
import {
  ACCEPTED_AUDIO_INPUT,
  DEFAULT_CUSTOM_VOCABULARY,
  formatDuration,
  getApiUrl,
  parseCustomVocabulary,
} from "@/lib/constants";
import {
  EMPTY_HISTORY,
  appendHistoryItem,
  clearHistory,
  loadCustomVocabulary,
  loadHistory,
  loadTranscriptionMode,
  removeHistoryItem,
  saveCustomVocabulary,
  saveTranscriptionMode,
  subscribeStorage,
} from "@/lib/storage";
import type {
  AudioSourceType,
  ProcessingStage,
  TranscribeServerEvent,
  TranscriptionHistoryItem,
  TranscriptionMode,
} from "@/types/transcription";

const BAR_COUNT = 18;
const INITIAL_BARS = Array.from({ length: BAR_COUNT }, () => 0.14);

function subscribeNetworkStatus(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOfflineSnapshot(): boolean {
  return !navigator.onLine;
}

function getServerOfflineSnapshot(): boolean {
  return false;
}

function getServerModeSnapshot(): TranscriptionMode {
  return "smart";
}

function getServerVocabSnapshot(): string {
  return DEFAULT_CUSTOM_VOCABULARY;
}

function getServerHistorySnapshot(): TranscriptionHistoryItem[] {
  return EMPTY_HISTORY;
}

interface PendingAudio {
  blob: Blob;
  fileName: string;
  sourceType: AudioSourceType;
  durationSeconds: number | null;
}

function buildDefaultTitle(): string {
  const now = new Date();
  const datePart = now.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
  });
  const timePart = now.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `Réunion CVL — ${datePart} ${timePart}`;
}

export function TranscribeApp() {
  const mode = useSyncExternalStore(
    subscribeStorage,
    loadTranscriptionMode,
    getServerModeSnapshot,
  );
  const vocabulary = useSyncExternalStore(
    subscribeStorage,
    loadCustomVocabulary,
    getServerVocabSnapshot,
  );
  const history = useSyncExternalStore(
    subscribeStorage,
    loadHistory,
    getServerHistorySnapshot,
  );
  const isOffline = useSyncExternalStore(
    subscribeNetworkStatus,
    getOfflineSnapshot,
    getServerOfflineSnapshot,
  );
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioBars, setAudioBars] = useState<number[]>(INITIAL_BARS);

  // Processing & result state
  const [stage, setStage] = useState<ProcessingStage>("idle");
  const [uploadPercent, setUploadPercent] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingAudio, setPendingAudio] = useState<PendingAudio | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [transcript, setTranscript] = useState("");
  const [meetingTitle, setMeetingTitle] = useState("");
  const [transcriptCreatedAt, setTranscriptCreatedAt] = useState("");
  const [transcriptMode, setTranscriptMode] =
    useState<TranscriptionMode>("smart");

  // Refs for hardware & async cleanup
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardRecordingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  // Revoke object URL when preview changes or unmounts
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const cleanupRecordingHardware = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => undefined);
      wakeLockRef.current = null;
    }
    setAudioBars(INITIAL_BARS);
  }, []);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      discardRecordingRef.current = true;
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      cleanupRecordingHardware();
      if (xhrRef.current) {
        xhrRef.current.abort();
      }
    };
  }, [cleanupRecordingHardware]);

  const handleModeChange = useCallback((nextMode: TranscriptionMode) => {
    saveTranscriptionMode(nextMode);
  }, []);

  const handleVocabularyChange = useCallback((nextVocab: string) => {
    saveCustomVocabulary(nextVocab);
  }, []);

  const triggerHaptic = useCallback((ms = 12) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate?.(ms);
    }
  }, []);

  const submitTranscription = useCallback(
    (audio: PendingAudio) => {
      if (!navigator.onLine) {
        setStage("error");
        setErrorMessage(
          "Aucune connexion réseau. Reconnectez-vous puis appuyez sur « Réessayer l'envoi ».",
        );
        triggerHaptic(30);
        return;
      }

      if (xhrRef.current) {
        xhrRef.current.abort();
      }

      const activeMode = mode;
      const activeTerms = parseCustomVocabulary(vocabulary);

      setStage("uploading");
      setUploadPercent(0);
      setErrorMessage(null);

      const formData = new FormData();
      formData.append("audio", audio.blob, audio.fileName);
      formData.append("mode", activeMode);
      formData.append("language", "fr");
      formData.append("customVocabulary", JSON.stringify(activeTerms));

      const xhr = new XMLHttpRequest();
      xhrRef.current = xhr;
      let processedLength = 0;
      let completedFromStream = false;

      const processNdjsonChunk = (chunkText: string) => {
        const lines = chunkText.split("\n");
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          let event: TranscribeServerEvent | null = null;
          try {
            event = JSON.parse(line) as TranscribeServerEvent;
          } catch {
            continue;
          }

          if (event.stage === "uploading") {
            setStage("uploading");
            setUploadPercent((prev) => Math.max(prev, 92));
          } else if (event.stage === "transcribing") {
            setUploadPercent(100);
            setStage("transcribing");
          } else if (event.stage === "done") {
            completedFromStream = true;
            const createdAt = new Date().toISOString();
            const title = buildDefaultTitle();
            setStage("done");
            setTranscript(event.transcript);
            setMeetingTitle(title);
            setTranscriptCreatedAt(createdAt);
            setTranscriptMode(event.mode);
            triggerHaptic(18);

            appendHistoryItem({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              createdAt,
              title,
              durationSeconds: audio.durationSeconds,
              sourceType: audio.sourceType,
              mode: event.mode,
              transcript: event.transcript,
              fileName: audio.fileName,
            });
          } else if (event.stage === "error") {
            completedFromStream = true;
            setStage("error");
            setErrorMessage(event.message);
            triggerHaptic(35);
          }
        }
      };

      xhr.open("POST", getApiUrl("/api/transcribe"));

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          // Reserve 90%->100% for server->Gemini upload phase
          const pct = Math.min(90, Math.round((ev.loaded / ev.total) * 90));
          setUploadPercent(pct);
        }
      };

      xhr.upload.onload = () => {
        setUploadPercent((prev) => Math.max(prev, 90));
      };

      xhr.onprogress = () => {
        const responseText = xhr.responseText ?? "";
        if (responseText.length <= processedLength) return;
        const delta = responseText.slice(processedLength);
        const lastNewline = delta.lastIndexOf("\n");
        if (lastNewline === -1) return;
        const completePart = delta.slice(0, lastNewline + 1);
        processedLength += completePart.length;
        processNdjsonChunk(completePart);
      };

      xhr.onload = () => {
        const responseText = xhr.responseText ?? "";
        const remaining = responseText.slice(processedLength);
        if (remaining.trim()) {
          processNdjsonChunk(remaining);
        }

        if (!completedFromStream) {
          if (xhr.status >= 400) {
            setStage("error");
            setErrorMessage(
              `Erreur serveur (${xhr.status}). Vérifiez votre clé GEMINI_API_KEY dans .env.local.`,
            );
            triggerHaptic(35);
          } else {
            setStage("error");
            setErrorMessage("Réponse incomplète du serveur de transcription.");
            triggerHaptic(35);
          }
        }
        xhrRef.current = null;
      };

      xhr.onerror = () => {
        setStage("error");
        setErrorMessage(
          "Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.",
        );
        triggerHaptic(35);
        xhrRef.current = null;
      };

      xhr.send(formData);
    },
    [mode, triggerHaptic, vocabulary],
  );

  const startRecording = useCallback(async () => {
    if (isRecording) return;

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setStage("error");
      setErrorMessage(
        "L'enregistrement audio n'est pas pris en charge sur ce navigateur. Utilisez « Importer un fichier audio ».",
      );
      return;
    }

    setErrorMessage(null);
    setStage("idle");
    discardRecordingRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      // Keep screen awake during long meetings when supported
      if ("wakeLock" in navigator) {
        try {
          wakeLockRef.current = await navigator.wakeLock.request("screen");
        } catch {
          // Optional capability
        }
      }

      // Live audio analyser for continuous visual feedback
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const audioCtx = new AudioCtx();
        audioContextRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        const updateBars = () => {
          analyser.getByteFrequencyData(freqData);
          const nextBars = Array.from({ length: BAR_COUNT }, (_, idx) => {
            const binIndex = Math.min(
              freqData.length - 1,
              Math.floor((idx / BAR_COUNT) * (freqData.length * 0.7)),
            );
            const normalized = freqData[binIndex] / 255;
            return Math.max(0.12, Math.min(1, 0.14 + normalized * 0.86));
          });
          setAudioBars(nextBars);
          rafRef.current = window.requestAnimationFrame(updateBars);
        };
        rafRef.current = window.requestAnimationFrame(updateBars);
      } catch {
        // Fallback if Web Audio API is unavailable
      }

      const preferredMime = getPreferredRecorderMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;
      startTimeRef.current = Date.now();
      setElapsedSeconds(0);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const duration = Math.max(
          1,
          Math.round((Date.now() - startTimeRef.current) / 1000),
        );
        const rawMime = recorder.mimeType || preferredMime || "audio/webm";
        const normalizedMime = normalizeAudioMimeType(rawMime);
        const ext = getExtensionFromMimeType(normalizedMime);
        const blob = new Blob(chunksRef.current, { type: normalizedMime });
        chunksRef.current = [];

        cleanupRecordingHardware();
        setIsRecording(false);

        if (discardRecordingRef.current || blob.size === 0) {
          return;
        }

        const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
        const nextAudio: PendingAudio = {
          blob,
          fileName: `reunion-${stamp}.${ext}`,
          sourceType: "recording",
          durationSeconds: duration,
        };

        setPendingAudio(nextAudio);
        setPreviewUrl(URL.createObjectURL(blob));
        submitTranscription(nextAudio);
      };

      recorder.start(1000);
      setIsRecording(true);
      triggerHaptic(15);

      timerRef.current = window.setInterval(() => {
        setElapsedSeconds(
          Math.floor((Date.now() - startTimeRef.current) / 1000),
        );
      }, 250);
    } catch (err) {
      cleanupRecordingHardware();
      setIsRecording(false);
      setStage("error");
      const msg =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Accès au microphone refusé. Autorisez le micro dans les paramètres du navigateur ou importez un fichier audio."
          : "Impossible d'accéder au microphone sur cet appareil.";
      setErrorMessage(msg);
      triggerHaptic(30);
    }
  }, [
    cleanupRecordingHardware,
    isRecording,
    submitTranscription,
    triggerHaptic,
  ]);

  const stopRecording = useCallback(
    (discard = false) => {
      discardRecordingRef.current = discard;
      triggerHaptic(12);
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      } else {
        cleanupRecordingHardware();
        setIsRecording(false);
      }
    },
    [cleanupRecordingHardware, triggerHaptic],
  );

  const handleFileSelected = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      if (!isSupportedAudioFile(file)) {
        setStage("error");
        setErrorMessage(
          "Format audio non reconnu. Utilisez un fichier .mp3, .m4a, .wav, .ogg ou .webm.",
        );
        return;
      }

      const nextAudio: PendingAudio = {
        blob: file,
        fileName: file.name,
        sourceType: "file",
        durationSeconds: null,
      };
      setPendingAudio(nextAudio);
      setPreviewUrl(URL.createObjectURL(file));
      submitTranscription(nextAudio);
    },
    [submitTranscription],
  );

  const isBusy = stage === "uploading" || stage === "transcribing";

  return (
    <div className="min-h-[100dvh] bg-black text-[#F5F5F7] flex flex-col">
      {/* Translucent Top Bar */}
      <header className="sticky top-0 z-30 glass-chrome border-b border-white/[0.08] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-lg px-4 h-14 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[17px] font-semibold tracking-[-0.015em] text-white truncate">
              CVL Transcribe
            </h1>
            <p className="text-[11px] text-zinc-400 truncate">
              Lycée Jean Perrin · FR
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsHistoryOpen(true)}
            className="min-h-[44px] px-3.5 rounded-full border border-white/12 bg-white/[0.06] hover:bg-white/[0.1] inline-flex items-center gap-2 text-xs font-medium text-zinc-100 active:scale-[0.97] transition-all"
          >
            <Clock className="h-4 w-4 text-blue-400" aria-hidden="true" />
            <span>Historique</span>
            {history.length > 0 && (
              <span className="rounded-full bg-blue-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300 tabular-nums">
                {history.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Scrollable Main Content */}
      <main className="flex-1 mx-auto w-full max-w-lg px-4 pt-4 pb-52 space-y-4">
        {isOffline && (
          <div
            role="status"
            className="rounded-2xl border border-amber-500/30 bg-amber-950/30 px-4 py-3 flex items-center gap-3 text-xs text-amber-200"
          >
            <WifiOff className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <span>
              Hors ligne : vous pouvez consulter l&apos;historique, mais une connexion est requise pour transcrire.
            </span>
          </div>
        )}

        {/* Capture Hero Card */}
        <section
          aria-label="Capture audio"
          className="rounded-3xl border border-white/10 bg-[#111114] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  isRecording
                    ? "bg-red-500 animate-pulse"
                    : isBusy
                      ? "bg-blue-400 animate-pulse"
                      : "bg-emerald-400/80"
                }`}
                aria-hidden="true"
              />
              <span className="text-xs font-medium text-zinc-300">
                {isRecording
                  ? "Enregistrement en cours"
                  : isBusy
                    ? "Traitement en cours"
                    : "Prêt à enregistrer"}
              </span>
            </div>

            <span className="text-[11px] font-mono text-zinc-500">
              gemini-transcribe-1
            </span>
          </div>

          {/* Live Chronometer */}
          <div className="py-2 text-center space-y-3">
            <div
              aria-live="off"
              className="text-5xl font-semibold tracking-[-0.03em] tabular-nums text-white"
            >
              {formatDuration(
                isRecording
                  ? elapsedSeconds
                  : (pendingAudio?.durationSeconds ?? 0),
              )}
            </div>

            {/* GPU-accelerated waveform bars */}
            <div
              aria-hidden="true"
              className="h-10 flex items-center justify-center gap-1.5 px-4"
            >
              {audioBars.map((level, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 h-9 rounded-full origin-center transition-transform duration-75 ${
                    isRecording ? "bg-red-400" : "bg-white/15"
                  }`}
                  style={{ transform: `scaleY(${level})` }}
                />
              ))}
            </div>
          </div>

          {/* Active audio file badge + preview */}
          {pendingAudio && !isRecording && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#1A1A1F] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0 text-zinc-200">
                  <FileAudio
                    className="h-4 w-4 shrink-0 text-blue-400"
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium">
                    {pendingAudio.fileName}
                  </span>
                </div>
                <span className="shrink-0 text-zinc-400 tabular-nums">
                  {(pendingAudio.blob.size / (1024 * 1024)).toFixed(1)} Mo
                </span>
              </div>
              {previewUrl && (
                <audio
                  controls
                  src={previewUrl}
                  className="w-full h-9 accent-blue-500"
                />
              )}
            </div>
          )}

          {/* Discreet confidentiality warning */}
          <div className="flex items-start gap-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2.5">
            <ShieldAlert
              className="h-4 w-4 shrink-0 text-amber-400/90 mt-0.5"
              aria-hidden="true"
            />
            <p className="text-xs text-zinc-400 leading-relaxed">
              Éviter d&apos;envoyer des réunions confidentielles (ex : Conseil de Discipline) sur le palier gratuit.
            </p>
          </div>
        </section>

        {/* Quick Settings Accordion */}
        <SettingsAccordion
          mode={mode}
          onModeChange={handleModeChange}
          vocabulary={vocabulary}
          onVocabularyChange={handleVocabularyChange}
          disabled={isRecording || isBusy}
        />

        {/* Processing Status & Error Handling */}
        <ProcessingStatus
          stage={stage}
          uploadPercent={uploadPercent}
          errorMessage={errorMessage}
          canRetry={Boolean(pendingAudio) && !isBusy && !isRecording}
          onRetry={() => {
            if (pendingAudio) {
              submitTranscription(pendingAudio);
            }
          }}
        />

        {/* Result & NotebookLM Export */}
        <TranscriptResult
          transcript={transcript}
          title={meetingTitle}
          onTitleChange={setMeetingTitle}
          createdAt={transcriptCreatedAt}
          mode={transcriptMode}
        />
      </main>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_AUDIO_INPUT}
        onChange={handleFileSelected}
        className="sr-only"
      />

      {/* Sticky Bottom Thumb-Zone Action Dock */}
      <footer className="fixed bottom-0 inset-x-0 z-30 glass-chrome border-t border-white/[0.12] pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-lg px-4 py-3 flex flex-col gap-2.5">
          {isRecording ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => stopRecording(true)}
                className="min-h-[54px] px-4 rounded-2xl border border-white/12 bg-[#1A1A1F] text-sm font-medium text-zinc-300 active:scale-[0.97] transition-transform"
              >
                Annuler
              </button>

              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="flex-1 min-h-[56px] rounded-2xl bg-red-500 hover:bg-red-400 px-5 py-3.5 inline-flex items-center justify-center gap-2.5 text-base font-semibold text-white shadow-lg shadow-red-500/25 active:scale-[0.97] transition-transform"
              >
                <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Arrêter</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={startRecording}
                className="w-full min-h-[56px] rounded-2xl bg-blue-500 hover:bg-blue-400 px-5 py-3.5 inline-flex items-center justify-center gap-2.5 text-base font-semibold text-white shadow-lg shadow-blue-500/25 active:scale-[0.97] disabled:opacity-50 transition-all"
              >
                <Mic className="h-5 w-5" aria-hidden="true" />
                <span>{isBusy ? "Traitement…" : "Enregistrer"}</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[48px] rounded-2xl border border-white/14 bg-[#1A1A1F] hover:bg-[#23232A] px-4 py-3 inline-flex items-center justify-center gap-2 text-sm font-medium text-zinc-100 active:scale-[0.97] disabled:opacity-50 transition-all"
              >
                <Upload className="h-4 w-4 text-blue-400" aria-hidden="true" />
                <span>Importer un fichier audio</span>
              </button>
            </div>
          )}
        </div>
      </footer>

      {/* Local History Bottom Sheet */}
      <HistorySheet
        isOpen={isHistoryOpen}
        items={history}
        onClose={() => setIsHistoryOpen(false)}
        onSelect={(item) => {
          setTranscript(item.transcript);
          setMeetingTitle(item.title);
          setTranscriptCreatedAt(item.createdAt);
          setTranscriptMode(item.mode);
          setStage("done");
          setErrorMessage(null);
        }}
        onDelete={(id) => {
          removeHistoryItem(id);
        }}
        onClearAll={() => {
          clearHistory();
        }}
      />
    </div>
  );
}
