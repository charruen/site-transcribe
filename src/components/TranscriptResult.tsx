"use client";

import { useState } from "react";
import { Check, Copy, Download, FileText } from "lucide-react";
import { formatForNotebookLM } from "@/lib/storage";
import type { TranscriptionMode } from "@/types/transcription";

interface TranscriptResultProps {
  transcript: string;
  title: string;
  onTitleChange: (title: string) => void;
  createdAt: string;
  mode: TranscriptionMode;
}

export function TranscriptResult({
  transcript,
  title,
  onTitleChange,
  createdAt,
  mode,
}: TranscriptResultProps) {
  const [copied, setCopied] = useState(false);

  if (!transcript.trim()) return null;

  const formattedText = formatForNotebookLM(transcript, {
    title,
    createdAt,
    mode,
  });

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(formattedText);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate?.(15);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback for older Android WebViews if clipboard API is restricted
      const textarea = document.createElement("textarea");
      textarea.value = formattedText;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }

  function handleDownloadTxt() {
    const safeSlug = (title || "transcription-reunion")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    const blob = new Blob([formattedText], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeSlug || "transcription"}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <section
      aria-label="Résultat de la transcription"
      className="rounded-2xl border border-white/10 bg-[#111114] p-4 space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-zinc-400">
          <FileText className="h-4 w-4 text-blue-400" aria-hidden="true" />
          <span>Transcription prête</span>
        </div>
        <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] text-zinc-300">
          {mode === "smart" ? "Smart" : "Intervenants"}
        </span>
      </div>

      {/* Editable meeting title for NotebookLM export */}
      <div>
        <label htmlFor="meeting-title-input" className="sr-only">
          Titre de la réunion
        </label>
        <input
          id="meeting-title-input"
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Titre de la réunion (ex: CVL du 17 décembre)"
          className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#1A1A1F] px-3.5 py-2 text-sm font-medium text-white placeholder:text-zinc-500 focus:border-blue-400/60 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
      </div>

      {/* Scrollable transcript text */}
      <div
        tabIndex={0}
        aria-label="Texte transcrit"
        className="transcript-scroll max-h-[340px] overflow-y-auto rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4 text-[15px] leading-[1.6] text-zinc-100 whitespace-pre-wrap break-words select-text"
      >
        {transcript}
      </div>

      {/* Action buttons */}
      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={handleCopy}
          className={`w-full min-h-[54px] rounded-2xl px-5 py-3.5 inline-flex items-center justify-center gap-2.5 text-base font-semibold transition-all active:scale-[0.97] ${
            copied
              ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/20"
              : "bg-blue-500 hover:bg-blue-400 text-white shadow-lg shadow-blue-500/20"
          }`}
        >
          {copied ? (
            <>
              <Check className="h-5 w-5" aria-hidden="true" />
              <span>Copié !</span>
            </>
          ) : (
            <>
              <Copy className="h-5 w-5" aria-hidden="true" />
              <span>Copier pour NotebookLM</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleDownloadTxt}
          className="w-full min-h-[48px] rounded-2xl border border-white/12 bg-[#1A1A1F] hover:bg-[#222229] px-4 py-3 inline-flex items-center justify-center gap-2 text-sm font-medium text-zinc-200 active:scale-[0.97] transition-all"
        >
          <Download className="h-4 w-4 text-zinc-400" aria-hidden="true" />
          <span>Télécharger en .txt</span>
        </button>
      </div>
    </section>
  );
}
