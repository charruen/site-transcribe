import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CVL Transcribe — Réunions Lycée Jean Perrin",
  description:
    "Enregistrez ou importez l'audio de vos réunions (CVL, CAVL, CA, MDLE) et obtenez une transcription prête pour NotebookLM.",
  applicationName: "CVL Transcribe",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "CVL Transcribe",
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
