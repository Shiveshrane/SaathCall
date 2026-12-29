import { Ionicons } from "@expo/vector-icons";
import { requestRecordingPermissionsAsync } from "expo-audio";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { TELEGRAM_BOT_USERNAME } from "../constants/defaults";
import { sendTestTelegramAlert } from "../services/locationService";
import { FONTS, THEME } from "../theme";
import type { MobileAppConfig } from "../types";

type ImagePickerModule = typeof import("expo-image-picker");

function loadImagePicker(): ImagePickerModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo-image-picker") as ImagePickerModule;
  } catch {
    return null;
  }
}

interface OnboardingScreenProps {
  config: MobileAppConfig;
  onComplete: (nextConfig: MobileAppConfig) => Promise<void>;
}

type PermState = "unknown" | "granted" | "denied";

export default function OnboardingScreen({
  config,
  onComplete,
}: OnboardingScreenProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [micPerm, setMicPerm] = useState<PermState>("unknown");
  const [locPerm, setLocPerm] = useState<PermState>("unknown");
  const [camPerm, setCamPerm] = useState<PermState>("unknown");
  const [requestingPerms, setRequestingPerms] = useState(false);

  // Step 2: Mandatory Safety Vault basics
  const [riderName, setRiderName] = useState(config.riderName || "");
  const [safeEndPin, setSafeEndPin] = useState(config.safeEndPin || "2580");
  const [showPin, setShowPin] = useState(true);
  const [contactName, setContactName] = useState(
    config.contacts[0]?.name || "",
  );
  const [contactRelation, setContactRelation] = useState(
    config.contacts[0]?.relation || "Papa",
  );
  const [telegramChatId, setTelegramChatId] = useState(
    config.contacts[0]?.telegramChatId || "",
  );
  const [error, setError] = useState<string | null>(null);
  const [testingTg, setTestingTg] = useState(false);
  const [tgHint, setTgHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Auto-request core permissions as soon as the app is first opened
  useEffect(() => {
    const checkInitial = async () => {
      try {
        const fg = await Location.getForegroundPermissionsAsync();
        if (fg.granted) setLocPerm("granted");
      } catch {
        // ignore
      }
      try {
        const ip = loadImagePicker();
        if (ip) {
          const cam = await ip.getCameraPermissionsAsync();
          if (cam.granted) setCamPerm("granted");
        }
      } catch {
        // ignore
      }
    };
    void checkInitial();
  }, []);

  const requestAllPermissions = async () => {
    setRequestingPerms(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      // 1. Microphone (essential for live Sarvam Voice Agent + Voice Log)
      try {
        const mic = await requestRecordingPermissionsAsync();
        setMicPerm(mic.granted ? "granted" : "denied");
      } catch {
        setMicPerm("denied");
      }

      // 2. Location (Foreground + Background for live family tracking)
      try {
        const fg = await Location.requestForegroundPermissionsAsync();
        if (fg.granted) {
          setLocPerm("granted");
          try {
            await Location.requestBackgroundPermissionsAsync();
          } catch {
            // optional on some devices
          }
        } else {
          setLocPerm("denied");
        }
      } catch {
        setLocPerm("denied");
      }

      // 3. Camera (for snapping cab/auto plates with Sarvam Document AI)
      try {
        const ip = loadImagePicker();
        if (ip) {
          const cam = await ip.requestCameraPermissionsAsync();
          setCamPerm(cam.granted ? "granted" : "denied");
        } else {
          setCamPerm("granted");
        }
      } catch {
        setCamPerm("denied");
      }
    } finally {
      setRequestingPerms(false);
    }
  };

  const allGranted =
    micPerm === "granted" && locPerm === "granted" && camPerm === "granted";

  const handleTestTelegram = async () => {
    const cleanId = telegramChatId.trim();
    if (!/^-?\d{5,}$/.test(cleanId)) {
      setError(
        `Enter a valid numeric Telegram Chat ID first (open @${TELEGRAM_BOT_USERNAME} → /start).`,
      );
      return;
    }
    setError(null);
    setTestingTg(true);
    setTgHint(null);
    try {
      const res = await sendTestTelegramAlert({
        riderName: riderName.trim() || "Rider",
        contacts: [
          {
            id: config.contacts[0]?.id || `contact-${Date.now()}`,
            name: contactName.trim() || "Family",
            relation: contactRelation.trim() || "Family",
            whatsappNumber: config.contacts[0]?.whatsappNumber || "+91",
            telegramChatId: cleanId,
            preferredLanguage: config.preferredLanguage,
          },
        ],
      });
      setTgHint(
        res.ok
          ? "Test alert delivered on Telegram!"
          : res.error || "Could not send — make sure they tapped /start on the bot.",
      );
    } finally {
      setTestingTg(false);
    }
  };

  const handleFinish = async (allowSkipTelegram = false) => {
    setError(null);
    const cleanName = riderName.trim();
    const cleanPin = safeEndPin.trim();
    const cleanChatId = telegramChatId.trim();

    if (!cleanName) {
      setError("Please enter your name so your decoy callers know who to call.");
      return;
    }
    if (!/^\d{4}$/.test(cleanPin)) {
      setError("Please set a 4-digit Safe-End PIN.");
      return;
    }
    if (!allowSkipTelegram && !/^-?\d{5,}$/.test(cleanChatId)) {
      setError(
        `Please add at least one family member's Telegram Chat ID (tap @${TELEGRAM_BOT_USERNAME} above).`,
      );
      return;
    }

    setSaving(true);
    try {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const firstContact = config.contacts[0] ?? {
        id: `contact-${Date.now()}`,
        name: "Family",
        relation: "Papa",
        whatsappNumber: "+91",
        telegramChatId: "",
        preferredLanguage: config.preferredLanguage,
      };
      const updatedContacts = [
        {
          ...firstContact,
          name: contactName.trim() || firstContact.name || "Family",
          relation: contactRelation.trim() || firstContact.relation || "Family",
          telegramChatId: cleanChatId,
        },
        ...config.contacts.slice(1),
      ];

      await onComplete({
        ...config,
        riderName: cleanName,
        safeEndPin: cleanPin,
        contacts: updatedContacts,
        mockMode: false,
      });
    } finally {
      setSaving(false);
    }
  };

  const renderPermBadge = (state: PermState) => {
    if (state === "granted") {
      return (
        <View style={styles.badgeOk}>
          <Ionicons name="checkmark" size={14} color="#132016" />
          <Text style={styles.badgeOkText}>Allowed</Text>
        </View>
      );
    }
    if (state === "denied") {
      return (
        <View style={styles.badgeWarn}>
          <Text style={styles.badgeWarnText}>Denied</Text>
        </View>
      );
    }
    return (
      <View style={styles.badgeIdle}>
        <Text style={styles.badgeIdleText}>Needed</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Step Indicator */}
        <View style={styles.stepBar}>
          <View style={[styles.stepDot, styles.stepDotActive]} />
          <View
            style={[styles.stepDot, step === 2 && styles.stepDotActive]}
          />
          <Text style={styles.stepLabel}>Step {step} of 2</Text>
        </View>

        {step === 1 ? (
          <>
            <View style={styles.hero}>
              <View style={styles.shieldCircle}>
                <Ionicons name="shield-checkmark" size={28} color={THEME.accent} />
              </View>
              <Text style={styles.title}>Welcome to SaathCall</Text>
              <Text style={styles.subtitle}>
                Before your first ride, allow these 3 permissions so live decoy
                calls, family GPS tracking, and plate scanning work instantly
                when you need them.
              </Text>
            </View>

            <View style={styles.group}>
              <View style={styles.permRow}>
                <View
                  style={[styles.rowIcon, { backgroundColor: THEME.accentSoft }]}
                >
                  <Ionicons name="mic-outline" size={18} color={THEME.accent} />
                </View>
                <View style={styles.permText}>
                  <Text style={styles.permTitle}>Microphone</Text>
                  <Text style={styles.permSub}>
                    Live Sarvam voice calls &amp; post-ride voice reports
                  </Text>
                </View>
                {renderPermBadge(micPerm)}
              </View>

              <View style={styles.divider} />

              <View style={styles.permRow}>
                <View
                  style={[styles.rowIcon, { backgroundColor: THEME.sageSoft }]}
                >
                  <Ionicons
                    name="location-outline"
                    size={18}
                    color={THEME.sage}
                  />
                </View>
                <View style={styles.permText}>
                  <Text style={styles.permTitle}>Live Location</Text>
                  <Text style={styles.permSub}>
                    One-time live map shared only during a Safety Call
                  </Text>
                </View>
                {renderPermBadge(locPerm)}
              </View>

              <View style={styles.divider} />

              <View style={styles.permRow}>
                <View
                  style={[styles.rowIcon, { backgroundColor: THEME.mistSoft }]}
                >
                  <Ionicons
                    name="camera-outline"
                    size={18}
                    color={THEME.mist}
                  />
                </View>
                <View style={styles.permText}>
                  <Text style={styles.permTitle}>Camera</Text>
                  <Text style={styles.permSub}>
                    Snap auto/cab plates (photo discarded immediately)
                  </Text>
                </View>
                {renderPermBadge(camPerm)}
              </View>
            </View>

            {!allGranted ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => void requestAllPermissions()}
                disabled={requestingPerms}
                activeOpacity={0.86}
              >
                {requestingPerms ? (
                  <ActivityIndicator size="small" color={THEME.accentInk} />
                ) : (
                  <Ionicons
                    name="checkmark-done"
                    size={18}
                    color={THEME.accentInk}
                  />
                )}
                <Text style={styles.primaryBtnText}>
                  {requestingPerms
                    ? "Requesting permissions..."
                    : "Allow All Permissions"}
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={allGranted ? styles.primaryBtn : styles.secondaryBtn}
              onPress={() => {
                void Haptics.selectionAsync();
                setStep(2);
              }}
              activeOpacity={0.85}
            >
              <Text
                style={
                  allGranted ? styles.primaryBtnText : styles.secondaryBtnText
                }
              >
                {allGranted
                  ? "Continue to Safety Setup"
                  : "Continue (Can enable later in Settings)"}
              </Text>
              <Ionicons
                name="arrow-forward"
                size={16}
                color={allGranted ? THEME.accentInk : THEME.textPrimary}
              />
            </TouchableOpacity>
          </>
        ) : (
          <>
            <View style={styles.hero}>
              <Text style={styles.title}>Set up your Safety Vault</Text>
              <Text style={styles.subtitle}>
                Everything stays 100% encrypted on your phone — never stored on
                any server.
              </Text>
            </View>

            {/* Profile & PIN */}
            <View style={styles.section}>
              <Text style={styles.eyebrow}>YOUR DETAILS</Text>
              <View style={styles.group}>
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Your Name</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={riderName}
                    onChangeText={setRiderName}
                    placeholder="Ananya"
                    placeholderTextColor={THEME.textMuted}
                    textAlign="right"
                  />
                </View>
                <View style={styles.divider} />
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>4-Digit Safe-End PIN</Text>
                  <View style={styles.pinWrap}>
                    <TextInput
                      style={[
                        styles.fieldInput,
                        { fontFamily: "Courier", letterSpacing: 5 },
                      ]}
                      value={safeEndPin}
                      keyboardType="number-pad"
                      maxLength={4}
                      secureTextEntry={!showPin}
                      onChangeText={(v) => setSafeEndPin(v.replace(/\D/g, ""))}
                      placeholder="2580"
                      placeholderTextColor={THEME.textMuted}
                      textAlign="right"
                    />
                    <TouchableOpacity
                      onPress={() => setShowPin((p) => !p)}
                      hitSlop={10}
                    >
                      <Ionicons
                        name={showPin ? "eye-off-outline" : "eye-outline"}
                        size={18}
                        color={THEME.accent}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </View>

            {/* First Trusted Family Contact */}
            <View style={styles.section}>
              <Text style={styles.eyebrow}>TRUSTED FAMILY MEMBER (TELEGRAM)</Text>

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
                  Open @{TELEGRAM_BOT_USERNAME} → tap Start → copy the Chat ID
                  it replies with
                </Text>
                <Ionicons name="open-outline" size={14} color={THEME.mist} />
              </TouchableOpacity>

              <View style={styles.group}>
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Family Name</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={contactName}
                    onChangeText={setContactName}
                    placeholder="Rajesh / Papa"
                    placeholderTextColor={THEME.textMuted}
                    textAlign="right"
                  />
                </View>
                <View style={styles.divider} />
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Relation</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={contactRelation}
                    onChangeText={setContactRelation}
                    placeholder="Father"
                    placeholderTextColor={THEME.textMuted}
                    textAlign="right"
                  />
                </View>
                <View style={styles.divider} />
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Telegram Chat ID</Text>
                  <TextInput
                    style={[styles.fieldInput, { fontFamily: "Courier" }]}
                    value={telegramChatId}
                    keyboardType="number-pad"
                    onChangeText={setTelegramChatId}
                    placeholder="123456789"
                    placeholderTextColor={THEME.textMuted}
                    textAlign="right"
                  />
                </View>
              </View>

              <TouchableOpacity
                style={styles.testBtn}
                onPress={() => void handleTestTelegram()}
                disabled={testingTg}
              >
                <Ionicons
                  name="paper-plane-outline"
                  size={15}
                  color={THEME.mist}
                />
                <Text style={styles.testBtnText}>
                  {testingTg ? "Sending test..." : "Send Test Telegram Alert"}
                </Text>
              </TouchableOpacity>

              {tgHint ? <Text style={styles.tgHint}>{tgHint}</Text> : null}
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => void handleFinish(false)}
              disabled={saving}
              activeOpacity={0.86}
            >
              <Ionicons
                name="shield-checkmark"
                size={18}
                color={THEME.accentInk}
              />
              <Text style={styles.primaryBtnText}>
                {saving ? "Saving..." : "Finish Setup & Open SaathCall"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.skipLink}
              onPress={() => void handleFinish(true)}
              disabled={saving}
            >
              <Text style={styles.skipLinkText}>
                I&apos;ll add Telegram ID later in Vault
              </Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 40,
    gap: 18,
  },
  stepBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  stepDot: {
    width: 24,
    height: 4,
    borderRadius: 2,
    backgroundColor: THEME.surfaceGlassStrong,
  },
  stepDotActive: {
    backgroundColor: THEME.accent,
  },
  stepLabel: {
    marginLeft: 6,
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  hero: {
    gap: 8,
  },
  shieldCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: THEME.accentSoft,
    borderWidth: 1,
    borderColor: THEME.accentBorder,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  title: {
    color: THEME.textPrimary,
    fontFamily: FONTS.display,
    fontSize: 30,
    letterSpacing: -0.4,
  },
  subtitle: {
    color: THEME.textSecondary,
    fontSize: 13.5,
    lineHeight: 20,
  },
  section: {
    gap: 10,
  },
  eyebrow: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
    paddingLeft: 6,
  },
  group: {
    backgroundColor: THEME.surface,
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.hairline,
    overflow: "hidden",
  },
  permRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 15,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  permText: {
    flex: 1,
    gap: 2,
  },
  permTitle: {
    color: THEME.textPrimary,
    fontSize: 14.5,
    fontWeight: "600",
  },
  permSub: {
    color: THEME.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  badgeOk: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: THEME.sage,
    borderRadius: THEME.radiusPill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  badgeOkText: {
    color: "#132016",
    fontSize: 11,
    fontWeight: "700",
  },
  badgeWarn: {
    backgroundColor: THEME.roseSoft,
    borderRadius: THEME.radiusPill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  badgeWarnText: {
    color: THEME.rose,
    fontSize: 11,
    fontWeight: "600",
  },
  badgeIdle: {
    backgroundColor: THEME.surfaceGlassStrong,
    borderRadius: THEME.radiusPill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  badgeIdleText: {
    color: THEME.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: THEME.hairline,
    marginLeft: 16,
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
  pinWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 10,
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
  testBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: THEME.radiusPill,
    borderWidth: 1,
    borderColor: THEME.mistBorder,
    backgroundColor: THEME.mistSoft,
    paddingVertical: 11,
  },
  testBtnText: {
    color: THEME.mist,
    fontSize: 13,
    fontWeight: "600",
  },
  tgHint: {
    color: THEME.sage,
    fontSize: 12,
    textAlign: "center",
  },
  errorText: {
    color: THEME.rose,
    fontSize: 12.5,
    backgroundColor: THEME.roseSoft,
    borderRadius: THEME.radiusMd,
    padding: 12,
    lineHeight: 17,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 54,
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.accent,
  },
  primaryBtnText: {
    color: THEME.accentInk,
    fontSize: 15.5,
    fontWeight: "700",
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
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
  skipLink: {
    alignItems: "center",
    paddingVertical: 6,
  },
  skipLinkText: {
    color: THEME.textMuted,
    fontSize: 12.5,
  },
});
