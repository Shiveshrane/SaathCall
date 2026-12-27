import { Ionicons } from "@expo/vector-icons";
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
import { AVATAR_COLORS, LANGUAGE_OPTIONS } from "../constants/defaults";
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
  const [expandedId, setExpandedId] = useState<string | null>(
    config.personas[0]?.id ?? null,
  );
  const [savedBanner, setSavedBanner] = useState(false);

  const update = (id: string, patch: Partial<PersonaConfig>) => {
    setDraft((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const addPersona = () => {
    const newId = `persona-${Date.now()}`;
    const item: PersonaConfig = {
      id: newId,
      displayName: "Bhaiya",
      relationLabel: "Brother",
      phoneDisplay: "+91 98201 ••512",
      avatarBg: AVATAR_COLORS[4],
      language: config.preferredLanguage,
      voiceGender: "male",
      openingLine: "Hello? Kahan tak pahunche?",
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
    await onSaveConfig({ ...config, personas: draft });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2200);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.card}>
        <View style={styles.head}>
          <View>
            <Text style={styles.title}>Decoy &amp; Bailout Personas ({draft.length})</Text>
            <Text style={styles.sub}>
              Stored privately in SQLite on this phone.
            </Text>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={addPersona}>
            <Text style={styles.addBtnText}>+ Add</Text>
          </TouchableOpacity>
        </View>

        {draft.map((p) => {
          const open = expandedId === p.id;
          return (
            <View key={p.id} style={styles.pBox}>
              <View style={styles.pHeader}>
                <TouchableOpacity
                  style={styles.pTitleTouch}
                  onPress={() => setExpandedId(open ? null : p.id)}
                >
                  <View style={[styles.avatar, { backgroundColor: p.avatarBg }]}>
                    <Ionicons name="person" size={18} color="#fff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pName}>{p.displayName}</Text>
                    <Text style={styles.pMeta}>
                      {p.relationLabel} • {p.isBailoutPreset ? "Bailout" : "Safety"}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.testBtn}
                  onPress={() => onTestCall(p)}
                >
                  <Ionicons name="call" size={12} color="#fff" />
                  <Text style={styles.testBtnText}>Test</Text>
                </TouchableOpacity>
              </View>

              {open && (
                <View style={styles.editor}>
                  <View style={styles.row2}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={p.displayName}
                      onChangeText={(v) => update(p.id, { displayName: v })}
                      placeholder="Caller name"
                      placeholderTextColor="#52525b"
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={p.relationLabel}
                      onChangeText={(v) => update(p.id, { relationLabel: v })}
                      placeholder="Relation"
                      placeholderTextColor="#52525b"
                    />
                  </View>

                  <TextInput
                    style={styles.input}
                    value={p.phoneDisplay}
                    onChangeText={(v) => update(p.id, { phoneDisplay: v })}
                    placeholder="+91 98204 ••118"
                    placeholderTextColor="#52525b"
                  />

                  <TextInput
                    style={styles.input}
                    value={p.openingLine}
                    onChangeText={(v) => update(p.id, { openingLine: v })}
                    placeholder="Opening line"
                    placeholderTextColor="#52525b"
                  />

                  <View style={styles.row2}>
                    {(["female", "male"] as VoiceGender[]).map((g) => (
                      <TouchableOpacity
                        key={g}
                        onPress={() => update(p.id, { voiceGender: g })}
                        style={[
                          styles.genderBtn,
                          p.voiceGender === g && styles.genderBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.genderText,
                            p.voiceGender === g && styles.genderTextActive,
                          ]}
                        >
                          {g === "male" ? "Male voice" : "Female voice"}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.langRow}>
                    {LANGUAGE_OPTIONS.map((l) => {
                      const active = p.language === l.code;
                      return (
                        <TouchableOpacity
                          key={l.code}
                          onPress={() =>
                            update(p.id, { language: l.code as SupportedLanguage })
                          }
                          style={[styles.langChip, active && styles.genderBtnActive]}
                        >
                          <Text
                            style={[
                              styles.genderText,
                              active && styles.genderTextActive,
                            ]}
                          >
                            {l.nativeLabel}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={styles.bailoutToggleRow}>
                    <Text style={styles.bailoutLabel}>
                      Bailout preset (boss/roommate)
                    </Text>
                    <Switch
                      value={Boolean(p.isBailoutPreset)}
                      onValueChange={(v) => update(p.id, { isBailoutPreset: v })}
                      trackColor={{ false: "#27272a", true: "#0284c7" }}
                      thumbColor="#fff"
                    />
                  </View>

                  {draft.length > 1 && (
                    <TouchableOpacity
                      style={styles.delBtn}
                      onPress={() => remove(p.id)}
                    >
                      <Ionicons name="trash-outline" size={14} color="#fb7185" />
                      <Text style={styles.delText}>Remove Persona</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </View>

      {savedBanner && (
        <Text style={styles.savedText}>Personas saved on device.</Text>
      )}

      <TouchableOpacity style={styles.saveBtn} onPress={() => void handleSave()}>
        <Ionicons name="save-outline" size={16} color="#fff" />
        <Text style={styles.saveBtnText}>Save Personas On Device</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 12,
  },
  card: {
    backgroundColor: "#11131a",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 14,
    gap: 10,
  },
  head: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    color: "#f4f4f5",
    fontSize: 14,
    fontWeight: "600",
  },
  sub: {
    color: "#71717a",
    fontSize: 11,
  },
  addBtn: {
    backgroundColor: "rgba(16,185,129,0.18)",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  addBtnText: {
    color: "#6ee7b7",
    fontSize: 12,
    fontWeight: "600",
  },
  pBox: {
    backgroundColor: "#151722",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#27272a",
    overflow: "hidden",
  },
  pHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    gap: 8,
  },
  pTitleTouch: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  pName: {
    color: "#f4f4f5",
    fontSize: 13,
    fontWeight: "600",
  },
  pMeta: {
    color: "#71717a",
    fontSize: 10,
  },
  testBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#059669",
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  testBtnText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "600",
  },
  editor: {
    borderTopWidth: 1,
    borderTopColor: "#27272a",
    padding: 12,
    gap: 8,
    backgroundColor: "#0d0f16",
  },
  row2: {
    flexDirection: "row",
    gap: 8,
  },
  input: {
    backgroundColor: "#18181b",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#27272a",
    color: "#f4f4f5",
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  genderBtn: {
    flex: 1,
    alignItems: "center",
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#27272a",
    backgroundColor: "#18181b",
    paddingVertical: 7,
  },
  genderBtnActive: {
    borderColor: "rgba(16,185,129,0.6)",
    backgroundColor: "rgba(16,185,129,0.16)",
  },
  genderText: {
    color: "#a1a1aa",
    fontSize: 11,
  },
  genderTextActive: {
    color: "#6ee7b7",
    fontWeight: "600",
  },
  langRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  langChip: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#27272a",
    backgroundColor: "#18181b",
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  bailoutToggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  bailoutLabel: {
    color: "#d4d4d8",
    fontSize: 12,
  },
  delBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 4,
    paddingTop: 4,
  },
  delText: {
    color: "#fb7185",
    fontSize: 11,
  },
  savedText: {
    color: "#6ee7b7",
    fontSize: 12,
    textAlign: "center",
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#059669",
    borderRadius: 16,
    paddingVertical: 14,
  },
  saveBtnText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
});
