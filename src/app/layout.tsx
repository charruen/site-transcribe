import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Transcribe — Transcription audio",
  description:
    "Enregistrez ou importez un audio (réunions, cours, notes vocales) et obtenez une transcription prête pour NotebookLM.",
  applicationName: "Transcribe",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Transcribe",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className="dark">
      <body className="min-h-[100dvh] bg-black text-[#F5F5F7] antialiased selection:bg-blue-500/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
