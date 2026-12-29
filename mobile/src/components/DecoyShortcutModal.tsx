import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { API_BASE_URL } from "../constants/defaults";
import { FONTS, THEME } from "../theme";
import type { DecoyAppPreset } from "../types";

interface DecoyShortcutModalProps {
  visible: boolean;
  personaCount: number;
  onPreviewDecoy: (appName: DecoyAppPreset) => void;
  onClose: () => void;
}

const PRESETS: {
  id: DecoyAppPreset;
  slug: "calculator" | "journal" | "notes";
  icon: React.ComponentProps<typeof Ionicons>["name"];
  iconBg: string;
  iconColor: string;
  subtitle: string;
}[] = [
  {
    id: "Calculator",
    slug: "calculator",
    icon: "calculator",
    iconBg: "#FF9F0A",
    iconColor: "#FFFFFF",
    subtitle: "Calculator icon",
  },
  {
    id: "Journal",
    slug: "journal",
    icon: "book",
    iconBg: "#5E5CE6",
    iconColor: "#FFFFFF",
    subtitle: "Book icon",
  },
  {
    id: "Notes",
    slug: "notes",
    icon: "document-text",
    iconBg: "#FFD60A",
    iconColor: "#1C1C1E",
    subtitle: "Notepad icon",
  },
];

