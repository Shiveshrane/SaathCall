import { Ionicons } from "@expo/vector-icons";
import {
  AudioModule,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioRecorder,
} from "expo-audio";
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
import type { SupportedLanguage, VoiceIncidentReport } from "../types";

interface IncidentReportModalProps {
  visible: boolean;
  mockMode: boolean;
  language: SupportedLanguage;
  onClose: () => void;
}

const MAX_RECORD_SEC = 28;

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
      const form = new FormData();
      form.append("languageCode", language);
      form.append("mock", forceMock || mockMode ? "true" : "false");
      if (uri && !forceMock && !mockMode) {
        form.append("file", {
          uri,
          name: "incident.m4a",
          type: "audio/mp4",
        } as unknown as Blob);
      }

      const res = await fetch(`${API_BASE_URL}/api/dictate`, {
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
      if (rec.uri) {
        await submitDictate(rec.uri, false);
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
      const rec = new AudioModule.AudioRecorder(RecordingPresets.HIGH_QUALITY);
      await rec.prepareToRecordAsync();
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
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <View style={styles.titleRow}>
                <Ionicons name="document-text-outline" size={18} color="#fbbf24" />
                <Text style={styles.title}>Voice Incident Log</Text>
              </View>
              <Text style={styles.sub}>
                Powered by Sarvam Dictate — speak in Hinglish/Hindi to save a
                112-ready report strictly on your phone (SQLite).
              </Text>
            </View>
            <TouchableOpacity onPress={handleClose} hitSlop={10}>
              <Ionicons name="close" size={22} color="#a1a1aa" />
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
              <Ionicons name="sparkles" size={13} color="#6ee7b7" />
              <Text style={styles.sampleText}>Try Sample Report (0 Credits)</Text>
            </TouchableOpacity>
          )}

          {busy && (
            <View style={styles.busyBox}>
              <ActivityIndicator size="small" color="#fcd34d" />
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
                      <Ionicons name="share-outline" size={14} color="#fff" />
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
    backgroundColor: "rgba(0,0,0,0.78)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "86%",
    backgroundColor: "#0d1017",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 20,
    paddingBottom: 32,
    gap: 10,
  },
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  title: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  sub: {
    color: "#a1a1aa",
    fontSize: 11,
    marginTop: 4,
    lineHeight: 16,
  },
  recBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#d97706",
    borderRadius: 16,
    paddingVertical: 13,
    marginTop: 4,
  },
  recBtnText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  sampleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#18181b",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#27272a",
    paddingVertical: 9,
  },
  sampleText: {
    color: "#d4d4d8",
    fontSize: 11,
    fontWeight: "500",
  },
  busyBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(245,158,11,0.14)",
    borderRadius: 12,
    paddingVertical: 10,
  },
  busyText: {
    color: "#fde68a",
    fontSize: 12,
  },
  errorText: {
    color: "#fda4af",
    fontSize: 12,
    backgroundColor: "rgba(225,29,72,0.14)",
    borderRadius: 12,
    padding: 10,
  },
  listHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
  },
  listTitle: {
    color: "#71717a",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  vaultTag: {
    color: "#34d399",
    fontSize: 10,
    fontWeight: "600",
  },
  list: {
    maxHeight: 280,
  },
  emptyText: {
    color: "#71717a",
    fontSize: 12,
    textAlign: "center",
    padding: 18,
    backgroundColor: "#12151f",
    borderRadius: 14,
  },
  reportCard: {
    backgroundColor: "#12151f",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 13,
    marginBottom: 10,
    gap: 8,
  },
  reportHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sevBadge: {
    fontSize: 10,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: "hidden",
  },
  sevHigh: {
    backgroundColor: "rgba(225,29,72,0.2)",
    color: "#fda4af",
  },
  sevMed: {
    backgroundColor: "rgba(245,158,11,0.2)",
    color: "#fcd34d",
  },
  sevLow: {
    backgroundColor: "rgba(16,185,129,0.2)",
    color: "#6ee7b7",
  },
  timeTag: {
    color: "#71717a",
    fontSize: 10,
    fontFamily: "Courier",
  },
  summaryText: {
    color: "#e4e4e7",
    fontSize: 12,
    lineHeight: 17,
  },
  metaRow: {
    flexDirection: "row",
    gap: 8,
  },
  metaBox: {
    flex: 1,
    backgroundColor: "#18181b",
    borderRadius: 10,
    padding: 8,
  },
  metaLabel: {
    color: "#71717a",
    fontSize: 9,
    fontWeight: "700",
  },
  metaVal: {
    color: "#f4f4f5",
    fontSize: 11,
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
    backgroundColor: "#059669",
    borderRadius: 11,
    paddingVertical: 9,
  },
  shareBtnText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
  },
  delBtn: {
    width: 38,
    borderRadius: 11,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
    justifyContent: "center",
    alignItems: "center",
  },
});
