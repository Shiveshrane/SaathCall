"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  FileText,
  Loader2,
  Mic,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteLocalIncidentReport,
  loadLocalIncidentReports,
  saveLocalIncidentReport,
} from "@/lib/localDb";
import type { SupportedLanguage, VoiceIncidentReport } from "@/lib/types";

interface IncidentReportModalProps {
  open: boolean;
  mockMode: boolean;
  language: SupportedLanguage;
  onClose: () => void;
}

const MAX_RECORD_SECONDS = 28;

async function encodeToMonoWav16k(rawBlob: Blob): Promise<{ blob: Blob; filename: string }> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) throw new Error("no AudioContext");
    const ctx = new AudioCtx();
    try {
      const buf = await rawBlob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(buf.slice(0));
      const input = decoded.getChannelData(0);
      const targetRate = 16000;
      const ratio = decoded.sampleRate / targetRate;
      const outLength = Math.max(1, Math.floor(input.length / ratio));
      const pcm = new Int16Array(outLength);
      for (let i = 0; i < outLength; i += 1) {
        const idx = Math.min(input.length - 1, Math.floor(i * ratio));
        const s = Math.max(-1, Math.min(1, input[idx]));
        pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      const wavBuffer = new ArrayBuffer(44 + pcm.length * 2);
      const view = new DataView(wavBuffer);
      const writeStr = (offset: number, str: string) => {
        for (let i = 0; i < str.length; i += 1) {
          view.setUint8(offset + i, str.charCodeAt(i));
        }
      };
      writeStr(0, "RIFF");
      view.setUint32(4, 36 + pcm.length * 2, true);
      writeStr(8, "WAVE");
      writeStr(12, "fmt ");
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, targetRate, true);
      view.setUint32(28, targetRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, "data");
      view.setUint32(40, pcm.length * 2, true);
      let off = 44;
      for (let i = 0; i < pcm.length; i += 1) {
        view.setInt16(off, pcm[i], true);
        off += 2;
      }
      return { blob: new Blob([wavBuffer], { type: "audio/wav" }), filename: "incident.wav" };
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    const baseMime = (rawBlob.type || "audio/webm").split(";")[0].trim() || "audio/webm";
    const bytes = await rawBlob.arrayBuffer();
    return {
      blob: new Blob([bytes], { type: baseMime }),
      filename: baseMime.includes("mp4") ? "incident.mp4" : "incident.webm",
    };
  }
}

