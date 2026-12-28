import { Ionicons } from "@expo/vector-icons";
import {
  AudioModule,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioRecorder,
} from "expo-audio";
import { File } from "expo-file-system";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { API_BASE_URL } from "../constants/defaults";
import {
  deleteIncidentReport,
  loadIncidentReports,
  saveIncidentReport,
} from "../storage/deviceVault";
import { THEME } from "../theme";
import type { SupportedLanguage, VoiceIncidentReport } from "../types";

interface IncidentReportModalProps {
  visible: boolean;
  mockMode: boolean;
  language: SupportedLanguage;
  onClose: () => void;
}

const MAX_RECORD_SEC = 28;

const SPEECH_RECORDING_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  extension: ".m4a",
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
};

export default function IncidentReportModal({
  visible,
  mockMode,
  language,
  onClose,
}: IncidentReportModalProps) {
  const [reports, setReports] = useState<VoiceIncidentReport[]>([]);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<AudioRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!visible) return;
    setReports(loadIncidentReports());
  }, [visible]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const submitDictate = async (uri: string | null, forceMock: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const useMock = forceMock || mockMode;
      let audioBase64: string | undefined;
      if (uri && !useMock) {
        const localFile = new File(uri);
        audioBase64 = await localFile.base64();
      }

      const res = await fetch(`${API_BASE_URL}/api/dictate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          languageCode: language,
          mock: useMock,
          ...(audioBase64
            ? {
                audioBase64,
                mimeType: "audio/mp4",
                filename: "incident.m4a",
              }
            : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        report?: VoiceIncidentReport;
        error?: string;
      };
      if (!res.ok || !data.report) {
        setError(
          data.error || `Could not format voice report (HTTP ${res.status}).`,
        );
        return;
      }

      setReports(saveIncidentReport(data.report));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dictation failed");
    } finally {
      setBusy(false);
    }
  };

  const stopRecording = async () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (!rec) return;
    try {
      await rec.stop();
      // Give iOS AVAudioRecorder a brief moment to finalize the .m4a file header
      await new Promise((r) => setTimeout(r, 150));
      if (rec.uri) {
        await submitDictate(rec.uri, false);
      } else {
        setError("No audio file was saved. Try recording for at least 2 seconds.");
      }
    } catch {
      setError("Could not finish recording.");
    }
  };

  const startRecording = async () => {
    setError(null);
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setError("Microphone permission denied.");
      return;
    }
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
        shouldPlayInBackground: false,
      });
      const rec = new AudioModule.AudioRecorder(SPEECH_RECORDING_OPTIONS);
      await rec.prepareToRecordAsync(SPEECH_RECORDING_OPTIONS);
      rec.record();
      recorderRef.current = rec;
      setRecording(true);
      setSeconds(0);

      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          const next = s + 1;
          if (next >= MAX_RECORD_SEC) {
            void stopRecording();
          }
          return next;
        });
      }, 1000);
    } catch {
      setError("Could not start microphone recording.");
    }
  };

  const handleShare = async (report: VoiceIncidentReport) => {
    try {
      await Share.share({
        title: "SaathCall Incident Report",
        message: report.police112Message,
      });
    } catch {
      // user cancelled
    }
  };

  const handleClose = () => {
    if (recording) void stopRecording();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <Pressable style={styles.backdrop} onPress={handleClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <View style={styles.titleRow}>
                <Ionicons name="document-text-outline" size={18} color="#E9A23B" />
                <Text style={styles.title}>Voice Incident Log</Text>
              </View>
              <Text style={styles.sub}>
                Powered by Sarvam Dictate — speak in Hinglish/Hindi to save a
                112-ready report strictly on your phone (SQLite).
              </Text>
            </View>
            <TouchableOpacity onPress={handleClose} hitSlop={10}>
              <Ionicons name="close" size={22} color="#ABA396" />
            </TouchableOpacity>
          </View>

          {!recording ? (
            <TouchableOpacity
              style={styles.recBtn}
              disabled={busy}
              onPress={() => {
                if (mockMode) void submitDictate(null, true);
                else void startRecording();
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="mic" size={16} color="#fff" />
              <Text style={styles.recBtnText}>
                {mockMode
                  ? "Generate Sample Voice Report (0 Credits)"
                  : "Record Voice Note (Up to 28s)"}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.recBtn, { backgroundColor: "#e11d48" }]}
              onPress={() => void stopRecording()}
              activeOpacity={0.8}
            >
              <Ionicons name="stop" size={16} color="#fff" />
              <Text style={styles.recBtnText}>
                Stop &amp; Format ({seconds}s / {MAX_RECORD_SEC}s)
              </Text>
            </TouchableOpacity>
          )}

          {!mockMode && !recording && (
            <TouchableOpacity
              style={styles.sampleBtn}
              disabled={busy}
              onPress={() => void submitDictate(null, true)}
            >
              <Ionicons name="sparkles" size={13} color="#E9A23B" />
              <Text style={styles.sampleText}>Try Sample Report (0 Credits)</Text>
            </TouchableOpacity>
          )}

          {busy && (
            <View style={styles.busyBox}>
              <ActivityIndicator size="small" color="#E9A23B" />
              <Text style={styles.busyText}>
                Formatting report with Sarvam Dictate...
              </Text>
            </View>
          )}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <View style={styles.listHead}>
            <Text style={styles.listTitle}>
              ON-DEVICE REPORTS ({reports.length})
            </Text>
            <Text style={styles.vaultTag}>SQLite Only</Text>
          </View>

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {reports.length === 0 ? (
              <Text style={styles.emptyText}>
                No saved reports yet. Record a short Hinglish/regional voice
                note after a ride to create a structured 112/family log.
              </Text>
            ) : (
              reports.map((r) => (
                <View key={r.id} style={styles.reportCard}>
                  <View style={styles.reportHead}>
                    <Text
                      style={[
                        styles.sevBadge,
                        r.severity === "HIGH"
                          ? styles.sevHigh
                          : r.severity === "LOW"
                            ? styles.sevLow
                            : styles.sevMed,
                      ]}
                    >
                      {r.severity} PRIORITY
                    </Text>
                    <Text style={styles.timeTag}>
                      {r.timeMentioned} • {r.source === "dictate" ? "Dictate" : "Sample"}
                    </Text>
                  </View>

                  <Text style={styles.summaryText}>{r.summary}</Text>

                  <View style={styles.metaRow}>
                    <View style={styles.metaBox}>
                      <Text style={styles.metaLabel}>VEHICLE</Text>
                      <Text style={styles.metaVal} numberOfLines={1}>
                        {r.vehicleOrPlate}
                      </Text>
                    </View>
                    <View style={styles.metaBox}>
                      <Text style={styles.metaLabel}>AREA</Text>
                      <Text style={styles.metaVal} numberOfLines={1}>
                        {r.locationMentioned}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={styles.shareBtn}
                      onPress={() => void handleShare(r)}
                    >
                      <Ionicons name="share-outline" size={14} color="#1A1206" />
                      <Text style={styles.shareBtnText}>
                        Share 112 / Family Report
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.delBtn}
                      onPress={() => setReports(deleteIncidentReport(r.id))}
                    >
                      <Ionicons name="trash-outline" size={15} color="#fb7185" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(3,4,7,0.82)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "86%",
    backgroundColor: THEME.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: THEME.hairlineStrong,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 34,
    gap: 12,
  },
  handle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.18)",
    marginBottom: 4,
  },
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  title: {
    color: THEME.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  sub: {
    color: THEME.textSecondary,
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  recBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: THEME.sageDeep,
    borderRadius: THEME.radiusPill,
    height: 50,
    marginTop: 4,
  },
  recBtnText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
  sampleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: THEME.surfaceGlass,
    borderRadius: THEME.radiusPill,
    borderWidth: 1,
    borderColor: THEME.hairline,
    paddingVertical: 10,
  },
  sampleText: {
    color: THEME.textSecondary,
    fontSize: 12,
    fontWeight: "500",
  },
  busyBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: THEME.claySoft,
    borderRadius: THEME.radiusPill,
    paddingVertical: 11,
  },
  busyText: {
    color: "#EBC9A0",
    fontSize: 12.5,
  },
  errorText: {
    color: "#EBA3A3",
    fontSize: 12,
    backgroundColor: THEME.roseSoft,
    borderRadius: THEME.radiusMd,
    padding: 12,
  },
  listHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
  },
  listTitle: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  vaultTag: {
    color: THEME.accent,
    fontSize: 11,
    fontWeight: "600",
  },
  list: {
    maxHeight: 280,
  },
  emptyText: {
    color: THEME.textMuted,
    fontSize: 12.5,
    textAlign: "center",
    padding: 20,
    backgroundColor: THEME.surfaceGlass,
    borderRadius: THEME.radiusLg,
    lineHeight: 18,
  },
  reportCard: {
    backgroundColor: THEME.surfaceGlass,
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.hairline,
    padding: 15,
    marginBottom: 10,
    gap: 9,
  },
  reportHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sevBadge: {
    fontSize: 10,
    fontWeight: "700",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: THEME.radiusPill,
    overflow: "hidden",
  },
  sevHigh: {
    backgroundColor: THEME.roseSoft,
    color: "#EBA3A3",
  },
  sevMed: {
    backgroundColor: THEME.claySoft,
    color: "#E9A23B",
  },
  sevLow: {
    backgroundColor: THEME.accentSoft,
    color: THEME.accent,
  },
  timeTag: {
    color: THEME.textMuted,
    fontSize: 10.5,
    fontFamily: "Courier",
  },
  summaryText: {
    color: THEME.textPrimary,
    fontSize: 13,
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: "row",
    gap: 8,
  },
  metaBox: {
    flex: 1,
    backgroundColor: THEME.surfaceGlass,
    borderRadius: THEME.radiusSm,
    padding: 9,
  },
  metaLabel: {
    color: THEME.textMuted,
    fontSize: 9.5,
    fontWeight: "700",
  },
  metaVal: {
    color: THEME.textPrimary,
    fontSize: 12,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  shareBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: THEME.accent,
    borderRadius: THEME.radiusPill,
    paddingVertical: 10,
  },
  shareBtnText: {
    color: "#1A1206",
    fontSize: 12.5,
    fontWeight: "700",
  },
  delBtn: {
    width: 40,
    borderRadius: 20,
    backgroundColor: THEME.surfaceGlass,
    borderWidth: 1,
    borderColor: THEME.hairline,
    justifyContent: "center",
    alignItems: "center",
  },
});
