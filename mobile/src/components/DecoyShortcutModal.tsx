import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  Linking,
  Modal,
  Platform,
  Pressable,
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
}[] = [
  { id: "Calculator", icon: "calculator-outline" },
  { id: "Journal", icon: "book-outline" },
  { id: "Notes", icon: "document-text-outline" },
];

export default function DecoyShortcutModal({
  visible,
  personaCount,
  onPreviewDecoy,
  onClose,
}: DecoyShortcutModalProps) {
  const [selected, setSelected] = useState<DecoyAppPreset>("Calculator");
  const triggerUrl = `saathcall://decoy?app=${selected}`;

  const handleOpenShortcuts = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const canOpen = await Linking.canOpenURL("shortcuts://create-shortcut");
      if (canOpen) {
        await Linking.openURL("shortcuts://create-shortcut");
        return;
      }
      await Linking.openURL("shortcuts://");
    } catch {
      // Fallback: share URL so user can copy easily
      await Share.share({ message: triggerUrl });
    }
  };

  const handleShareUrl = async () => {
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

          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Decoy Home Screen Icon</Text>
              <Text style={styles.sub}>
                SaathCall opens normally. A separate {selected} icon on your
                phone opens a fake crash screen — tap{" "}
                <Text style={{ color: THEME.textPrimary, fontWeight: "600" }}>
                  Send Diagnostic
                </Text>{" "}
                and one of your {personaCount} callers rings you at random.
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={THEME.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Disguise Icon Choice */}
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
                  style={[styles.presetBtn, active && styles.presetBtnActive]}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={p.icon}
                    size={17}
                    color={active ? THEME.accent : THEME.textSecondary}
                  />
                  <Text
                    style={[
                      styles.presetText,
                      active && { color: THEME.textPrimary, fontWeight: "600" },
                    ]}
                  >
                    {p.id}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Deep-Link URL Box */}
          <View style={styles.urlBox}>
            <Text style={styles.urlLabel}>SHORTCUT TRIGGER URL</Text>
            <View style={styles.urlRow}>
              <TextInput
                style={styles.urlInput}
                value={triggerUrl}
                editable={false}
                selectTextOnFocus
              />
              <TouchableOpacity
                style={styles.copyBtn}
                onPress={() => void handleShareUrl()}
              >
                <Ionicons name="copy-outline" size={15} color={THEME.accent} />
                <Text style={styles.copyText}>Copy / Share</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Setup Steps */}
          <View style={styles.stepsCard}>
            <Text style={styles.stepsTitle}>
              {Platform.OS === "ios"
                ? "Add to iPhone Home Screen (15 sec)"
                : "Add to Android Home Screen"}
            </Text>
            <Text style={styles.step}>
              1. Open Apple <Text style={styles.stepBold}>Shortcuts</Text> → tap{" "}
              <Text style={styles.stepBold}>+</Text> → add{" "}
              <Text style={styles.stepBold}>Open URLs</Text>
            </Text>
            <Text style={styles.step}>
              2. Paste <Text style={styles.stepCode}>{triggerUrl}</Text>
            </Text>
            <Text style={styles.step}>
              3. Tap <Text style={styles.stepBold}>Share → Add to Home Screen</Text>,
              name it <Text style={styles.stepBold}>{selected}</Text> with a{" "}
              {selected.toLowerCase()} icon.
            </Text>
          </View>

          {/* Actions */}
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => {
              onClose();
              onPreviewDecoy(selected);
            }}
            activeOpacity={0.85}
          >
            <Ionicons name="play" size={16} color={THEME.accentInk} />
            <Text style={styles.primaryBtnText}>
              Preview &ldquo;{selected}&rdquo; Decoy Now
            </Text>
          </TouchableOpacity>

          {Platform.OS === "ios" && (
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => void handleOpenShortcuts()}
              activeOpacity={0.8}
            >
              <Ionicons
                name="layers-outline"
                size={16}
                color={THEME.textPrimary}
              />
              <Text style={styles.secondaryBtnText}>Open Apple Shortcuts</Text>
            </TouchableOpacity>
          )}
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
    backgroundColor: THEME.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: THEME.hairlineStrong,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 34,
    gap: 14,
  },
  handle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(244,238,227,0.18)",
    marginBottom: 4,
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
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.surfaceGlass,
    borderWidth: 1,
    borderColor: THEME.hairline,
  },
  presetBtnActive: {
    backgroundColor: THEME.accentSoft,
    borderColor: THEME.accentBorder,
  },
  presetText: {
    color: THEME.textSecondary,
    fontSize: 13,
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
    paddingHorizontal: 10,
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
    lineHeight: 17,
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
