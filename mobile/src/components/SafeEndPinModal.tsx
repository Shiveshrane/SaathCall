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
    backgroundColor: "rgba(0,0,0,0.82)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: "#11131a",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 20,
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
    color: "#f4f4f5",
    fontSize: 15,
    fontWeight: "600",
  },
  subtitle: {
    color: "#a1a1aa",
    fontSize: 12,
    marginTop: 8,
    lineHeight: 17,
  },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    marginVertical: 22,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: "#52525b",
  },
  dotFilled: {
    backgroundColor: "#34d399",
    borderColor: "#34d399",
  },
  errorText: {
    color: "#fcd34d",
    fontSize: 11,
    textAlign: "center",
    backgroundColor: "rgba(245,158,11,0.12)",
    borderColor: "rgba(245,158,11,0.3)",
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 12,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
  },
  keyEmpty: {
    width: "30%",
    height: 52,
  },
  keyBtn: {
    width: "30%",
    height: 52,
    borderRadius: 16,
    backgroundColor: "#18181b",
    justifyContent: "center",
    alignItems: "center",
  },
  keyText: {
    color: "#f4f4f5",
    fontSize: 20,
    fontWeight: "600",
  },
});
