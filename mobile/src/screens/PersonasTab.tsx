import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  AVATAR_COLORS,
  DEFAULT_OPENING_BY_LANG,
  LANGUAGE_OPTIONS,
} from "../constants/defaults";
import { FONTS, THEME } from "../theme";
import type {
  MobileAppConfig,
  PersonaConfig,
  SupportedLanguage,
  VoiceGender,
} from "../types";

interface PersonasTabProps {
  config: MobileAppConfig;
  onSaveConfig: (next: MobileAppConfig) => Promise<void>;
  onTestCall: (persona: PersonaConfig) => void;
}

export default function PersonasTab({
  config,
  onSaveConfig,
  onTestCall,
}: PersonasTabProps) {
  const [draft, setDraft] = useState<PersonaConfig[]>(config.personas);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  const update = (id: string, patch: Partial<PersonaConfig>) => {
    setDraft((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const updateImmediate = (id: string, patch: Partial<PersonaConfig>) => {
    void Haptics.selectionAsync();
    setDraft((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, ...patch } : p));
      void onSaveConfig({ ...config, personas: next });
      return next;
    });
  };

  const updateLanguage = (persona: PersonaConfig, nextLang: SupportedLanguage) => {
    const knownDefaults = new Set([
      "",
      "Hello beta?",
      "Hey, hello?",
      "Hello? Kahan tak pahunche?",
      "Hey! Hello, sun raha hai?",
      ...Object.values(DEFAULT_OPENING_BY_LANG),
    ]);
    const shouldReplaceOpening = knownDefaults.has(persona.openingLine.trim());
    updateImmediate(persona.id, {
      language: nextLang,
      ...(shouldReplaceOpening
        ? { openingLine: DEFAULT_OPENING_BY_LANG[nextLang] }
        : {}),
    });
  };

  const addPersona = () => {
    void Haptics.selectionAsync();
    const newId = `persona-${Date.now()}`;
    const item: PersonaConfig = {
      id: newId,
      displayName: "Bhaiya",
      relationLabel: "Brother",
      phoneDisplay: "+91 98201 ••512",
      avatarBg: AVATAR_COLORS[4],
      language: config.preferredLanguage,
      voiceGender: "male",
      openingLine:
        DEFAULT_OPENING_BY_LANG[config.preferredLanguage] ||
        "Hello? Kahan tak pahunche?",
      covertReassuranceLine:
        "Haan, koi baat nahi, main bahar gate par hi khada hoon. Line pe reh jab tak tu andar nahi aati.",
      isBailoutPreset: false,
    };
    setDraft((prev) => [...prev, item]);
    setExpandedId(newId);
  };

  const remove = (id: string) => {
    if (draft.length <= 1) return;
    setDraft((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSave = async () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await onSaveConfig({ ...config, personas: draft });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2200);
  };

  const getInitials = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || "")
      .join("") || "?";

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Large iOS Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.pageTitle}>Callers</Text>
          <Text style={styles.pageSub}>
            Tap any caller to customize voice &amp; script
          </Text>
        </View>
        <TouchableOpacity
          style={styles.addPill}
          onPress={addPersona}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={16} color={THEME.accent} />
          <Text style={styles.addPillText}>New</Text>
        </TouchableOpacity>
      </View>

      {savedBanner && (
        <View style={styles.toast}>
          <Ionicons
            name="checkmark-circle"
            size={15}
            color={THEME.accent}
          />
          <Text style={styles.toastText}>Callers saved privately on device.</Text>
        </View>
      )}

      {/* Clean List of Callers */}
      <View style={styles.list}>
        {draft.map((p) => {
          const open = expandedId === p.id;
          return (
            <View key={p.id} style={styles.callerCard}>
              <View style={styles.callerRow}>
                <TouchableOpacity
                  style={styles.callerTap}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setExpandedId(open ? null : p.id);
                  }}
                  activeOpacity={0.75}
                >
                  <View style={[styles.avatar, { backgroundColor: p.avatarBg }]}>
                    <Text style={styles.avatarInitials}>
                      {getInitials(p.displayName)}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text style={styles.callerName}>{p.displayName}</Text>
                      <View
                        style={[
                          styles.tag,
                          p.isBailoutPreset ? styles.tagBailout : styles.tagSafety,
                        ]}
                      >
                        <Text
                          style={[
                            styles.tagText,
                            {
                              color: p.isBailoutPreset
                                ? THEME.mist
                                : THEME.accent,
                            },
                          ]}
                        >
                          {p.isBailoutPreset ? "Bailout" : "Safety"}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.callerMeta}>
                      {p.relationLabel} • {p.voiceGender === "male" ? "Male" : "Female"} •{" "}
                      {p.language.split("-")[0].toUpperCase()}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.callCircle}
                  onPress={() => onTestCall(p)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="call" size={15} color="#1A1206" />
                </TouchableOpacity>
              </View>

              {open && (
                <View style={styles.editor}>
                  <View style={styles.hairlineFull} />
                  <View style={styles.fieldRow}>
                    <Text style={styles.fieldLabel}>Name</Text>
                    <TextInput
                      style={styles.fieldInput}
                      value={p.displayName}
                      onChangeText={(v) => update(p.id, { displayName: v })}
                      placeholder="Papa"
                      placeholderTextColor={THEME.textMuted}
                      textAlign="right"
                    />
                  </View>
                  <View style={styles.hairline} />
                  <View style={styles.fieldRow}>
                    <Text style={styles.fieldLabel}>Relation</Text>
                    <TextInput
                      style={styles.fieldInput}
                      value={p.relationLabel}
                      onChangeText={(v) => update(p.id, { relationLabel: v })}
                      placeholder="Dad"
                      placeholderTextColor={THEME.textMuted}
                      textAlign="right"
                    />
                  </View>
                  <View style={styles.hairline} />
                  <View style={styles.fieldRow}>
                    <Text style={styles.fieldLabel}>Caller ID</Text>
                    <TextInput
                      style={styles.fieldInput}
                      value={p.phoneDisplay}
                      onChangeText={(v) => update(p.id, { phoneDisplay: v })}
                      placeholder="+91 98204 ••118"
                      placeholderTextColor={THEME.textMuted}
                      textAlign="right"
                    />
                  </View>
                  <View style={styles.hairline} />
                  <View style={styles.scriptBox}>
                    <Text style={styles.fieldLabel}>Opening Greeting</Text>
                    <TextInput
                      style={styles.scriptInput}
                      value={p.openingLine}
                      onChangeText={(v) => update(p.id, { openingLine: v })}
                      placeholder="Hello beta? Kahan pahunche?"
                      placeholderTextColor={THEME.textMuted}
                    />
                  </View>

                  <View style={styles.segmentRow}>
                    {(["female", "male"] as VoiceGender[]).map((g) => {
                      const active = p.voiceGender === g;
                      return (
                        <TouchableOpacity
                          key={g}
                          onPress={() =>
                            updateImmediate(p.id, { voiceGender: g })
                          }
                          style={[
                            styles.voiceChip,
                            active && styles.voiceChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.voiceChipText,
                              active && styles.voiceChipTextActive,
                            ]}
                          >
                            {g === "male" ? "Male Voice" : "Female Voice"}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.langRow}
                  >
                    {LANGUAGE_OPTIONS.map((l) => {
                      const active = p.language === l.code;
                      return (
                        <TouchableOpacity
                          key={l.code}
                          onPress={() =>
                            updateLanguage(p, l.code as SupportedLanguage)
                          }
                          style={[
                            styles.langPill,
                            active && styles.voiceChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.voiceChipText,
                              active && styles.voiceChipTextActive,
                            ]}
                          >
                            {l.nativeLabel}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.bailoutRow}>
                    <Text style={styles.fieldLabel}>
                      Social Bailout preset (no GPS)
                    </Text>
                    <Switch
                      value={Boolean(p.isBailoutPreset)}
                      onValueChange={(v) =>
                        update(p.id, { isBailoutPreset: v })
                      }
                      trackColor={{ false: THEME.switchOff, true: THEME.mist }}
                      thumbColor="#fff"
                    />
                  </View>

                  {draft.length > 1 && (
                    <TouchableOpacity
                      style={styles.removeBtn}
                      onPress={() => remove(p.id)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={14}
                        color={THEME.rose}
                      />
                      <Text style={styles.removeText}>Remove Caller</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </View>

      <TouchableOpacity
        style={styles.primarySaveBtn}
        onPress={() => void handleSave()}
        activeOpacity={0.85}
      >
        <Ionicons name="checkmark" size={18} color="#1A1206" />
        <Text style={styles.primarySaveText}>Save Callers On Device</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 112,
    gap: 18,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  pageTitle: {
    color: THEME.textPrimary,
    fontFamily: FONTS.display,
    fontSize: 32,
    letterSpacing: -0.4,
  },
  pageSub: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  addPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: THEME.accentSoft,
    borderWidth: 1,
    borderColor: THEME.accentBorder,
    borderRadius: THEME.radiusPill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  addPillText: {
    color: THEME.accent,
    fontSize: 13,
    fontWeight: "700",
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.accentSoft,
    borderWidth: 1,
    borderColor: THEME.accentBorder,
    borderRadius: THEME.radiusPill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  toastText: {
    color: "#F4EEE3",
    fontSize: 12.5,
    fontWeight: "500",
  },
  list: {
    gap: 12,
  },
  callerCard: {
    backgroundColor: THEME.surface,
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.hairline,
    overflow: "hidden",
  },
  callerRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  callerTap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarInitials: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  callerName: {
    color: THEME.textPrimary,
    fontSize: 15.5,
    fontWeight: "600",
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: THEME.radiusPill,
  },
  tagSafety: {
    backgroundColor: THEME.accentSoft,
  },
  tagBailout: {
    backgroundColor: THEME.mistSoft,
  },
  tagText: {
    fontSize: 10,
    fontWeight: "700",
  },
  callerMeta: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  callCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.accent,
    justifyContent: "center",
    alignItems: "center",
  },
  editor: {
    backgroundColor: "rgba(255,255,255,0.02)",
    paddingBottom: 14,
  },
  hairlineFull: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: THEME.hairline,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: THEME.hairline,
    marginLeft: 16,
  },
  fieldRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  fieldLabel: {
    color: THEME.textSecondary,
    fontSize: 13.5,
    fontWeight: "500",
  },
  fieldInput: {
    flex: 1,
    color: THEME.textPrimary,
    fontSize: 14,
  },
  scriptBox: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 6,
  },
  scriptInput: {
    backgroundColor: THEME.surfaceGlass,
    borderRadius: THEME.radiusSm,
    borderWidth: 1,
    borderColor: THEME.hairline,
    color: THEME.textPrimary,
    fontSize: 13.5,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  segmentRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  voiceChip: {
    flex: 1,
    alignItems: "center",
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.surfaceGlass,
    borderWidth: 1,
    borderColor: THEME.hairline,
    paddingVertical: 8,
  },
  voiceChipActive: {
    backgroundColor: THEME.accentSoft,
    borderColor: THEME.accentBorder,
  },
  voiceChipText: {
    color: THEME.textSecondary,
    fontSize: 12,
    fontWeight: "500",
  },
  voiceChipTextActive: {
    color: THEME.accent,
    fontWeight: "700",
  },
  langRow: {
    gap: 7,
    paddingHorizontal: 16,
    marginTop: 10,
  },
  langPill: {
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.surfaceGlass,
    borderWidth: 1,
    borderColor: THEME.hairline,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  bailoutRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginTop: 12,
  },
  removeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginTop: 12,
    paddingVertical: 6,
  },
  removeText: {
    color: THEME.rose,
    fontSize: 12.5,
    fontWeight: "600",
  },
  primarySaveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: THEME.accent,
    borderRadius: THEME.radiusPill,
    height: 52,
  },
  primarySaveText: {
    color: "#1A1206",
    fontSize: 15,
    fontWeight: "700",
  },
});
