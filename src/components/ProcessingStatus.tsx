"use client";

import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import type { ProcessingStage } from "@/types/transcription";

interface ProcessingStatusProps {
  stage: ProcessingStage;
  uploadPercent: number;
  errorMessage: string | null;
  canRetry: boolean;
  onRetry: () => void;
}

const STEPS = [
  { key: "uploading", label: "Upload de l'audio…" },
  { key: "transcribing", label: "Transcription en cours…" },
  { key: "done", label: "Terminé" },
] as const;

export function ProcessingStatus({
  stage,
  uploadPercent,
  errorMessage,
  canRetry,
  onRetry,
}: ProcessingStatusProps) {
  if (stage === "idle") return null;

  if (stage === "error") {
    return (
      <section
        role="alert"
        aria-live="assertive"
        className="rounded-2xl border border-red-500/30 bg-red-950/30 p-4 space-y-3"
      >
        <div className="flex items-start gap-3">
          <AlertCircle
            className="h-5 w-5 shrink-0 text-red-400 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1 min-w-0">
            <h2 className="text-sm font-semibold text-red-200">
              Échec de la transcription
            </h2>
            <p className="text-xs text-red-200/80 leading-relaxed break-words">
              {errorMessage ||
                "Une erreur inattendue est survenue lors du traitement de l'audio."}
            </p>
          </div>
        </div>

        {canRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="w-full min-h-[48px] rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-400/30 px-4 py-2.5 inline-flex items-center justify-center gap-2 text-sm font-medium text-red-100 active:scale-[0.97] transition-transform"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Réessayer l&apos;envoi</span>
          </button>
        )}
      </section>
    );
  }

  const activeIndex =
    stage === "uploading" ? 0 : stage === "transcribing" ? 1 : 2;

  return (
    <section
      aria-live="polite"
      aria-label="Progression du traitement"
      className="rounded-2xl border border-white/10 bg-[#111114] p-4 space-y-3"
    >
      <div className="space-y-2.5">
        {STEPS.map((step, index) => {
          const isCompleted = index < activeIndex || stage === "done";
          const isActive = index === activeIndex && stage !== "done";

          return (
            <div
              key={step.key}
              className="flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                {isCompleted ? (
                  <CheckCircle2
                    className="h-5 w-5 shrink-0 text-emerald-400"
                    aria-hidden="true"
                  />
                ) : isActive ? (
                  <Loader2
                    className="h-5 w-5 shrink-0 text-blue-400 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    className="h-5 w-5 shrink-0 rounded-full border border-white/15 bg-white/[0.03]"
                    aria-hidden="true"
                  />
                )}

                <span
                  className={`text-sm ${
                    isCompleted
                      ? "text-emerald-300 font-medium"
                      : isActive
                        ? "text-white font-medium"
                        : "text-zinc-500"
                  }`}
                >
                  {step.label}
                </span>
              </div>

              {step.key === "uploading" && stage === "uploading" && (
                <span className="text-xs font-mono tabular-nums text-blue-300">
                  {uploadPercent > 0 ? `${uploadPercent}%` : "Envoi…"}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {stage === "uploading" && (
        <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className="h-full rounded-full bg-blue-500 transition-[width] duration-200"
            style={{ width: `${Math.max(8, uploadPercent)}%` }}
          />
        </div>
      )}
    </section>
  );
}
