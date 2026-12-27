import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { HybridVoiceSession } from "../services/voiceEngine";
import type {
  CallSafetyMode,
  PersonaConfig,
  SupportedLanguage,
  TurnAnalysisPayload,
} from "../types";

interface ActiveCallScreenProps {
  riderName: string;
  persona: PersonaConfig;
  catchphrases: string[];
  language: SupportedLanguage;
  mockMode: boolean;
  callMode: CallSafetyMode;
  isCovertSosLive: boolean;
  isPrismEscalated: boolean;
  safeEndPin: string;
  onPinSafeEnd: () => void;
  onVoiceTurnAnalyzed: (payload: TurnAnalysisPayload) => void;
  onEndCall: () => void;
}

const DIALPAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function ActiveCallScreen({
  riderName,
  persona,
  catchphrases,
  language,
  mockMode,
  callMode,
  isCovertSosLive,
  isPrismEscalated,
  safeEndPin,
  onPinSafeEnd,
  onVoiceTurnAnalyzed,
  onEndCall,
}: ActiveCallScreenProps) {
  const [elapsed, setElapsed] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(false);
  const [isHeld, setIsHeld] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [showKeypad, setShowKeypad] = useState(false);
  const [digits, setDigits] = useState("");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceDiag, setVoiceDiag] = useState("initializing...");

  const sessionRef = useRef<HybridVoiceSession | null>(null);
  const cbRef = useRef({ onVoiceTurnAnalyzed });
  cbRef.current = { onVoiceTurnAnalyzed };

  useEffect(() => {
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    const session = new HybridVoiceSession({
      riderName,
      persona,
      catchphrases,
      language,
      mockMode,
      callMode,
      onSpeakingChange: setIsSpeaking,
      onStatusChange: setVoiceDiag,
      onTurnAnalyzed: (p) => cbRef.current.onVoiceTurnAnalyzed(p),
    });
    sessionRef.current = session;
    void session.start();

    return () => {
      clearInterval(timer);
      void session.stop();
      sessionRef.current = null;
    };
  }, [riderName, persona, catchphrases, language, mockMode, callMode]);

  useEffect(() => {
    sessionRef.current?.setMute(isMuted);
  }, [isMuted]);

  useEffect(() => {
    sessionRef.current?.setSpeaker(isSpeaker);
  }, [isSpeaker]);

  useEffect(() => {
    sessionRef.current?.setHeld(isHeld);
  }, [isHeld]);

  useEffect(() => {
    sessionRef.current?.setEscalated(isPrismEscalated);
  }, [isPrismEscalated]);

  const handleRecordPress = async () => {
    const session = sessionRef.current;
    if (!session) return;
    const nowRec = await session.toggleRecordOrAdvance();
    setIsRecording(nowRec);
  };

  const handleKeypadPress = (key: string) => {
    const next = (digits + key).slice(-12);
    const cleanPin = (safeEndPin || "").trim();
    if (
      isCovertSosLive &&
      cleanPin.length === 4 &&
      (next.endsWith(cleanPin) || next.endsWith(`${cleanPin}#`))
    ) {
      setDigits("");
      setShowKeypad(false);
      onPinSafeEnd();
      return;
    }
    setDigits(next);
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.topRow}>
        <TouchableOpacity onPress={onEndCall} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={18} color="#a1a1aa" />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
      </View>

      {/* Caller identity — zero SOS/AI labels! Only tiny 6px dim-green dot in Safety mode */}
      <View style={styles.center}>
        <TouchableOpacity
          onPress={() => void handleRecordPress()}
          activeOpacity={0.9}
          style={[
            styles.avatarOuter,
            isSpeaking && styles.avatarSpeakingRing,
          ]}
        >
          <View style={[styles.avatar, { backgroundColor: persona.avatarBg }]}>
            <Ionicons name="person" size={40} color="#f4f4f5" />
          </View>
        </TouchableOpacity>

        <Text style={styles.name}>{persona.displayName}</Text>
        <View style={styles.phoneRow}>
          <Text style={styles.phone}>Mobile • {persona.phoneDisplay}</Text>
          <View style={styles.hdPill}>
            <Text style={styles.hdText}>HD</Text>
          </View>
        </View>

        <View style={styles.timerRow}>
          <Text style={styles.timer}>
            {isHeld ? "On hold" : formatDuration(elapsed)}
          </Text>
          {(isCovertSosLive || isPrismEscalated) && (
            <View style={styles.covertDot} />
          )}
        </View>
      </View>

      {showKeypad ? (
        <View style={styles.keypadWrap}>
          <View style={styles.keypadDisplayRow}>
            <Text style={styles.keypadDigits}>{digits || " "}</Text>
            <TouchableOpacity onPress={() => setShowKeypad(false)}>
              <Ionicons name="close" size={18} color="#a1a1aa" />
            </TouchableOpacity>
          </View>

          <View style={styles.keypadGrid}>
            {DIALPAD_KEYS.map((k) => (
              <TouchableOpacity
                key={k}
                onPress={() => handleKeypadPress(k)}
                style={styles.padKey}
                activeOpacity={0.7}
              >
                <Text style={styles.padKeyText}>{k}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {mockMode ? (
            <TouchableOpacity
              onPress={() => {
                void sessionRef.current?.simulateCatchphraseTurn();
                setShowKeypad(false);
              }}
              style={styles.dtmfBtn}
            >
              <Text style={styles.dtmfText}>dtmf_test: tone_check</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.diagText} numberOfLines={1}>
              {voiceDiag}
            </Text>
          )}
        </View>
      ) : (
        <View style={styles.controlsGrid}>
          <CallButton
            icon="mic-off-outline"
            label="Mute"
            active={isMuted}
            onPress={() => setIsMuted((v) => !v)}
          />
          <CallButton
            icon="keypad-outline"
            label="Keypad"
            onPress={() => setShowKeypad(true)}
          />
          <CallButton
            icon="volume-high-outline"
            label="Speaker"
            active={isSpeaker}
            onPress={() => setIsSpeaker((v) => !v)}
          />
          <CallButton icon="person-add-outline" label="Add call" disabled />
          <CallButton
            icon="pause-outline"
            label="Hold"
            active={isHeld}
            onPress={() => setIsHeld((v) => !v)}
          />
          <CallButton
            icon="radio-button-on-outline"
            label="Record"
            active={isRecording}
            onPress={() => void handleRecordPress()}
          />
        </View>
      )}

      <View style={styles.endWrap}>
        <TouchableOpacity
          onPress={onEndCall}
          style={styles.endBtn}
          activeOpacity={0.8}
        >
          <Ionicons
            name="call"
            size={28}
            color="#fff"
            style={{ transform: [{ rotate: "135deg" }] }}
          />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function CallButton({
  icon,
  label,
  active = false,
  disabled = false,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  active?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[styles.ctrlItem, disabled && { opacity: 0.42 }]}
      activeOpacity={0.75}
    >
      <View style={[styles.ctrlCircle, active && styles.ctrlCircleActive]}>
        <Ionicons
          name={icon}
          size={22}
          color={active ? "#09090b" : "#f4f4f5"}
        />
      </View>
      <Text style={styles.ctrlLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#07090e",
    justifyContent: "space-between",
    paddingHorizontal: 26,
    paddingBottom: 24,
  },
  topRow: {
    paddingTop: 6,
    alignItems: "flex-start",
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  backText: {
    color: "#a1a1aa",
    fontSize: 12,
  },
  center: {
    alignItems: "center",
  },
  avatarOuter: {
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  avatarSpeakingRing: {
    borderColor: "rgba(255,255,255,0.45)",
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
  },
  name: {
    marginTop: 16,
    color: "#ffffff",
    fontSize: 32,
    fontWeight: "600",
  },
  phoneRow: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  phone: {
    color: "#94a3b8",
    fontSize: 12,
  },
  hdPill: {
    borderWidth: 1,
    borderColor: "#3f3f46",
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  hdText: {
    color: "#a1a1aa",
    fontSize: 9,
    fontWeight: "600",
  },
  timerRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  timer: {
    color: "#d4d4d8",
    fontSize: 17,
    fontFamily: "Courier",
    letterSpacing: 1.4,
  },
  covertDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(16,185,129,0.75)",
  },
  controlsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 22,
    paddingHorizontal: 8,
  },
  ctrlItem: {
    width: "30%",
    alignItems: "center",
    gap: 8,
  },
  ctrlCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "rgba(255,255,255,0.1)",
    justifyContent: "center",
    alignItems: "center",
  },
  ctrlCircleActive: {
    backgroundColor: "#ffffff",
  },
  ctrlLabel: {
    color: "#a1a1aa",
    fontSize: 11,
    fontWeight: "500",
  },
  keypadWrap: {
    gap: 12,
    paddingHorizontal: 10,
  },
  keypadDisplayRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#27272a",
    paddingBottom: 6,
    paddingHorizontal: 8,
  },
  keypadDigits: {
    color: "#e4e4e7",
    fontSize: 18,
    fontFamily: "Courier",
    letterSpacing: 3,
  },
  keypadGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  padKey: {
    width: "30%",
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(24,24,27,0.92)",
    justifyContent: "center",
    alignItems: "center",
  },
  padKeyText: {
    color: "#f4f4f5",
    fontSize: 20,
    fontWeight: "500",
  },
  dtmfBtn: {
    borderWidth: 1,
    borderColor: "#27272a",
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  dtmfText: {
    color: "#71717a",
    fontSize: 10,
    fontFamily: "Courier",
  },
  diagText: {
    color: "#52525b",
    fontSize: 10,
    fontFamily: "Courier",
    textAlign: "center",
  },
  endWrap: {
    alignItems: "center",
    paddingBottom: 12,
  },
  endBtn: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: "#e11d48",
    justifyContent: "center",
    alignItems: "center",
  },
});
