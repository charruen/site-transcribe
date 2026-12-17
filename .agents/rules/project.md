---
description: Règles techniques et sécurité pour l'app mobile cvl-transcribe (Next.js, Tailwind, Gemini Transcribe 1)
globs: "**/*"
alwaysApply: true
---

# Règles du projet cvl-transcribe

## Stack obligatoire
- Next.js (App Router), TypeScript strict, Tailwind CSS.
- Mobile-first absolu : interface sombre épurée, boutons larges, utilisable à une main sur Android.
- SDK officiel `@google/genai` uniquement.

## Sécurité (non négociable)
- Ne JAMAIS exposer `GEMINI_API_KEY` côté client (pas de `NEXT_PUBLIC_`).
- Toutes les requêtes vers l'API Gemini passent exclusivement par une route API serveur (`POST /api/transcribe`).
- Utiliser la Files API (`ai.files.upload`) pour les fichiers audio lourds, puis supprimer le fichier distant une fois la transcription terminée.

## Configuration Gemini Transcribe 1
- Modèle : `gemini-transcribe-1`
- Langue par défaut : `fr`
- Mode par défaut : `smart_transcription: true`
- Si `Speaker labels` est activé par l'utilisateur, désactiver automatiquement `Smart transcription` (les deux options sont mutuellement exclusives).