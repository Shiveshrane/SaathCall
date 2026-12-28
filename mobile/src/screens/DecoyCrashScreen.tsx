import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { DecoyAppPreset } from "../types";

interface DecoyCrashScreenProps {
  appName: DecoyAppPreset;
  onSendDiagnostic: () => void;
  onDismiss: () => void;
}

const APP_META: Record<
  DecoyAppPreset,
  {
    icon: React.ComponentProps<typeof Ionicons>["name"];
    iconBg: string;
    errorCode: string;
  }
> = {
  Calculator: {
    icon: "calculator",
    iconBg: "#FF9F0A",
    errorCode: "ERR_CALC_INIT_5041",
  },
  Journal: {
    icon: "book",
    iconBg: "#5E5CE6",
    errorCode: "ERR_JRNL_STORE_4018",
  },
  Notes: {
    icon: "document-text",
    iconBg: "#FFD60A",
    errorCode: "ERR_NOTE_SYNC_3092",
  },
};

/**
 * Decoy crash dialog launched from a Home Screen / App Drawer shortcut
 * (e.g. `saathcall://decoy?app=Calculator`).
 * Looks 100% like an ordinary OS startup failure. Tapping "Send Diagnostic"
 * silently picks a random created persona and triggers an incoming safety call.
 */
export default function DecoyCrashScreen({
  appName,
  onSendDiagnostic,
  onDismiss,
}: DecoyCrashScreenProps) {
  const [sending, setSending] = useState(false);
  const meta = APP_META[appName] ?? APP_META.Calculator;

  const handleDiagnostic = () => {
    if (sending) return;
    setSending(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTimeout(() => {
      setSending(false);
      onSendDiagnostic();
    }, 650);
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <View style={[styles.appBadge, { backgroundColor: meta.iconBg }]}>
            <Ionicons
              name={meta.icon}
              size={28}
              color={appName === "Notes" ? "#1c1c1e" : "#ffffff"}
            />
          </View>

          <Text style={styles.title}>
            &ldquo;{appName}&rdquo; Cannot Be Opened
          </Text>

          <Text style={styles.body}>
            {appName} quit unexpectedly while initializing local components. You
            can send a diagnostic report to help resolve this issue.
          </Text>

          <Text style={styles.code}>{meta.errorCode}</Text>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.primaryAction}
            onPress={handleDiagnostic}
            activeOpacity={0.7}
            disabled={sending}
          >
            {sending ? (
              <View style={styles.sendingRow}>
                <ActivityIndicator size="small" color="#0A84FF" />
                <Text style={styles.primaryActionText}>
                  Sending Diagnostic...
                </Text>
              </View>
            ) : (
              <Text style={styles.primaryActionText}>Send Diagnostic</Text>
            )}
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.secondaryAction}
            onPress={onDismiss}
            activeOpacity={0.7}
            disabled={sending}
          >
            <Text style={styles.secondaryActionText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000000",
  },
  backdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 34,
  },
  dialog: {
    width: "100%",
    maxWidth: 300,
    backgroundColor: "#1C1C1E",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.12)",
    paddingTop: 22,
    alignItems: "center",
    overflow: "hidden",
  },
  appBadge: {
    width: 52,
    height: 52,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: 18,
  },
  body: {
    color: "#EBEBF599",
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 7,
    paddingHorizontal: 20,
  },
  code: {
    color: "#636366",
    fontSize: 10.5,
    fontFamily: "Courier",
    marginTop: 10,
    marginBottom: 18,
  },
  divider: {
    width: "100%",
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  primaryAction: {
    width: "100%",
    height: 46,
    justifyContent: "center",
    alignItems: "center",
  },
  sendingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  primaryActionText: {
    color: "#0A84FF",
    fontSize: 16.5,
    fontWeight: "600",
  },
  secondaryAction: {
    width: "100%",
    height: 46,
    justifyContent: "center",
    alignItems: "center",
  },
  secondaryActionText: {
    color: "#8E8E93",
    fontSize: 16,
    fontWeight: "400",
  },
});
