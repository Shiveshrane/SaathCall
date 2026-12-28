import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useState } from "react";
import {
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { API_BASE_URL } from "../constants/defaults";
import { THEME } from "../theme";
import type {
  CallSafetyMode,
  MobileAppConfig,
  PersonaConfig,
  ScannedRideInfo,
} from "../types";

interface HomeTabProps {
  config: MobileAppConfig;
  isExpoGo: boolean;
  isCovertSosLive: boolean;
  activeTripCode: string | null;
  gpsStatus: string | null;
  armedHint: string | null;
  scannedRide: ScannedRideInfo | null;
  postSafeOffer: boolean;
  onUpdateConfig: (patch: Partial<MobileAppConfig>) => void;
  onCallNow: (persona: PersonaConfig) => void;
  onRingRandom: (persona: PersonaConfig) => void;
  onCancelArm: () => void;
  onOpenCalculator: () => void;
  onOpenSafeEndPin: () => void;
  onOpenRideScan: () => void;
  onOpenIncidentLog: () => void;
  onDismissPostSafeOffer: () => void;
}

export default function HomeTab({
  config,
  isExpoGo,
  isCovertSosLive,
  activeTripCode,
  gpsStatus,
  armedHint,
  scannedRide,
  postSafeOffer,
  onUpdateConfig,
  onCallNow,
  onRingRandom,
  onCancelArm,
  onOpenCalculator,
  onOpenSafeEndPin,
  onOpenRideScan,
  onOpenIncidentLog,
  onDismissPostSafeOffer,
}: HomeTabProps) {
  const isBailout = config.callMode === "bailout";

  const orderedPersonas = useMemo(
    () =>
      [...config.personas].sort((a, b) => {
        const aMatch = Boolean(a.isBailoutPreset) === isBailout ? 0 : 1;
        const bMatch = Boolean(b.isBailoutPreset) === isBailout ? 0 : 1;
        return aMatch - bMatch;
      }),
    [config.personas, isBailout],
  );

  const [selectedId, setSelectedId] = useState<string>(
    orderedPersonas[0]?.id ?? "",
  );

  // Automatically highlight the top persona when switching between Safety & Bailout
  useEffect(() => {
    if (orderedPersonas[0]?.id) {
      setSelectedId(orderedPersonas[0].id);
    }
  }, [isBailout, orderedPersonas]);

  const selectedPersona =
    orderedPersonas.find((p) => p.id === selectedId) ?? orderedPersonas[0];

  const openMap = () => {
    if (!activeTripCode) return;
    void Linking.openURL(`${API_BASE_URL}/family/${activeTripCode}`);
  };

  const handleModeSwitch = (mode: CallSafetyMode) => {
    if (mode === config.callMode) return;
    void Haptics.selectionAsync();
    onUpdateConfig({ callMode: mode });
  };

  const handleToggleLive = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onUpdateConfig({ mockMode: !config.mockMode });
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
    >
      {/* Clean Minimal Top Bar */}
      <View style={styles.header}>
        <View>
          <View style={styles.brandRow}>
            <Text style={styles.brandTitle}>SaathCall</Text>
            {isCovertSosLive && <View style={styles.liveDot} />}
          </View>
          <Text style={styles.brandSub}>
            {config.contacts.length} trusted •{" "}
            {config.mockMode
              ? "Demo voice (0 credits)"
              : isExpoGo
                ? "Live AI • Expo Go"
                : "Live Sarvam Voice Agent"}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={[
              styles.enginePill,
              config.mockMode ? styles.enginePillMock : styles.enginePillLive,
            ]}
            onPress={handleToggleLive}
            activeOpacity={0.75}
          >
            <View
              style={[
                styles.engineDot,
                {
                  backgroundColor: config.mockMode
                    ? THEME.emeraldBright
                    : THEME.amberBright,
                },
              ]}
            />
            <Text
              style={[
                styles.enginePillText,
                {
                  color: config.mockMode
                    ? THEME.emeraldBright
                    : THEME.amberBright,
                },
              ]}
            >
              {config.mockMode ? "Mock" : "Live AI"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconCircle}
            onPress={onOpenCalculator}
            activeOpacity={0.75}
            accessibilityLabel="Open Calculator Disguise"
          >
            <Ionicons
              name="calculator-outline"
              size={18}
              color={THEME.textPrimary}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Live One-Time Safety Trip Banner */}
      {isCovertSosLive && activeTripCode && (
        <View style={styles.liveCard}>
          <View style={styles.liveTop}>
            <View style={styles.liveStatusRow}>
              <View style={styles.livePulse} />
              <Text style={styles.liveHeading}>Live Trip Sharing</Text>
            </View>
            <TouchableOpacity onPress={openMap} style={styles.mapPill}>
              <Text style={styles.mapPillText}>Map ↗</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.liveMeta} numberOfLines={1}>
            {gpsStatus || "Streaming GPS privately every 4s"}
          </Text>
          <TouchableOpacity
            style={styles.safeEndBtn}
            onPress={onOpenSafeEndPin}
            activeOpacity={0.85}
          >
            <Ionicons name="shield-checkmark" size={16} color="#022c22" />
            <Text style={styles.safeEndText}>I&apos;m Safe — Stop with PIN</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Post-Safe-End Voice Log Banner */}
      {postSafeOffer && !isCovertSosLive && (
        <View style={styles.postSafeCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.postSafeTitle}>Glad you&apos;re safe.</Text>
            <Text style={styles.postSafeSub}>
              Want to save a private voice note of what happened?
            </Text>
          </View>
          <TouchableOpacity
            style={styles.postSafeBtn}
            onPress={() => {
              onDismissPostSafeOffer();
              onOpenIncidentLog();
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="mic" size={14} color="#fff" />
            <Text style={styles.postSafeBtnText}>Log</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onDismissPostSafeOffer}
            hitSlop={10}
            style={{ padding: 4 }}
          >
            <Ionicons name="close" size={17} color={THEME.textSecondary} />
          </TouchableOpacity>
        </View>
      )}

      {/* Smooth iOS Segmented Mode Capsule */}
      <View style={styles.segmentWrap}>
        <View style={styles.segmentTrack}>
          {(
            [
              {
                id: "safety" as CallSafetyMode,
                label: "Safety Call",
                icon: "shield-checkmark-outline" as const,
              },
              {
                id: "bailout" as CallSafetyMode,
                label: "Bailout Call",
                icon: "cafe-outline" as const,
              },
            ] as const
          ).map((item) => {
            const active = config.callMode === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => handleModeSwitch(item.id)}
                activeOpacity={0.85}
                style={[
                  styles.segmentBtn,
                  active && styles.segmentBtnActive,
                ]}
              >
                <Ionicons
                  name={item.icon}
                  size={15}
                  color={
                    active
                      ? isBailout
                        ? THEME.sky
                        : THEME.emeraldBright
                      : THEME.textMuted
                  }
                />
                <Text
                  style={[
                    styles.segmentLabel,
                    active && styles.segmentLabelActive,
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.modeCaption}>
          {isBailout
            ? "Polite AI escape call • No GPS or Telegram alert sent"
            : "Discreet decoy call • Live one-time GPS & Telegram alert"}
        </Text>
      </View>

      {/* Hero Call Stage — Effortless 1-Tap Centerpiece */}
      {selectedPersona && (
        <View style={styles.heroStage}>
          {/* Horizontal Avatar Carousel */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.avatarStrip}
          >
            {orderedPersonas.map((p) => {
              const selected = p.id === selectedPersona.id;
              return (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setSelectedId(p.id);
                  }}
                  activeOpacity={0.8}
                  style={styles.avatarItem}
                >
                  <View
                    style={[
                      styles.avatarRing,
                      selected && {
                        borderColor: isBailout
                          ? THEME.sky
                          : THEME.emeraldBright,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.avatarCircle,
                        { backgroundColor: p.avatarBg },
                        !selected && { opacity: 0.58 },
                      ]}
                    >
                      <Text style={styles.avatarInitials}>
                        {getInitials(p.displayName)}
                      </Text>
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.avatarName,
                      selected && styles.avatarNameActive,
                    ]}
                    numberOfLines={1}
                  >
                    {p.displayName}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Selected Caller Details */}
          <View style={styles.selectedMeta}>
            <Text style={styles.selectedTitle}>
              {selectedPersona.displayName}
            </Text>
            <Text style={styles.selectedRole}>
              {selectedPersona.relationLabel} •{" "}
              {selectedPersona.language.split("-")[0].toUpperCase()}
            </Text>
          </View>

          {/* Primary Hero Call Button */}
          <TouchableOpacity
            style={[
              styles.heroCallBtn,
              isBailout ? styles.heroCallBailout : styles.heroCallSafety,
            ]}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              onCallNow(selectedPersona);
            }}
            activeOpacity={0.86}
          >
            <Ionicons name="call" size={18} color="#04150f" />
            <Text style={styles.heroCallText}>
              Call {selectedPersona.displayName} Now
            </Text>
          </TouchableOpacity>

          {/* Secondary Discreet Ring Button / Armed Countdown */}
          {armedHint ? (
            <TouchableOpacity
              style={styles.armedPill}
              onPress={onCancelArm}
              activeOpacity={0.8}
            >
              <Ionicons name="timer-outline" size={15} color={THEME.emeraldBright} />
              <Text style={styles.armedText}>{armedHint} • Tap to cancel</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.ringPill}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onRingRandom(selectedPersona);
              }}
              activeOpacity={0.78}
            >
              <Ionicons
                name="time-outline"
                size={15}
                color={THEME.textSecondary}
              />
              <Text style={styles.ringPillText}>
                Ring discreetly in 1–10 sec
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Sleek Quick Tools (Document AI & Dictate) */}
      <View style={styles.toolsRow}>
        <TouchableOpacity
          style={[
            styles.toolPill,
            scannedRide && styles.toolPillAttached,
          ]}
          onPress={onOpenRideScan}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.toolIconCircle,
              {
                backgroundColor: scannedRide
                  ? THEME.emeraldSoft
                  : THEME.skySoft,
              },
            ]}
          >
            <Ionicons
              name={scannedRide ? "checkmark-circle" : "camera-outline"}
              size={18}
              color={scannedRide ? THEME.emeraldBright : THEME.sky}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.toolTitle} numberOfLines={1}>
              {scannedRide ? scannedRide.vehicleNumber : "Scan Ride"}
            </Text>
            <Text style={styles.toolSub} numberOfLines={1}>
              {scannedRide
                ? scannedRide.driverName || "Attached to trip"
                : "Plate or Uber"}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolPill}
          onPress={onOpenIncidentLog}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.toolIconCircle,
              { backgroundColor: THEME.violetSoft },
            ]}
          >
            <Ionicons name="mic-outline" size={18} color={THEME.violet} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.toolTitle} numberOfLines={1}>
              Voice Log
            </Text>
            <Text style={styles.toolSub} numberOfLines={1}>
              Private report
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Apple-Settings Inset Group for Disguise */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionEyebrow}>STEALTH &amp; DISGUISE</Text>
        <View style={styles.insetGroup}>
          <View style={styles.insetRow}>
            <View style={styles.insetLeft}>
              <Text style={styles.insetTitle}>Launch as Calculator</Text>
              <Text style={styles.insetSub}>
                Long-press title or AC to return here
              </Text>
            </View>
            <Switch
              value={config.launchAsCalculator}
              onValueChange={(v) => onUpdateConfig({ launchAsCalculator: v })}
              trackColor={{ false: "#262a36", true: THEME.emerald }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={styles.hairline} />

          <View style={styles.insetRow}>
            <View style={styles.insetLeft}>
              <Text style={styles.insetTitle}>Fail-to-Open Retry Cover</Text>
              <Text style={styles.insetSub}>
                Double-tap Retry to trigger decoy call
              </Text>
            </View>
            <Switch
              value={config.failToOpenEnabled}
              onValueChange={(v) => onUpdateConfig({ failToOpenEnabled: v })}
              trackColor={{ false: "#262a36", true: THEME.sky }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={styles.hairline} />

          <TouchableOpacity
            style={styles.insetRow}
            onPress={onOpenCalculator}
            activeOpacity={0.7}
          >
            <View style={styles.insetLeft}>
              <Text style={[styles.insetTitle, { color: THEME.emeraldBright }]}>
                Open Calculator Disguise
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={17}
              color={THEME.textMuted}
            />
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 108,
    gap: 20,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandTitle: {
    color: THEME.textPrimary,
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: THEME.emeraldBright,
  },
  brandSub: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  enginePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: THEME.radiusPill,
    borderWidth: 1,
  },
  enginePillMock: {
    backgroundColor: THEME.emeraldSoft,
    borderColor: THEME.emeraldBorder,
  },
  enginePillLive: {
    backgroundColor: THEME.amberSoft,
    borderColor: THEME.amberBorder,
  },
  engineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  enginePillText: {
    fontSize: 12,
    fontWeight: "600",
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: THEME.surfaceGlassStrong,
    borderWidth: 1,
    borderColor: THEME.hairline,
    justifyContent: "center",
    alignItems: "center",
  },
  liveCard: {
    backgroundColor: "rgba(6,78,59,0.28)",
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.emeraldBorder,
    padding: 16,
    gap: 10,
  },
  liveTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  liveStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  livePulse: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: THEME.emeraldBright,
  },
  liveHeading: {
    color: "#d1fae5",
    fontSize: 14,
    fontWeight: "700",
  },
  mapPill: {
    backgroundColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: THEME.radiusPill,
  },
  mapPillText: {
    color: THEME.emeraldBright,
    fontSize: 12,
    fontWeight: "600",
  },
  liveMeta: {
    color: "#a7f3d0",
    fontSize: 12,
  },
  safeEndBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: THEME.emeraldBright,
    borderRadius: THEME.radiusPill,
    paddingVertical: 12,
    marginTop: 2,
  },
  safeEndText: {
    color: "#022c22",
    fontSize: 13,
    fontWeight: "700",
  },
  postSafeCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: THEME.violetSoft,
    borderRadius: THEME.radiusMd,
    borderWidth: 1,
    borderColor: THEME.violetBorder,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  postSafeTitle: {
    color: "#f5f3ff",
    fontSize: 13,
    fontWeight: "700",
  },
  postSafeSub: {
    color: "#c4b5fd",
    fontSize: 11.5,
    marginTop: 1,
  },
  postSafeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: THEME.violetSolid,
    borderRadius: THEME.radiusPill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  postSafeBtnText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  segmentWrap: {
    gap: 8,
  },
  segmentTrack: {
    flexDirection: "row",
    backgroundColor: THEME.surfaceGlass,
    borderRadius: THEME.radiusPill,
    padding: 4,
    borderWidth: 1,
    borderColor: THEME.hairline,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 10,
    borderRadius: THEME.radiusPill,
  },
  segmentBtnActive: {
    backgroundColor: THEME.surfaceElevated,
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  segmentLabel: {
    color: THEME.textMuted,
    fontSize: 13,
    fontWeight: "600",
  },
  segmentLabelActive: {
    color: THEME.textPrimary,
  },
  modeCaption: {
    color: THEME.textMuted,
    fontSize: 11.5,
    textAlign: "center",
  },
  heroStage: {
    backgroundColor: THEME.surface,
    borderRadius: THEME.radiusXl,
    borderWidth: 1,
    borderColor: THEME.hairline,
    paddingVertical: 20,
    paddingHorizontal: 18,
    gap: 16,
  },
  avatarStrip: {
    paddingHorizontal: 4,
    gap: 14,
  },
  avatarItem: {
    alignItems: "center",
    width: 62,
    gap: 6,
  },
  avatarRing: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderColor: "transparent",
    justifyContent: "center",
    alignItems: "center",
    padding: 3,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarInitials: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "700",
  },
  avatarName: {
    color: THEME.textMuted,
    fontSize: 11.5,
    fontWeight: "500",
  },
  avatarNameActive: {
    color: THEME.textPrimary,
    fontWeight: "700",
  },
  selectedMeta: {
    alignItems: "center",
    gap: 2,
    marginTop: 2,
  },
  selectedTitle: {
    color: THEME.textPrimary,
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  selectedRole: {
    color: THEME.textSecondary,
    fontSize: 12.5,
  },
  heroCallBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    height: 54,
    borderRadius: THEME.radiusPill,
    shadowColor: "#10b981",
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  heroCallSafety: {
    backgroundColor: THEME.emeraldBright,
  },
  heroCallBailout: {
    backgroundColor: THEME.sky,
    shadowColor: "#38bdf8",
  },
  heroCallText: {
    color: "#04150f",
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  ringPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    height: 44,
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.surfaceGlass,
    borderWidth: 1,
    borderColor: THEME.hairline,
  },
  ringPillText: {
    color: THEME.textSecondary,
    fontSize: 13.5,
    fontWeight: "500",
  },
  armedPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    height: 44,
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.emeraldSoft,
    borderWidth: 1,
    borderColor: THEME.emeraldBorder,
  },
  armedText: {
    color: THEME.emeraldBright,
    fontSize: 13,
    fontWeight: "600",
  },
  toolsRow: {
    flexDirection: "row",
    gap: 12,
  },
  toolPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: THEME.surface,
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.hairline,
    paddingVertical: 13,
    paddingHorizontal: 13,
  },
  toolPillAttached: {
    borderColor: THEME.emeraldBorder,
    backgroundColor: "rgba(6,78,59,0.22)",
  },
  toolIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: "center",
    alignItems: "center",
  },
  toolTitle: {
    color: THEME.textPrimary,
    fontSize: 13.5,
    fontWeight: "600",
  },
  toolSub: {
    color: THEME.textMuted,
    fontSize: 11,
    marginTop: 1,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionEyebrow: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
    paddingLeft: 6,
  },
  insetGroup: {
    backgroundColor: THEME.surface,
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.hairline,
    overflow: "hidden",
  },
  insetRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  insetLeft: {
    flex: 1,
    gap: 2,
  },
  insetTitle: {
    color: THEME.textPrimary,
    fontSize: 14.5,
    fontWeight: "500",
  },
  insetSub: {
    color: THEME.textMuted,
    fontSize: 12,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: THEME.hairline,
    marginLeft: 16,
  },
});