export default function IncidentReportModal({
  open,
  mockMode,
  language,
  onClose,
}: IncidentReportModalProps) {
  const [reports, setReports] = useState<VoiceIncidentReport[]>([]);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!open) return;
    void loadLocalIncidentReports().then(setReports);
  }, [open]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (!open) return null;

  const submitDictate = async (audioBlob: Blob | null, forceMock: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("languageCode", language);
      form.append("mock", forceMock || mockMode ? "true" : "false");
      if (audioBlob && !forceMock && !mockMode) {
        const clean = await encodeToMonoWav16k(audioBlob);
        form.append("file", clean.blob, clean.filename);
      }

      const res = await fetch("/api/dictate", {
        method: "POST",
        body: form,
      });
      const data = (await res.json().catch(() => ({}))) as {
        report?: VoiceIncidentReport;
        error?: string;
      };
      if (!res.ok || !data.report) {
        setError(data.error || "Could not format voice report.");
        return;
      }

      const nextList = await saveLocalIncidentReport(data.report);
      setReports(nextList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dictation failed");
    } finally {
      setBusy(false);
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);
    const rec = recorderRef.current;
    if (rec && rec.state === "recording") {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
  };

  const startRecording = async () => {
    setError(null);
    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Microphone recording is unavailable in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";
      const rec = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: rec.mimeType || "audio/webm",
        });
        chunksRef.current = [];
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (blob.size > 800) {
          void submitDictate(blob, false);
        }
      };

      recorderRef.current = rec;
      rec.start(250);
      setRecording(true);
      setRecordSec(0);

      timerRef.current = setInterval(() => {
        setRecordSec((s) => {
          const next = s + 1;
          if (next >= MAX_RECORD_SECONDS) {
            stopRecording();
          }
          return next;
        });
      }, 1000);
    } catch {
      setError("Microphone permission denied.");
    }
  };

  const handleCopy = async (report: VoiceIncidentReport) => {
    try {
      await navigator.clipboard.writeText(report.police112Message);
      setCopiedId(report.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleShare = async (report: VoiceIncidentReport) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "SaathCall Incident Report",
          text: report.police112Message,
        });
        return;
      } catch {
        // user cancelled
      }
    }
    window.open(
      `https://wa.me/?text=${encodeURIComponent(report.police112Message)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#030407]/82 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Voice Incident Log"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-[460px] flex-col rounded-t-[32px] border border-b-0 border-[#F4EEE3]/15 bg-[#151311] px-5 pb-9 pt-3 text-[#F4EEE3] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#F4EEE3]/20" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="h-[18px] w-[18px] text-[#E9A23B]" />
              <h2 className="text-[18px] font-bold tracking-tight text-[#F4EEE3]">
                Voice Incident Log
              </h2>
            </div>
            <p className="mt-0.5 text-[11px] text-[#ABA396]">
              Powered by <span className="text-[#E9A23B]">Sarvam Dictate</span> — speak in
              Hinglish/Hindi to create a 112-ready report saved privately on your phone.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (recording) stopRecording();
              onClose();
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1E1B18] text-[#ABA396] hover:bg-[#2A2622] hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Record & Sample Controls */}
        <div className="mt-4 space-y-2">
          {!recording ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (mockMode) {
                  void submitDictate(null, true);
                } else {
                  void startRecording();
                }
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#E9A23B] text-[#1A1206] py-3 text-xs font-semibold  transition hover:brightness-105 disabled:opacity-50"
            >
              <Mic className="h-4 w-4" />
              <span>
                {mockMode
                  ? "Generate Sample Voice Report (0 Credits)"
                  : "Record Voice Note (Up to 28s)"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 py-3 text-xs font-semibold text-white transition hover:bg-rose-500"
            >
              <Square className="h-3.5 w-3.5" />
              <span>
                Stop &amp; Format ({recordSec}s / {MAX_RECORD_SECONDS}s)
              </span>
            </button>
          )}

          {!mockMode && !recording && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void submitDictate(null, true);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] py-2 text-[11px] font-medium text-[#D6CEC0] transition hover:bg-[#2A2622] disabled:opacity-50"
            >
              <Sparkles className="h-3 w-3 text-[#E9A23B]" />
              Try Sample Report (0 Credits)
            </button>
          )}
        </div>

        {busy && (
          <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-[#D9826A]/30 bg-amber-950/25 py-2.5 text-xs text-amber-200">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Formatting report with Sarvam Dictate...</span>
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        {/* Saved On-Device Incident Reports */}
        <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#6F685E]">
            <span>On-Device Reports ({reports.length})</span>
            <span className="inline-flex items-center gap-1 text-[#E9A23B]">
              <ShieldCheck className="h-3 w-3" />
              IndexedDB Only
            </span>
          </div>

          {reports.length === 0 ? (
            <p className="rounded-2xl border border-[#F4EEE3]/[0.08]/80 bg-[#151311]/60 p-4 text-center text-xs text-[#6F685E]">
              No saved reports yet. Record a short Hinglish or regional voice note after a ride
              to create a structured 112/family log.
            </p>
          ) : (
            reports.map((r) => (
              <div
                key={r.id}
                className="space-y-2 rounded-2xl border border-[#F4EEE3]/[0.08] bg-[#151311] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      r.severity === "HIGH"
                        ? "bg-rose-500/20 text-rose-300"
                        : r.severity === "MEDIUM"
                          ? "bg-amber-500/20 text-[#E9A23B]"
                          : "bg-emerald-500/20 text-[#E9A23B]"
                    }`}
                  >
                    {r.severity} PRIORITY
                  </span>
                  <span className="font-mono text-[10px] text-[#6F685E]">
                    {r.timeMentioned} • {r.source === "dictate" ? "Dictate" : "Sample"}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#F4EEE3]">{r.summary}</p>

                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#ABA396]">
                  <div className="rounded-lg bg-[#1E1B18] px-2 py-1">
                    <span className="block text-[9px] uppercase text-[#6F685E]">Vehicle</span>
                    <span className="font-mono text-[#F4EEE3]">{r.vehicleOrPlate}</span>
                  </div>
                  <div className="rounded-lg bg-[#1E1B18] px-2 py-1">
                    <span className="block text-[9px] uppercase text-[#6F685E]">Area</span>
                    <span className="truncate text-[#F4EEE3]">{r.locationMentioned}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopy(r);
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#F4EEE3]/15 bg-[#1E1B18] py-1.5 text-[11px] font-medium text-[#F4EEE3] hover:bg-[#2A2622]"
                  >
                    {copiedId === r.id ? (
                      <>
                        <Check className="h-3 w-3 text-[#E9A23B]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy 112 Text
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleShare(r);
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#E9A23B] text-[#1A1206] py-1.5 text-[11px] font-semibold  hover:brightness-105"
                  >
                    <Share2 className="h-3 w-3" />
                    Share
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void deleteLocalIncidentReport(r.id).then(setReports);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] text-rose-400 hover:bg-rose-500/15"
                    aria-label="Delete report"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
