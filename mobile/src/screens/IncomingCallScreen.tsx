import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  startIncomingRingtone,
  type ActiveRingtoneHandle,
} from "../services/ringtone";
import type { PersonaConfig } from "../types";

interface IncomingCallScreenProps {
  persona: PersonaConfig;
  onAccept: () => void;
  onDecline: () => void;
}

export default function IncomingCallScreen({
  persona,
  onAccept,
  onDecline,
}: IncomingCallScreenProps) {
  const pulse = useRef(new Animated.Value(1)).current;
  const ringHandleRef = useRef<ActiveRingtoneHandle | null>(null);

  const stopRingNow = () => {
    ringHandleRef.current?.stop();
    ringHandleRef.current = null;
    try {
      Vibration.cancel();
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    let active = true;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.24,
          duration: 900,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();

    // Play realistic looping phone ringtone out loud
    void startIncomingRingtone().then((handle) => {
      if (!active) {
        handle.stop();
        return;
      }
      ringHandleRef.current = handle;
    });

    // Rhythmic phone-style vibration pattern
    let vibTimer: ReturnType<typeof setInterval> | null = null;
    if (Platform.OS === "android") {
      try {
        Vibration.vibrate([0, 450, 220, 450, 1480], true);
      } catch {
        // ignore
      }
    } else {
      const buzz = () => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setTimeout(() => {
          if (active) {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          }
        }, 320);
      };
      buzz();
      vibTimer = setInterval(buzz, 2600);
    }

    return () => {
      active = false;
      loop.stop();
      if (vibTimer) clearInterval(vibTimer);
      stopRingNow();
    };
  }, [pulse]);

  const handleAccept = () => {
    stopRingNow();
    onAccept();
  };

  const handleDecline = () => {
    stopRingNow();
    onDecline();
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.topRow}>
        <TouchableOpacity onPress={handleDecline} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={18} color="#a1a1aa" />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.center}>
        <Text style={styles.label}>INCOMING VOICE CALL</Text>

        <View style={styles.avatarWrap}>
          <Animated.View
            style={[
              styles.pulseRing,
              {
                transform: [{ scale: pulse }],
                opacity: pulse.interpolate({
                  inputRange: [1, 1.24],
                  outputRange: [0.55, 0.08],
                }),
              },
            ]}
          />
          <View style={[styles.avatar, { backgroundColor: persona.avatarBg }]}>
            <Ionicons name="person" size={44} color="#f4f4f5" />
          </View>
        </View>

        <Text style={styles.name}>{persona.displayName}</Text>
        <Text style={styles.phone}>Mobile • {persona.phoneDisplay}</Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          onPress={handleDecline}
          style={styles.actionItem}
          activeOpacity={0.8}
        >
          <View style={[styles.circleBtn, { backgroundColor: "#e11d48" }]}>
            <Ionicons
              name="call"
              size={28}
              color="#fff"
              style={{ transform: [{ rotate: "135deg" }] }}
            />
          </View>
          <Text style={styles.actionLabel}>Decline</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleAccept}
          style={styles.actionItem}
          activeOpacity={0.8}
        >
          <View style={[styles.circleBtn, { backgroundColor: "#10b981" }]}>
            <Ionicons name="call" size={28} color="#fff" />
          </View>
          <Text style={styles.actionLabel}>Accept</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#090d14",
    justifyContent: "space-between",
    paddingHorizontal: 28,
    paddingBottom: 30,
  },
  topRow: {
    paddingTop: 8,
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
  label: {
    color: "#94a3b8",
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 2.2,
  },
  avatarWrap: {
    width: 124,
    height: 124,
    marginTop: 32,
    justifyContent: "center",
    alignItems: "center",
  },
  pulseRing: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1.5,
    borderColor: "rgba(52,211,153,0.65)",
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
  },
  name: {
    marginTop: 28,
    color: "#ffffff",
    fontSize: 36,
    fontWeight: "600",
  },
  phone: {
    marginTop: 8,
    color: "#94a3b8",
    fontSize: 14,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  actionItem: {
    alignItems: "center",
    gap: 10,
  },
  circleBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: "center",
    alignItems: "center",
  },
  actionLabel: {
    color: "#d4d4d8",
    fontSize: 13,
    fontWeight: "500",
  },
});