export default function DecoyShortcutModal({
  visible,
  personaCount,
  onPreviewDecoy,
  onClose,
}: DecoyShortcutModalProps) {
  const [selected, setSelected] = useState<DecoyAppPreset>("Calculator");
  const activePreset = PRESETS.find((p) => p.id === selected) ?? PRESETS[0];
  const triggerUrl = `saathcall://decoy?app=${selected}`;
  const isAndroid = Platform.OS === "android";
  const installUrl = isAndroid
    ? `${API_BASE_URL}/disguise/${activePreset.slug}?fromApp=1`
    : `${API_BASE_URL}/api/ios-decoy-profile?app=${activePreset.slug}`;

  const handleInstallDecoyIcon = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await Linking.openURL(installUrl);
    } catch {
      await Share.share({ message: installUrl });
    }
  };

  const handleOpenAppleShortcuts = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const canOpen = await Linking.canOpenURL("shortcuts://create-shortcut");
      if (canOpen) {
        await Linking.openURL("shortcuts://create-shortcut");
        return;
      }
      await Linking.openURL("shortcuts://");
    } catch {
      await Share.share({ message: triggerUrl });
    }
  };

  const handleShareTriggerUrl = async () => {
    void Haptics.selectionAsync();
    try {
      await Share.share({ message: triggerUrl });
    } catch {
      // cancelled
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            <View style={styles.head}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Decoy Home Screen Icon</Text>
                <Text style={styles.sub}>
                  SaathCall opens normally. A separate{" "}
                  <Text style={{ color: THEME.textPrimary, fontWeight: "600" }}>
                    {selected}
                  </Text>{" "}
                  icon on your phone opens a fake crash screen — tap{" "}
                  <Text style={{ color: THEME.textPrimary, fontWeight: "600" }}>
                    Send Diagnostic
                  </Text>{" "}
                  and one of your {personaCount} callers rings you after a
                  random delay.
                </Text>
              </View>
              <TouchableOpacity onPress={onClose} hitSlop={10}>
                <Ionicons name="close" size={22} color={THEME.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Realistic App Icon Picker */}
            <View style={styles.presetRow}>
              {PRESETS.map((p) => {
                const active = selected === p.id;
                return (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setSelected(p.id);
                    }}
                    style={[
                      styles.presetCard,
                      active && styles.presetCardActive,
                    ]}
                    activeOpacity={0.8}
                  >
                    <View
                      style={[
                        styles.appIconBox,
                        { backgroundColor: p.iconBg },
                      ]}
                    >
                      <Ionicons name={p.icon} size={24} color={p.iconColor} />
                    </View>
                    <Text
                      style={[
                        styles.presetTitle,
                        active && { color: THEME.textPrimary },
                      ]}
                    >
                      {p.id}
                    </Text>
                    <Text style={styles.presetSub}>{p.subtitle}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Platform-Specific Setup Instructions */}
            <View style={styles.stepsCard}>
              <Text style={styles.stepsTitle}>
                {isAndroid
                  ? `Add "${selected}" Icon to Android (2 taps)`
                  : `Add "${selected}" Icon to iPhone`}
              </Text>
              {isAndroid ? (
                <>
                  <Text style={styles.step}>
                    1. Tap{" "}
                    <Text style={styles.stepBold}>
                      Add &ldquo;{selected}&rdquo; to Home Screen
                    </Text>{" "}
                    below — Chrome opens with the real {selected.toLowerCase()}{" "}
                    icon.
                  </Text>
                  <Text style={styles.step}>
                    2. Tap <Text style={styles.stepBold}>Install</Text> (or
                    Chrome menu <Text style={styles.stepBold}>⋮ → Add to Home screen</Text>
                    ). Tapping that icon launches the fake crash &amp; rings you
                    straight in SaathCall.
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.step}>
                    1. Tap{" "}
                    <Text style={styles.stepBold}>
                      Install &ldquo;{selected}&rdquo; Icon Automatically
                    </Text>{" "}
                    below → tap <Text style={styles.stepBold}>Allow</Text> in
                    Safari.
                  </Text>
                  <Text style={styles.step}>
                    2. Open iPhone{" "}
                    <Text style={styles.stepBold}>
                      Settings → Profile Downloaded → Install
                    </Text>
                    . A real {selected.toLowerCase()} icon drops straight onto
                    your Home Screen — zero Shortcuts typing!
                  </Text>
                </>
              )}
            </View>

            {/* Primary 1-Tap Install Button */}
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => void handleInstallDecoyIcon()}
              activeOpacity={0.85}
            >
              <Ionicons
                name="download-outline"
                size={18}
                color={THEME.accentInk}
              />
              <Text style={styles.primaryBtnText}>
                {isAndroid
                  ? `Add "${selected}" to Home Screen`
                  : `Install "${selected}" Icon Automatically`}
              </Text>
            </TouchableOpacity>

            {/* Instant In-App Preview */}
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => {
                onClose();
                onPreviewDecoy(selected);
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name="play-outline"
                size={16}
                color={THEME.textPrimary}
              />
              <Text style={styles.secondaryBtnText}>
                Preview &ldquo;{selected}&rdquo; Crash Now
              </Text>
            </TouchableOpacity>

            {/* iOS Optional Shortcuts Helper */}
            {!isAndroid && (
              <View style={styles.iosRow}>
                <TouchableOpacity
                  style={styles.linkBtn}
                  onPress={() => void handleOpenAppleShortcuts()}
                >
                  <Ionicons
                    name="layers-outline"
                    size={14}
                    color={THEME.accent}
                  />
                  <Text style={styles.linkBtnText}>Open Apple Shortcuts</Text>
                </TouchableOpacity>
                <Text style={{ color: THEME.textMuted }}>·</Text>
                <TouchableOpacity
                  style={styles.linkBtn}
                  onPress={() => void handleShareTriggerUrl()}
                >
                  <Ionicons
                    name="copy-outline"
                    size={14}
                    color={THEME.textSecondary}
                  />
                  <Text style={styles.linkBtnMuted}>Copy trigger URL</Text>
                </TouchableOpacity>
              </View>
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
    maxHeight: "88%",
    backgroundColor: THEME.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: THEME.hairlineStrong,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 30,
  },
  handle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(244,238,227,0.18)",
    marginBottom: 12,
  },
  scrollBody: {
    gap: 14,
    paddingBottom: 8,
  },
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  title: {
    color: THEME.textPrimary,
    fontFamily: FONTS.display,
    fontSize: 22,
  },
  sub: {
    color: THEME.textSecondary,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 5,
  },
  presetRow: {
    flexDirection: "row",
    gap: 10,
  },
  presetCard: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: THEME.radiusLg,
    backgroundColor: THEME.surfaceGlass,
    borderWidth: 1,
    borderColor: THEME.hairline,
  },
  presetCardActive: {
    backgroundColor: THEME.accentSoft,
    borderColor: THEME.accentBorder,
  },
  appIconBox: {
    width: 48,
    height: 48,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 2,
  },
  presetTitle: {
    color: THEME.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  presetSub: {
    color: THEME.textMuted,
    fontSize: 10.5,
  },
  stepsCard: {
    backgroundColor: THEME.surfaceGlass,
    borderRadius: THEME.radiusMd,
    borderWidth: 1,
    borderColor: THEME.hairline,
    padding: 14,
    gap: 6,
  },
  stepsTitle: {
    color: THEME.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 2,
  },
  step: {
    color: THEME.textSecondary,
    fontSize: 12,
    lineHeight: 17.5,
  },
  stepBold: {
    color: THEME.textPrimary,
    fontWeight: "600",
  },
  stepCode: {
    color: THEME.accent,
    fontFamily: "Courier",
    fontSize: 11,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.accent,
  },
  primaryBtnText: {
    color: THEME.accentInk,
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    height: 46,
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.surfaceGlassStrong,
    borderWidth: 1,
    borderColor: THEME.hairline,
  },
  secondaryBtnText: {
    color: THEME.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  iosRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    paddingTop: 2,
  },
  linkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 4,
  },
  linkBtnText: {
    color: THEME.accent,
    fontSize: 12.5,
    fontWeight: "600",
  },
  linkBtnMuted: {
    color: THEME.textSecondary,
    fontSize: 12.5,
  },
});
