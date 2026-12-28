import { Ionicons } from "@expo/vector-icons";
import React from "react";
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

  // Show Bailout presets (Boss, Roommate) prominently in Bailout mode; family in Safety mode
  const orderedPersonas = [...config.personas].sort((a, b) => {
    const aMatch = Boolean(a.isBailoutPreset) === isBailout ? 0 : 1;
    const bMatch = Boolean(b.isBailoutPreset) === isBailout ? 0 : 1;
    return aMatch - bMatch;
  });

  const liveSubtitle = config.mockMode
    ? "Safe demo voice + simulated Prism"
    : isExpoGo
      ? "Expo Go Live • Saaras + 105B + Bulbul"
      : "Native Voice Agent (90s Cap) + Prism";

  const openMap = () => {
    if (!activeTripCode) return;
    void Linking.openURL(`${API_BASE_URL}/family/${activeTripCode}`);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.logoBox}>
            <Ionicons name="shield-checkmark" size={18} color="#34d399" />
            {isCovertSosLive && <View style={styles.headerDot} />}
          </View>
          <View>
            <Text style={styles.brandTitle}>SaathCall</Text>
            <Text style={styles.brandMeta}>
              On-device vault • {config.contacts.length} family •{" "}
              {config.catchphrases.length} phrases
            </Text>
          </View>
        </View>
      </View>

      {/* Active Safety Tracking Banner */}
      {isCovertSosLive && activeTripCode && (
        <View style={styles.liveBanner}>
          <View style={styles.liveTitleRow}>
            <View style={styles.livePulseDot} />
            <Text style={styles.liveTitle}>One-Time Live Trip Active</Text>
          </View>
          <Text style={styles.liveSub} numberOfLines={1}>
            {gpsStatus || "Streaming live GPS every 4s"}
          </Text>
          <Text style={styles.tripCode}>/family/{activeTripCode}</Text>
          <View style={styles.liveActions}>
            <TouchableOpacity
              style={styles.safeBtn}
              onPress={onOpenSafeEndPin}
              activeOpacity={0.8}
            >
              <Text style={styles.safeBtnText}>
                I&apos;m Safe — Stop Tracking (PIN)
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.mapBtn} onPress={openMap}>
              <Text style={styles.mapBtnText}>Map ↗</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Post-Safe-End Voice Incident Offer */}
      {postSafeOffer && !isCovertSosLive && (
        <View style={styles.postSafeBanner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.postSafeTitle}>
              Glad you&apos;re safe. Log what happened?
            </Text>
            <Text style={styles.postSafeSub}>
              Voice Incident Log (Sarvam Dictate) saves privately on this phone.
            </Text>
          </View>
          <View style={styles.postSafeBtns}>
            <TouchableOpacity
              style={styles.postSafeLogBtn}
              onPress={() => {
                onDismissPostSafeOffer();
                onOpenIncidentLog();
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="mic" size={13} color="#fff" />
              <Text style={styles.postSafeLogText}>Log</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.postSafeDismissBtn}
              onPress={onDismissPostSafeOffer}
              hitSlop={8}
            >
              <Ionicons name="close" size={16} color="#a1a1aa" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Dual Call Mode Selector: Safety vs Introvert Bailout */}
      <View style={styles.modeCard}>
        {(
          [
            {
              id: "safety" as CallSafetyMode,
              label: "Safety Call",
              desc: "GPS + One-Time Telegram",
              icon: "shield-checkmark-outline" as const,
            },
            {
              id: "bailout" as CallSafetyMode,
              label: "Bailout Call",
              desc: "AI Only • No GPS/Alert",
              icon: "cafe-outline" as const,
            },
          ] as const
        ).map((m) => {
          const active = config.callMode === m.id;
          return (
            <TouchableOpacity
              key={m.id}
              onPress={() => onUpdateConfig({ callMode: m.id })}
              style={[styles.modePill, active && styles.modePillActive]}
              activeOpacity={0.8}
            >
              <Ionicons
                name={m.icon}
                size={15}
                color={active ? "#34d399" : "#71717a"}
              />
              <View>
                <Text
                  style={[
                    styles.modePillTitle,
                    active && styles.modePillTitleActive,
                  ]}
                >
                  {m.label}
                </Text>
                <Text style={styles.modePillDesc}>{m.desc}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Mock (0 Credits) ↔ Live Sarvam AI Toggle */}
      <View style={styles.engineCard}>
        <View style={styles.engineLeft}>
          <View
            style={[
              styles.engineIcon,
              {
                backgroundColor: config.mockMode
                  ? "rgba(16,185,129,0.16)"
                  : "rgba(245,158,11,0.16)",
              },
            ]}
          >
            <Ionicons
              name="sparkles"
              size={16}
              color={config.mockMode ? "#34d399" : "#fbbf24"}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.engineTitle}>
              {config.mockMode
                ? "Mock AI Mode (0 Credits)"
                : isExpoGo
                  ? "Live Sarvam AI (Expo Go)"
                  : "Live Voice Agent (90s Cap)"}
            </Text>
            <Text style={styles.engineSub}>{liveSubtitle}</Text>
          </View>
        </View>
        <Switch
          value={!config.mockMode}
          onValueChange={(live) => onUpdateConfig({ mockMode: !live })}
          trackColor={{ false: "#059669", true: "#d97706" }}
          thumbColor="#ffffff"
        />
      </View>

      {/* Sarvam Document AI + Dictate Quick Tools */}
      <View style={styles.toolsRow}>
        <TouchableOpacity
          style={[
            styles.toolCard,
            scannedRide ? styles.toolCardAttached : null,
          ]}
          onPress={onOpenRideScan}
          activeOpacity={0.8}
        >
          <View style={styles.toolTop}>
            <View style={[styles.toolIconBox, { backgroundColor: "rgba(56,189,248,0.14)" }]}>
              <Ionicons name="camera-outline" size={16} color="#38bdf8" />
            </View>
            {scannedRide ? (
              <View style={styles.attachedBadge}>
                <Text style={styles.attachedBadgeText}>Attached</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.toolTitle} numberOfLines={1}>
            {scannedRide ? scannedRide.vehicleNumber : "Scan Ride / Plate"}
          </Text>
          <Text style={styles.toolSub} numberOfLines={1}>
            {scannedRide
              ? scannedRide.driverName || scannedRide.vehicleType || "Ready for trip"
              : "Document AI • 0 typing"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolCard}
          onPress={onOpenIncidentLog}
          activeOpacity={0.8}
        >
          <View style={styles.toolTop}>
            <View style={[styles.toolIconBox, { backgroundColor: "rgba(167,139,250,0.14)" }]}>
              <Ionicons name="document-text-outline" size={16} color="#a78bfa" />
            </View>
          </View>
          <Text style={styles.toolTitle} numberOfLines={1}>
            Voice Incident Log
          </Text>
          <Text style={styles.toolSub} numberOfLines={1}>
            Sarvam Dictate • On-device
          </Text>
        </TouchableOpacity>
      </View>

      {/* Disguise Stealth Launcher */}
      <View style={styles.card}>
        <View style={styles.cardHeadRow}>
          <View style={styles.cardTitleGroup}>
            <Ionicons name="calculator-outline" size={16} color="#fb923c" />
            <Text style={styles.cardTitle}>Calculator Disguise Mode</Text>
          </View>
          <TouchableOpacity
            onPress={onOpenCalculator}
            style={styles.openCalcPill}
          >
            <Text style={styles.openCalcText}>Open Now →</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchLabel}>Launch app as Calculator</Text>
            <Text style={styles.switchHint}>
              Long-press &quot;Calculator&quot; title or AC to return to Setup
            </Text>
          </View>
          <Switch
            value={config.launchAsCalculator}
            onValueChange={(v) => onUpdateConfig({ launchAsCalculator: v })}
            trackColor={{ false: "#27272a", true: "#ea580c" }}
            thumbColor="#fff"
          />
        </View>

        <View style={[styles.switchRow, { borderTopWidth: 1, borderTopColor: "#1f1f24", paddingTop: 10, marginTop: 10 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchLabel}>Fail-to-Open Retry cover</Text>
            <Text style={styles.switchHint}>
              Tap Retry twice to trigger call discreetly
            </Text>
          </View>
          <Switch
            value={config.failToOpenEnabled}
            onValueChange={(v) => onUpdateConfig({ failToOpenEnabled: v })}
            trackColor={{ false: "#27272a", true: "#0284c7" }}
            thumbColor="#fff"
          />
        </View>
      </View>

      {/* Quick Decoy Call Grid */}
      <View style={styles.sectionHead}>
        <Text style={styles.sectionLabel}>
          {isBailout ? "SOCIAL BAILOUT CALLS" : "QUICK SAFETY CALLS"}
        </Text>
        {armedHint ? (
          <TouchableOpacity onPress={onCancelArm}>
            <Text style={styles.cancelArmed}>{armedHint} • Cancel</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.personaGrid}>
        {orderedPersonas.map((p) => (
          <View key={p.id} style={styles.personaCard}>
            <View style={styles.personaTop}>
              <View style={[styles.pAvatar, { backgroundColor: p.avatarBg }]}>
                <Ionicons name="person" size={16} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pName} numberOfLines={1}>
                  {p.displayName}
                </Text>
                <Text style={styles.pRel} numberOfLines={1}>
                  {p.relationLabel}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.callNowBtn}
              onPress={() => onCallNow(p)}
              activeOpacity={0.8}
            >
              <Ionicons name="call" size={13} color="#fff" />
              <Text style={styles.callNowText}>Call Now</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.ringBtn}
              onPress={() => onRingRandom(p)}
              activeOpacity={0.8}
            >
              <Ionicons name="time-outline" size={12} color="#d4d4d8" />
              <Text style={styles.ringText}>Ring 1–10s</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 14,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
    justifyContent: "center",
    alignItems: "center",
  },
  headerDot: {
    position: "absolute",
    top: -2,
    right: -2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#10b981",
  },
  brandTitle: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "700",
  },
  brandMeta: {
    color: "#71717a",
    fontSize: 11,
  },
  liveBanner: {
    backgroundColor: "rgba(6,78,59,0.28)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.4)",
    padding: 14,
    gap: 4,
  },
  liveTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  livePulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#34d399",
  },
  liveTitle: {
    color: "#6ee7b7",
    fontSize: 13,
    fontWeight: "700",
  },
  liveSub: {
    color: "#a1a1aa",
    fontSize: 11,
  },
  tripCode: {
    color: "#34d399",
    fontSize: 10,
    fontFamily: "Courier",
  },
  liveActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  safeBtn: {
    flex: 1,
    backgroundColor: "#059669",
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
  },
  safeBtnText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  mapBtn: {
    backgroundColor: "#18181b",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.35)",
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  mapBtnText: {
    color: "#6ee7b7",
    fontSize: 12,
    fontWeight: "600",
  },
  modeCard: {
    flexDirection: "row",
    gap: 8,
  },
  modePill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#11131a",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 11,
  },
  modePillActive: {
    borderColor: "rgba(16,185,129,0.5)",
    backgroundColor: "rgba(16,185,129,0.08)",
  },
  modePillTitle: {
    color: "#a1a1aa",
    fontSize: 12,
    fontWeight: "700",
  },
  modePillTitleActive: {
    color: "#f4f4f5",
  },
  modePillDesc: {
    color: "#71717a",
    fontSize: 9.5,
  },
  engineCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#11131a",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#27272a",
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 10,
  },
  engineLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  engineIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  engineTitle: {
    color: "#f4f4f5",
    fontSize: 12,
    fontWeight: "600",
  },
  engineSub: {
    color: "#71717a",
    fontSize: 10,
  },
  card: {
    backgroundColor: "#11131a",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 14,
  },
  cardHeadRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  cardTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  cardTitle: {
    color: "#f4f4f5",
    fontSize: 13,
    fontWeight: "600",
  },
  openCalcPill: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  openCalcText: {
    color: "#fb923c",
    fontSize: 11,
    fontWeight: "600",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  switchLabel: {
    color: "#e4e4e7",
    fontSize: 12,
    fontWeight: "500",
  },
  switchHint: {
    color: "#71717a",
    fontSize: 10,
    marginTop: 1,
  },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 2,
  },
  sectionLabel: {
    color: "#a1a1aa",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  cancelArmed: {
    color: "#34d399",
    fontSize: 11,
    fontWeight: "600",
  },
  personaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  personaCard: {
    width: "48%",
    backgroundColor: "#11131a",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 12,
    gap: 8,
  },
  personaTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
  },
  pName: {
    color: "#f4f4f5",
    fontSize: 14,
    fontWeight: "600",
  },
  pRel: {
    color: "#71717a",
    fontSize: 10,
  },
  callNowBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "#059669",
    borderRadius: 11,
    paddingVertical: 9,
  },
  callNowText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
  },
  ringBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: "#18181b",
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#27272a",
    paddingVertical: 7,
  },
  ringText: {
    color: "#d4d4d8",
    fontSize: 11,
    fontWeight: "500",
  },
  postSafeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(109,40,217,0.16)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(167,139,250,0.35)",
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  postSafeTitle: {
    color: "#ede9fe",
    fontSize: 12.5,
    fontWeight: "700",
  },
  postSafeSub: {
    color: "#c4b5fd",
    fontSize: 10.5,
    marginTop: 2,
  },
  postSafeBtns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  postSafeLogBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#7c3aed",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  postSafeLogText: {
    color: "#fff",
    fontSize: 11.5,
    fontWeight: "700",
  },
  postSafeDismissBtn: {
    padding: 4,
  },
  toolsRow: {
    flexDirection: "row",
    gap: 10,
  },
  toolCard: {
    flex: 1,
    backgroundColor: "#11131a",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 12,
    gap: 4,
  },
  toolCardAttached: {
    borderColor: "rgba(16,185,129,0.55)",
    backgroundColor: "rgba(6,78,59,0.18)",
  },
  toolTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  toolIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    justifyContent: "center",
    alignItems: "center",
  },
  attachedBadge: {
    backgroundColor: "rgba(16,185,129,0.2)",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  attachedBadgeText: {
    color: "#6ee7b7",
    fontSize: 9.5,
    fontWeight: "700",
  },
  toolTitle: {
    color: "#f4f4f5",
    fontSize: 12.5,
    fontWeight: "700",
  },
  toolSub: {
    color: "#71717a",
    fontSize: 10,
  },
});
