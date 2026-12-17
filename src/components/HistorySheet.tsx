"use client";

import { useEffect } from "react";
import { Clock, Trash2, X } from "lucide-react";
import { formatDuration } from "@/lib/constants";
import type { TranscriptionHistoryItem } from "@/types/transcription";

interface HistorySheetProps {
  isOpen: boolean;
  items: TranscriptionHistoryItem[];
  onClose: () => void;
  onSelect: (item: TranscriptionHistoryItem) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export function HistorySheet({
  isOpen,
  items,
  onClose,
  onSelect,
  onDelete,
  onClearAll,
}: HistorySheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Historique des transcriptions"
    >
      {/* Dimming scrim */}
      <button
        type="button"
        aria-label="Fermer l'historique"
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-sm"
      />

      {/* Translucent sheet */}
      <div className="relative z-10 w-full max-w-lg max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-white/15 bg-[#121216] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
        {/* Grabber handle on mobile */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-blue-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-white">
              Historique ({items.length}/10)
            </h2>
          </div>

          <div className="flex items-center gap-1">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-red-400 hover:bg-red-500/10 active:scale-[0.97] transition-all"
              >
                Tout effacer
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.06] active:scale-[0.97] transition-all"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {items.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-300">
                Aucune transcription enregistrée
              </p>
              <p className="text-xs text-zinc-500">
                Les 10 dernières transcriptions sont conservées localement sur cet appareil.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const dateLabel = new Date(item.createdAt).toLocaleString(
                "fr-FR",
                {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                },
              );

              return (
                <div
                  key={item.id}
                  className="flex items-stretch gap-2 rounded-2xl border border-white/10 bg-[#1A1A1F] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(item);
                      onClose();
                    }}
                    className="flex-1 min-w-0 min-h-[60px] px-4 py-3 text-left hover:bg-white/[0.03] active:bg-white/[0.06] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-white truncate">
                        {item.title}
                      </span>
                      <span className="shrink-0 text-[11px] text-zinc-400">
                        {dateLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400 line-clamp-2">
                      {item.transcript}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-zinc-500">
                      <span>
                        {item.mode === "smart" ? "Smart" : "Intervenants"}
                      </span>
                      {item.durationSeconds !== null && (
                        <span>· {formatDuration(item.durationSeconds)}</span>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`Supprimer ${item.title}`}
                    onClick={() => onDelete(item.id)}
                    className="min-w-[48px] px-3 flex items-center justify-center text-zinc-500 hover:text-red-400 hover:bg-red-500/10 active:scale-[0.95] transition-all border-l border-white/[0.06]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
