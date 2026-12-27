import { Ionicons } from "@expo/vector-icons";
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
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [testingTg, setTestingTg] = useState(false);

  const handleSave = async () => {
    const cleanPin = /^\d{4}$/.test(draft.safeEndPin.trim())
      ? draft.safeEndPin.trim()
      : "2580";
    const next: MobileAppConfig = { ...draft, safeEndPin: cleanPin };
    setDraft(next);
    await onSaveConfig(next);
    setStatusMsg("Saved privately in SQLite + SecureStore on this phone.");
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const addPhrase = () => {
    const p = newPhrase.trim();
    if (!p) return;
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
    >
      {/* Privacy Vault Badge */}
      <View style={styles.privacyCard}>
        <Ionicons name="lock-closed" size={16} color="#34d399" />
        <Text style={styles.privacyText}>
          100% On-Device Vault: Contacts live in local SQLite. PIN &amp; secret
          catchphrases are hardware-encrypted in Keychain / Keystore.
        </Text>
      </View>

      {/* Safety Profile */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your Safety Profile</Text>
        <View style={styles.row2}>
          <View style={styles.field}>
            <Text style={styles.label}>Your Name</Text>
            <TextInput
              style={styles.input}
              value={draft.riderName}
              onChangeText={(v) => setDraft({ ...draft, riderName: v })}
              placeholder="Ananya"
              placeholderTextColor="#52525b"
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>4-Digit Safe-End PIN</Text>
            <TextInput
              style={[styles.input, { fontFamily: "Courier", letterSpacing: 4 }]}
              value={draft.safeEndPin}
              keyboardType="number-pad"
              maxLength={4}
              secureTextEntry
              onChangeText={(v) =>
                setDraft({ ...draft, safeEndPin: v.replace(/\D/g, "") })
              }
              placeholder="2580"
              placeholderTextColor="#52525b"
            />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Your Phone Number (Optional)</Text>
          <TextInput
            style={styles.input}
            value={draft.riderPhone}
            keyboardType="phone-pad"
            onChangeText={(v) => setDraft({ ...draft, riderPhone: v })}
            placeholder="+91 98200 11223"
            placeholderTextColor="#52525b"
          />
        </View>

        <Text style={[styles.label, { marginTop: 8 }]}>Default Language</Text>
        <View style={styles.langRow}>
          {LANGUAGE_OPTIONS.map((l) => {
            const active = draft.preferredLanguage === l.code;
            return (
              <TouchableOpacity
                key={l.code}
                onPress={() => setDraft({ ...draft, preferredLanguage: l.code })}
                style={[styles.langChip, active && styles.langChipActive]}
              >
                <Text
                  style={[styles.langChipText, active && styles.langChipTextActive]}
                >
                  {l.nativeLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Secret Catchphrases */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          Secret Catchphrases (min 2 • Encrypted)
        </Text>
        <Text style={styles.hint}>
          Saying any of these naturally during a Safety Call silently alerts
          family via Sarvam Prism.
        </Text>

        {draft.catchphrases.map((phrase, idx) => (
          <View key={`${idx}-${phrase}`} style={styles.phraseRow}>
            <Text style={styles.phraseText}>{phrase}</Text>
            {draft.catchphrases.length > 2 && (
              <TouchableOpacity onPress={() => removePhrase(idx)}>
                <Ionicons name="trash-outline" size={16} color="#fb7185" />
              </TouchableOpacity>
            )}
          </View>
        ))}

        <View style={styles.addRow}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            value={newPhrase}
            onChangeText={setNewPhrase}
            placeholder="Add innocent phrase..."
            placeholderTextColor="#52525b"
          />
          <TouchableOpacity style={styles.addBtn} onPress={addPhrase}>
            <Ionicons name="add" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Trusted Family Contacts (Telegram Only) */}
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>
            Trusted Family ({draft.contacts.length})
          </Text>
          <TouchableOpacity onPress={addContact} style={styles.smallAddBtn}>
            <Text style={styles.smallAddText}>+ Add</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.tgHelp}
          onPress={() =>
            void Linking.openURL(`https://t.me/${TELEGRAM_BOT_USERNAME}`)
          }
        >
          <Ionicons name="paper-plane" size={14} color="#38bdf8" />
          <Text style={styles.tgHelpText}>
            Family opens @{TELEGRAM_BOT_USERNAME} → /start → copies their Chat ID
          </Text>
        </TouchableOpacity>

        {draft.contacts.map((c) => (
          <View key={c.id} style={styles.contactCard}>
            <View style={styles.row2}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={c.name}
                onChangeText={(v) => updateContact(c.id, { name: v })}
                placeholder="Name (e.g. Rajesh)"
                placeholderTextColor="#52525b"
              />
              <TextInput
                style={[styles.input, { width: 100 }]}
                value={c.relation}
                onChangeText={(v) => updateContact(c.id, { relation: v })}
                placeholder="Relation"
                placeholderTextColor="#52525b"
              />
            </View>
            <TextInput
              style={styles.input}
              value={c.telegramChatId}
              keyboardType="number-pad"
              onChangeText={(v) => updateContact(c.id, { telegramChatId: v })}
              placeholder="Telegram Chat ID (e.g. 123456789)"
              placeholderTextColor="#52525b"
            />
            <View style={styles.contactFooter}>
              <View style={styles.langMiniRow}>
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
                        styles.langMiniChip,
                        active && styles.langChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.langMiniText,
                          active && styles.langChipTextActive,
                        ]}
                      >
                        {l.nativeLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {draft.contacts.length > 1 && (
                <TouchableOpacity onPress={() => removeContact(c.id)}>
                  <Ionicons name="trash-outline" size={16} color="#fb7185" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))}

        <TouchableOpacity
          style={styles.testTgBtn}
          onPress={() => void handleTestTelegram()}
          disabled={testingTg}
        >
          <Ionicons name="paper-plane-outline" size={15} color="#7dd3fc" />
          <Text style={styles.testTgText}>
            {testingTg ? "Sending..." : "Send Test Telegram Alert"}
          </Text>
        </TouchableOpacity>
      </View>

      {statusMsg ? <Text style={styles.statusMsg}>{statusMsg}</Text> : null}

      <TouchableOpacity style={styles.saveBtn} onPress={() => void handleSave()}>
        <Ionicons name="save-outline" size={16} color="#fff" />
        <Text style={styles.saveBtnText}>Save Vault On Device</Text>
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
  privacyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(6,78,59,0.22)",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.3)",
    padding: 11,
  },
  privacyText: {
    flex: 1,
    color: "#a7f3d0",
    fontSize: 11,
    lineHeight: 16,
  },
  card: {
    backgroundColor: "#11131a",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 14,
    gap: 10,
  },
  cardHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardTitle: {
    color: "#f4f4f5",
    fontSize: 14,
    fontWeight: "600",
  },
  hint: {
    color: "#71717a",
    fontSize: 11,
    lineHeight: 16,
  },
  row2: {
    flexDirection: "row",
    gap: 8,
  },
  field: {
    flex: 1,
    gap: 4,
  },
  label: {
    color: "#a1a1aa",
    fontSize: 11,
  },
  input: {
    backgroundColor: "#18181b",
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#27272a",
    color: "#f4f4f5",
    fontSize: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  langRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  langChip: {
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#27272a",
    backgroundColor: "#18181b",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  langChipActive: {
    borderColor: "rgba(16,185,129,0.6)",
    backgroundColor: "rgba(16,185,129,0.16)",
  },
  langChipText: {
    color: "#a1a1aa",
    fontSize: 11,
  },
  langChipTextActive: {
    color: "#6ee7b7",
    fontWeight: "600",
  },
  phraseRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#18181b",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  phraseText: {
    color: "#e4e4e7",
    fontSize: 12,
  },
  addRow: {
    flexDirection: "row",
    gap: 8,
  },
  addBtn: {
    width: 40,
    borderRadius: 11,
    backgroundColor: "#059669",
    justifyContent: "center",
    alignItems: "center",
  },
  smallAddBtn: {
    backgroundColor: "rgba(16,185,129,0.16)",
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallAddText: {
    color: "#6ee7b7",
    fontSize: 11,
    fontWeight: "600",
  },
  tgHelp: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(14,165,233,0.1)",
    borderRadius: 10,
    padding: 9,
  },
  tgHelpText: {
    flex: 1,
    color: "#7dd3fc",
    fontSize: 11,
  },
  contactCard: {
    backgroundColor: "#14161f",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 10,
    gap: 8,
  },
  contactFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  langMiniRow: {
    flexDirection: "row",
    gap: 5,
  },
  langMiniChip: {
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#27272a",
    backgroundColor: "#18181b",
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  langMiniText: {
    color: "#a1a1aa",
    fontSize: 10,
  },
  testTgBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(56,189,248,0.35)",
    backgroundColor: "rgba(14,165,233,0.12)",
    paddingVertical: 10,
  },
  testTgText: {
    color: "#7dd3fc",
    fontSize: 12,
    fontWeight: "600",
  },
  statusMsg: {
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
