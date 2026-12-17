"use client";

import { useId, useState } from "react";
import { ChevronDown, SlidersHorizontal, Sparkles, Trash2, Users } from "lucide-react";
import { parseCustomVocabulary } from "@/lib/constants";
import type { TranscriptionMode } from "@/types/transcription";

interface SettingsAccordionProps {
  mode: TranscriptionMode;
  onModeChange: (mode: TranscriptionMode) => void;
  vocabulary: string;
  onVocabularyChange: (value: string) => void;
  disabled?: boolean;
}

export function SettingsAccordion({
  mode,
  onModeChange,
  vocabulary,
  onVocabularyChange,
  disabled = false,
}: SettingsAccordionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const vocabCount = parseCustomVocabulary(vocabulary).length;
  const isEmptyVocab = vocabulary.trim().length === 0;

  return (
    <section
      aria-label="Paramètres rapides"
      className="rounded-2xl border border-white/10 bg-[#111114] overflow-hidden"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-white/[0.04] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-blue-400">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-medium text-white">
              Paramètres rapides
            </div>
            <div className="text-xs text-zinc-400 truncate">
              {mode === "smart" ? "Smart transcription" : "Speaker labels"}
              {vocabCount > 0
                ? ` · ${vocabCount} ${vocabCount > 1 ? "termes" : "terme"}`
                : ""}
            </div>
          </div>
        </div>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-zinc-400 transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={panelId}
          className="border-t border-white/10 px-4 py-4 space-y-5"
        >
          {/* Mutually exclusive mode switch */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Mode de transcription
              </span>
              <span className="text-[11px] text-zinc-500">
                Options exclusives
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Mode de transcription"
              className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#1A1A1F] border border-white/[0.07]"
            >
              <button
                type="button"
                role="radio"
                aria-checked={mode === "smart"}
                disabled={disabled}
                onClick={() => onModeChange("smart")}
                className={`min-h-[48px] px-3 py-2 rounded-lg flex items-center justify-center gap-2 text-xs font-medium transition-all active:scale-[0.97] disabled:opacity-50 ${
                  mode === "smart"
                    ? "bg-blue-500/20 text-blue-300 border border-blue-400/35 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                }`}
              >
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Smart transcription</span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={mode === "speaker"}
                disabled={disabled}
                onClick={() => onModeChange("speaker")}
                className={`min-h-[48px] px-3 py-2 rounded-lg flex items-center justify-center gap-2 text-xs font-medium transition-all active:scale-[0.97] disabled:opacity-50 ${
                  mode === "speaker"
                    ? "bg-blue-500/20 text-blue-300 border border-blue-400/35 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                }`}
              >
                <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Speaker labels</span>
              </button>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              {mode === "smart"
                ? "Nettoie les hésitations, corrige la ponctuation et structure les paragraphes automatiquement."
                : "Identifie les différents intervenants (jusqu'à 8 voix, recommandé pour les audios de moins de 15 min). Désactive Smart transcription."}
            </p>
          </div>

          {/* Custom vocabulary */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="custom-vocabulary-input"
                className="text-xs font-medium uppercase tracking-wider text-zinc-400"
              >
                Vocabulaire personnalisé (optionnel)
              </label>

              <button
                type="button"
                disabled={disabled || isEmptyVocab}
                onClick={() => onVocabularyChange("")}
                className="min-h-[44px] px-2.5 -my-2 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-zinc-200 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none transition-transform"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Effacer</span>
              </button>
            </div>

            <textarea
              id="custom-vocabulary-input"
              rows={3}
              disabled={disabled}
              value={vocabulary}
              onChange={(e) => onVocabularyChange(e.target.value)}
              placeholder="Optionnel — ex : noms propres rares, sigles spécifiques, séparés par des virgules"
              className="w-full rounded-xl border border-white/10 bg-[#1A1A1F] px-3.5 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-blue-400/60 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60 leading-relaxed"
            />
            <p className="text-[11px] text-zinc-500">
              Séparez les termes par des virgules. Sauvegardé automatiquement sur cet appareil.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
