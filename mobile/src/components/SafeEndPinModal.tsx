import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { THEME } from "../theme";

interface SafeEndPinModalProps {
  visible: boolean;
  expectedPin: string;
  onConfirmSafe: () => void;
  onClose: () => void;
}

const PAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export default function SafeEndPinModal({
  visible,
  expectedPin,
  onConfirmSafe,
  onClose,
}: SafeEndPinModalProps) {
  const [entered, setEntered] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleDigit = (digit: string) => {
    setError(null);
    if (entered.length >= 4) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = entered + digit;
    setEntered(next);

    if (next.length === 4) {
      const target = (expectedPin || "2580").trim();
      if (next === target) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        // Stop GPS synchronously and close modal immediately
        setEntered("");
        setError(null);
        onClose();
        onConfirmSafe();
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setError("Incorrect 4-digit PIN. Tracking remains active.");
        setTimeout(() => setEntered(""), 320);
      }
    }
  };

  const handleDelete = () => {
    setError(null);
    setEntered((prev) => prev.slice(0, -1));
  };

  const handleClose = () => {
    setEntered("");
    setError(null);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <Pressable style={styles.backdrop} onPress={handleClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="shield-checkmark" size={16} color="#34d399" />
              <Text style={styles.title}>Enter Safe-End PIN</Text>
            </View>
            <TouchableOpacity onPress={handleClose} hitSlop={10}>
              <Ionicons name="close" size={20} color="#a1a1aa" />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>
            Live GPS tracking stays active until you enter your 4-digit Safe-End PIN.
          </Text>

          <View style={styles.dotsRow}>
            {[0, 1, 2, 3].map((idx) => (
              <View
                key={idx}
                style={[styles.dot, idx < entered.length && styles.dotFilled]}
              />
            ))}
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <View style={styles.grid}>
            {PAD_KEYS.map((key, idx) => {
              if (key === "") {
                return <View key={`empty-${idx}`} style={styles.keyEmpty} />;
              }
              if (key === "del") {
                return (
                  <TouchableOpacity
                    key="del"
                    style={styles.keyBtn}
                    onPress={handleDelete}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="backspace-outline" size={22} color="#e4e4e7" />
                  </TouchableOpacity>
                );
              }
              return (
                <TouchableOpacity
                  key={key}
                  style={styles.keyBtn}
                  onPress={() => handleDigit(key)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.keyText}>{key}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(3,4,7,0.86)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: THEME.surface,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: THEME.hairlineStrong,
    padding: 22,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    color: THEME.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  subtitle: {
    color: THEME.textSecondary,
    fontSize: 12.5,
    marginTop: 8,
    lineHeight: 18,
  },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 18,
    marginVertical: 24,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: THEME.textMuted,
  },
  dotFilled: {
    backgroundColor: THEME.emeraldBright,
    borderColor: THEME.emeraldBright,
  },
  errorText: {
    color: "#fde68a",
    fontSize: 11.5,
    textAlign: "center",
    backgroundColor: THEME.amberSoft,
    borderColor: THEME.amberBorder,
    borderWidth: 1,
    borderRadius: THEME.radiusPill,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-around",
    rowGap: 12,
    columnGap: 14,
  },
  keyEmpty: {
    width: 68,
    height: 68,
  },
  keyBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: THEME.surfaceGlassStrong,
    borderWidth: 1,
    borderColor: THEME.hairline,
    justifyContent: "center",
    alignItems: "center",
  },
  keyText: {
    color: THEME.textPrimary,
    fontSize: 24,
    fontWeight: "500",
  },
});
