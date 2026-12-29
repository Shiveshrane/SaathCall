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
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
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
  icon: React.ComponentProps<typeof Ionicons>["name"];
  iconBg: string;
  iconColor: string;
  subtitle: string;
}[] = [
  {
    id: "Calculator",
    icon: "calculator",
    iconBg: "#FF9F0A",
    iconColor: "#FFFFFF",
    subtitle: "Calculator icon",
  },
  {
    id: "Journal",
    icon: "book",
    iconBg: "#5E5CE6",
    iconColor: "#FFFFFF",
    subtitle: "Book icon",
  },
  {
    id: "Notes",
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
  const triggerUrl = `saathcall://decoy?app=${selected}`;
  const isAndroid = Platform.OS === "android";

  const handleOpenAppleShortcuts = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
                  Opens 100% natively inside the phone — never opens any
                  website. Tapping{" "}
                  <Text style={{ color: THEME.textPrimary, fontWeight: "600" }}>
                    Send Diagnostic
                  </Text>{" "}
                  closes quietly and rings you from one of your {personaCount}{" "}
                  Safety callers after a random 3–10s delay.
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

            {/* Native Deep-Link Trigger Box (100% In-App, Never Opens Browser) */}
            <View style={styles.urlBox}>
              <Text style={styles.urlLabel}>NATIVE IN-PHONE TRIGGER LINK</Text>
              <View style={styles.urlRow}>
                <TextInput
                  style={styles.urlInput}
                  value={triggerUrl}
                  editable={false}
                  selectTextOnFocus
                />
                <TouchableOpacity
                  style={styles.copyBtn}
                  onPress={() => void handleShareTriggerUrl()}
                >
                  <Ionicons name="copy-outline" size={14} color={THEME.accent} />
                  <Text style={styles.copyText}>Copy</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Platform-Specific Native Instructions */}
            <View style={styles.stepsCard}>
              <Text style={styles.stepsTitle}>
                {isAndroid
                  ? `Add Native "${selected}" Icon on Android`
                  : `Add Native "${selected}" Icon on iPhone (Zero Browser)`}
              </Text>
              {isAndroid ? (
                <>
                  <Text style={styles.step}>
                    1. Copy the native link above (
                    <Text style={styles.stepCode}>{triggerUrl}</Text>).
                  </Text>
                  <Text style={styles.step}>
                    2. Use any Android shortcut widget (e.g.{" "}
                    <Text style={styles.stepBold}>Shortcut Maker</Text> →{" "}
                    <Text style={styles.stepBold}>Website / URI</Text>) with a{" "}
                    {selected.toLowerCase()} icon — it launches straight inside
                    SaathCall without opening Chrome.
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.step}>
                    1. Tap{" "}
                    <Text style={styles.stepBold}>Open Apple Shortcuts</Text>{" "}
                    below → add action{" "}
                    <Text style={styles.stepBold}>Open URLs</Text>.
                  </Text>
                  <Text style={styles.step}>
                    2. Paste <Text style={styles.stepCode}>{triggerUrl}</Text>.
                  </Text>
                  <Text style={styles.step}>
                    3. Tap{" "}
                    <Text style={styles.stepBold}>
                      Share → Add to Home Screen
                    </Text>{" "}
                    → name it <Text style={styles.stepBold}>{selected}</Text>{" "}
                    with an orange {selected.toLowerCase()} icon. Never opens
                    Safari!
                  </Text>
                </>
              )}
            </View>

            {/* Primary Action */}
            {!isAndroid ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => void handleOpenAppleShortcuts()}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="layers-outline"
                  size={18}
                  color={THEME.accentInk}
                />
                <Text style={styles.primaryBtnText}>Open Apple Shortcuts</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => void handleShareTriggerUrl()}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="copy-outline"
                  size={18}
                  color={THEME.accentInk}
                />
                <Text style={styles.primaryBtnText}>
                  Copy Native Trigger Link
                </Text>
              </TouchableOpacity>
            )}

            {/* Instant Native In-App Preview */}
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
  urlBox: {
    backgroundColor: THEME.surfaceGlass,
    borderRadius: THEME.radiusMd,
    borderWidth: 1,
    borderColor: THEME.hairline,
    padding: 12,
    gap: 6,
  },
  urlLabel: {
    color: THEME.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  urlRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  urlInput: {
    flex: 1,
    color: THEME.textPrimary,
    fontFamily: "Courier",
    fontSize: 12,
    paddingVertical: 2,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: THEME.accentSoft,
    borderRadius: THEME.radiusPill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  copyText: {
    color: THEME.accent,
    fontSize: 11.5,
    fontWeight: "600",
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
});
