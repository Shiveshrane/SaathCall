import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { LANGUAGE_OPTIONS, TELEGRAM_BOT_USERNAME } from "../constants/defaults";
import { sendTestTelegramAlert } from "../services/locationService";
import { FONTS, THEME } from "../theme";
import type {
  FamilyContact,
  MobileAppConfig,
  SupportedLanguage,
} from "../types";

interface FamilyTabProps {
  config: MobileAppConfig;
  onSaveConfig: (next: MobileAppConfig) => Promise<void>;
}

export default function FamilyTab({ config, onSaveConfig }: FamilyTabProps) {
  const [draft, setDraft] = useState<MobileAppConfig>(config);
  const [newPhrase, setNewPhrase] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [testingTg, setTestingTg] = useState(false);

  const handleSave = async () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const cleanPin = /^\d{4}$/.test(draft.safeEndPin.trim())
      ? draft.safeEndPin.trim()
      : "2580";
    const next: MobileAppConfig = { ...draft, safeEndPin: cleanPin };
    setDraft(next);
    await onSaveConfig(next);
    setStatusMsg("Saved privately on this phone.");
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const addPhrase = () => {
    const p = newPhrase.trim();
    if (!p) return;
    void Haptics.selectionAsync();
    setDraft((prev) => ({ ...prev, catchphrases: [...prev.catchphrases, p] }));
    setNewPhrase("");
  };

  const removePhrase = (idx: number) => {
    if (draft.catchphrases.length <= 2) return;
    setDraft((prev) => ({
      ...prev,
      catchphrases: prev.catchphrases.filter((_, i) => i !== idx),
    }));
  };

  const addContact = () => {
    void Haptics.selectionAsync();
    const c: FamilyContact = {
      id: `contact-${Date.now()}`,
      name: "",
      relation: "Family",
      whatsappNumber: "+91",
      telegramChatId: "",
      preferredLanguage: draft.preferredLanguage,
    };
    setDraft((prev) => ({ ...prev, contacts: [...prev.contacts, c] }));
  };

  const updateContact = (id: string, patch: Partial<FamilyContact>) => {
    setDraft((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const removeContact = (id: string) => {
    if (draft.contacts.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      contacts: prev.contacts.filter((c) => c.id !== id),
    }));
  };

  const handleTestTelegram = async () => {
    setTestingTg(true);
    setStatusMsg(null);
    try {
      const res = await sendTestTelegramAlert({
        riderName: draft.riderName,
        contacts: draft.contacts,
      });
      setStatusMsg(
        res.ok
          ? `Test Telegram alert sent (${res.dispatchedCount} chat)!`
          : res.error || "Could not send test alert. Check Telegram Chat ID.",
      );
    } finally {
      setTestingTg(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Large iOS Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.pageTitle}>Safety Vault</Text>
          <Text style={styles.pageSub}>
            Encrypted on this phone • Never uploaded
          </Text>
        </View>
        <TouchableOpacity
          style={styles.savePill}
          onPress={() => void handleSave()}
          activeOpacity={0.85}
        >
          <Text style={styles.savePillText}>Save</Text>
        </TouchableOpacity>
      </View>

      {statusMsg ? (
        <View style={styles.toast}>
          <Ionicons
            name="checkmark-circle"
            size={15}
            color={THEME.accent}
          />
          <Text style={styles.toastText}>{statusMsg}</Text>
        </View>
      ) : null}

      {/* Section 1: Profile (Inset Grouped) */}
      <View style={styles.section}>
        <Text style={styles.eyebrow}>YOUR PROFILE</Text>
        <View style={styles.group}>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Name</Text>
            <TextInput
              style={styles.fieldInput}
              value={draft.riderName}
              onChangeText={(v) => setDraft({ ...draft, riderName: v })}
              placeholder="Ananya"
              placeholderTextColor={THEME.textMuted}
              textAlign="right"
            />
          </View>

          <View style={styles.hairline} />

          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Safe-End PIN</Text>
            <View style={styles.pinInputWrap}>
              <TextInput
                style={[
                  styles.fieldInput,
                  { fontFamily: "Courier", letterSpacing: showPin ? 6 : 5 },
                ]}
                value={draft.safeEndPin}
                keyboardType="number-pad"
                maxLength={4}
                secureTextEntry={!showPin}
                onChangeText={(v) =>
                  setDraft({ ...draft, safeEndPin: v.replace(/\D/g, "") })
                }
                placeholder="2580"
                placeholderTextColor={THEME.textMuted}
                textAlign="right"
              />
              <TouchableOpacity
                onPress={() => setShowPin((prev) => !prev)}
                hitSlop={10}
                style={styles.eyeBtn}
                accessibilityLabel={showPin ? "Hide PIN" : "Show PIN"}
              >
                <Ionicons
                  name={showPin ? "eye-off-outline" : "eye-outline"}
                  size={19}
                  color={showPin ? THEME.accent : THEME.textSecondary}
                />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.hairline} />

          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Phone (optional)</Text>
            <TextInput
              style={styles.fieldInput}
              value={draft.riderPhone}
              keyboardType="phone-pad"
              onChangeText={(v) => setDraft({ ...draft, riderPhone: v })}
              placeholder="+91 98200 11223"
              placeholderTextColor={THEME.textMuted}
              textAlign="right"
            />
          </View>
        </View>

        {/* Language Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {LANGUAGE_OPTIONS.map((l) => {
            const active = draft.preferredLanguage === l.code;
            return (
              <TouchableOpacity
                key={l.code}
                onPress={() => setDraft({ ...draft, preferredLanguage: l.code })}
                style={[styles.pillChip, active && styles.pillChipActive]}
              >
                <Text
                  style={[
                    styles.pillChipText,
                    active && styles.pillChipTextActive,
                  ]}
                >
                  {l.nativeLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Section 2: Secret Catchphrases */}
      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text style={styles.eyebrow}>SECRET CATCHPHRASES</Text>
          <Text style={styles.eyebrowMeta}>Keychain Encrypted</Text>
        </View>

        <View style={styles.groupPadded}>
          <Text style={styles.hint}>
            Say any phrase naturally during a call to escalate silently via
            Sarvam Prism.
          </Text>

          <View style={styles.phraseChips}>
            {draft.catchphrases.map((phrase, idx) => (
              <View key={`${idx}-${phrase}`} style={styles.phraseChip}>
                <Text style={styles.phraseText}>{phrase}</Text>
                {draft.catchphrases.length > 2 && (
                  <TouchableOpacity
                    onPress={() => removePhrase(idx)}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="close-circle"
                      size={16}
                      color={THEME.textMuted}
                    />
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>

          <View style={styles.addPhraseRow}>
            <TextInput
              style={styles.pillInput}
              value={newPhrase}
              onChangeText={setNewPhrase}
              placeholder="Add an innocent phrase..."
              placeholderTextColor={THEME.textMuted}
              onSubmitEditing={addPhrase}
            />
            <TouchableOpacity style={styles.circleAdd} onPress={addPhrase}>
              <Ionicons name="add" size={20} color="#1A1206" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Section 3: Trusted Family (Telegram) */}
      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text style={styles.eyebrow}>
            TRUSTED FAMILY ({draft.contacts.length})
          </Text>
          <TouchableOpacity onPress={addContact}>
            <Text style={styles.addLink}>+ Add Member</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.tgBanner}
          onPress={() =>
            void Linking.openURL(`https://t.me/${TELEGRAM_BOT_USERNAME}`)
          }
          activeOpacity={0.8}
        >
          <View style={styles.tgIconCircle}>
            <Ionicons name="paper-plane" size={14} color={THEME.mist} />
          </View>
          <Text style={styles.tgBannerText}>
            Open @{TELEGRAM_BOT_USERNAME} → tap Start → paste their Chat ID
          </Text>
          <Ionicons name="open-outline" size={14} color={THEME.mist} />
        </TouchableOpacity>

        {draft.contacts.map((c, idx) => (
          <View key={c.id} style={styles.group}>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Name</Text>
              <TextInput
                style={styles.fieldInput}
                value={c.name}
                onChangeText={(v) => updateContact(c.id, { name: v })}
                placeholder={`Member ${idx + 1} (e.g. Papa)`}
                placeholderTextColor={THEME.textMuted}
                textAlign="right"
              />
            </View>
            <View style={styles.hairline} />
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Relation</Text>
              <TextInput
                style={styles.fieldInput}
                value={c.relation}
                onChangeText={(v) => updateContact(c.id, { relation: v })}
                placeholder="Father"
                placeholderTextColor={THEME.textMuted}
                textAlign="right"
              />
            </View>
            <View style={styles.hairline} />
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Telegram ID</Text>
              <TextInput
                style={[styles.fieldInput, { fontFamily: "Courier" }]}
                value={c.telegramChatId}
                keyboardType="number-pad"
                onChangeText={(v) => updateContact(c.id, { telegramChatId: v })}
                placeholder="123456789"
                placeholderTextColor={THEME.textMuted}
                textAlign="right"
              />
            </View>
            <View style={styles.hairline} />
            <View style={styles.contactFoot}>
              <View style={styles.miniLangs}>
                {LANGUAGE_OPTIONS.slice(0, 4).map((l) => {
                  const active = c.preferredLanguage === l.code;
                  return (
                    <TouchableOpacity
                      key={l.code}
                      onPress={() =>
                        updateContact(c.id, {
                          preferredLanguage: l.code as SupportedLanguage,
                        })
                      }
                      style={[
                        styles.miniChip,
                        active && styles.pillChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniChipText,
                          active && styles.pillChipTextActive,
                        ]}
                      >
                        {l.nativeLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {draft.contacts.length > 1 && (
                <TouchableOpacity
                  onPress={() => removeContact(c.id)}
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={16} color={THEME.rose} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))}

        <TouchableOpacity
          style={styles.testBtn}
          onPress={() => void handleTestTelegram()}
          disabled={testingTg}
          activeOpacity={0.8}
        >
          <Ionicons name="paper-plane-outline" size={16} color={THEME.mist} />
          <Text style={styles.testBtnText}>
            {testingTg ? "Sending test..." : "Send Test Telegram Alert"}
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.primarySaveBtn}
        onPress={() => void handleSave()}
        activeOpacity={0.85}
      >
        <Ionicons name="lock-closed" size={16} color="#1A1206" />
        <Text style={styles.primarySaveText}>Save Vault On Device</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 112,
    gap: 22,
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
  savePill: {
    backgroundColor: THEME.accentSoft,
    borderWidth: 1,
    borderColor: THEME.accentBorder,
    borderRadius: THEME.radiusPill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  savePillText: {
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
    flex: 1,
  },
  section: {
    gap: 10,
  },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 6,
  },
  eyebrow: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
    paddingLeft: 6,
  },
  eyebrowMeta: {
    color: THEME.accent,
    fontSize: 11,
    fontWeight: "600",
  },
  addLink: {
    color: THEME.accent,
    fontSize: 12.5,
    fontWeight: "600",
  },
  group: {
    backgroundColor: THEME.surface,
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.hairline,
    overflow: "hidden",
  },
  groupPadded: {
    backgroundColor: THEME.surface,
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.hairline,
    padding: 16,
    gap: 12,
  },
  fieldRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  fieldLabel: {
    color: THEME.textSecondary,
    fontSize: 14,
    fontWeight: "500",
  },
  fieldInput: {
    flex: 1,
    color: THEME.textPrimary,
    fontSize: 14.5,
    paddingVertical: 2,
  },
  pinInputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 10,
  },
  eyeBtn: {
    padding: 4,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: THEME.hairline,
    marginLeft: 16,
  },
  chipRow: {
    gap: 8,
    paddingHorizontal: 2,
  },
  pillChip: {
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.surfaceGlass,
    borderWidth: 1,
    borderColor: THEME.hairline,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  pillChipActive: {
    backgroundColor: THEME.accentSoft,
    borderColor: THEME.accentBorder,
  },
  pillChipText: {
    color: THEME.textSecondary,
    fontSize: 12,
    fontWeight: "500",
  },
  pillChipTextActive: {
    color: THEME.accent,
    fontWeight: "700",
  },
  hint: {
    color: THEME.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  phraseChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  phraseChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: THEME.surfaceGlassStrong,
    borderRadius: THEME.radiusPill,
    paddingLeft: 13,
    paddingRight: 9,
    paddingVertical: 7,
  },
  phraseText: {
    color: THEME.textPrimary,
    fontSize: 12.5,
  },
  addPhraseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  pillInput: {
    flex: 1,
    backgroundColor: THEME.surfaceGlass,
    borderRadius: THEME.radiusPill,
    borderWidth: 1,
    borderColor: THEME.hairline,
    color: THEME.textPrimary,
    fontSize: 13,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  circleAdd: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.accent,
    justifyContent: "center",
    alignItems: "center",
  },
  tgBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: THEME.mistSoft,
    borderRadius: THEME.radiusMd,
    borderWidth: 1,
    borderColor: THEME.mistBorder,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  tgIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(169,190,209,0.16)",
    justifyContent: "center",
    alignItems: "center",
  },
  tgBannerText: {
    flex: 1,
    color: "#C9D6E2",
    fontSize: 12,
    lineHeight: 16,
  },
  contactFoot: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  miniLangs: {
    flexDirection: "row",
    gap: 6,
  },
  miniChip: {
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.surfaceGlass,
    borderWidth: 1,
    borderColor: THEME.hairline,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  miniChipText: {
    color: THEME.textSecondary,
    fontSize: 11,
  },
  testBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: THEME.radiusPill,
    borderWidth: 1,
    borderColor: THEME.mistBorder,
    backgroundColor: THEME.mistSoft,
    paddingVertical: 12,
  },
  testBtnText: {
    color: THEME.mist,
    fontSize: 13,
    fontWeight: "600",
  },
  primarySaveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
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
