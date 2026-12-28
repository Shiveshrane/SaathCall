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
import { FONTS, THEME } from "../theme";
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
  onRingRandom: (persona: PersonaConfig, delaySec?: number) => void;
  onCancelArm: () => void;
  onOpenCalculator: () => void;
  onOpenSafeEndPin: () => void;
  onOpenRideScan: () => void;
  onOpenIncidentLog: () => void;
  onDismissPostSafeOffer: () => void;
  onOpenVault: () => void;
}

const RING_OPTIONS: { label: string; sec?: number }[] = [
  { label: "10 sec", sec: 10 },
  { label: "30 sec", sec: 30 },
  { label: "1 min", sec: 60 },
  { label: "Surprise", sec: undefined },
];

function initialsOf(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || "")
      .join("") || "?"
  );
}

function greetingFor(date: Date): string {
  const h = date.getHours();
  if (h < 5) return "Late night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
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
  onOpenVault,
}: HomeTabProps) {
  const isBailout = config.callMode === "bailout";
  const modeColor = isBailout ? THEME.mist : THEME.accent;
  const modeInk = isBailout ? THEME.mistInk : THEME.accentInk;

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

  useEffect(() => {
    if (orderedPersonas[0]?.id) setSelectedId(orderedPersonas[0].id);
  }, [isBailout, orderedPersonas]);

  const selected =
    orderedPersonas.find((p) => p.id === selectedId) ?? orderedPersonas[0];

  // Safety readiness — the things that actually make SaathCall work
  const linkedCount = config.contacts.filter((c) =>
    Boolean(c.telegramChatId?.trim()),
  ).length;
  const setupTasks = [
    {
      done: linkedCount > 0,
      label: "Link a family member on Telegram",
    },
    {
      done: config.safeEndPin.trim() !== "2580",
      label: "Set your own Safe-End PIN",
    },
    {
      done: config.catchphrases.length >= 2,
      label: "Add at least 2 secret catchphrases",
    },
  ];
  const remaining = setupTasks.filter((t) => !t.done);

  const firstName = config.riderName.trim().split(/\s+/)[0] || "there";

  const statusLine =
    remaining.length === 0
      ? `Protected · ${linkedCount} on Telegram`
      : `${remaining.length} setup step${remaining.length > 1 ? "s" : ""} left`;

  const openMap = () => {
    if (!activeTripCode) return;
    void Linking.openURL(`${API_BASE_URL}/family/${activeTripCode}`);
  };

  const switchMode = (mode: CallSafetyMode) => {
    if (mode === config.callMode) return;
    void Haptics.selectionAsync();
    onUpdateConfig({ callMode: mode });
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
    >
      {/* Greeting header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.greetingSmall}>{greetingFor(new Date())},</Text>
          <Text style={styles.greetingName}>{firstName}</Text>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor:
                    remaining.length === 0 ? THEME.sage : THEME.accent,
                },
              ]}
            />
            <Text style={styles.statusText}>{statusLine}</Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={onOpenCalculator}
          activeOpacity={0.75}
          accessibilityLabel="Open calculator disguise"
        >
          <Ionicons
            name="calculator-outline"
            size={19}
            color={THEME.textPrimary}
          />
        </TouchableOpacity>
      </View>

      {/* Live trip */}
      {isCovertSosLive && activeTripCode && (
        <View style={styles.liveCard}>
          <View style={styles.rowBetween}>
            <View style={styles.row}>
              <View style={styles.liveDot} />
              <Text style={styles.liveTitle}>Sharing your trip</Text>
            </View>
            <TouchableOpacity onPress={openMap} hitSlop={8}>
              <Text style={styles.liveLink}>View map</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.liveMeta} numberOfLines={1}>
            {gpsStatus || "Family can see your live location"}
          </Text>
          <TouchableOpacity
            style={styles.liveBtn}
            onPress={onOpenSafeEndPin}
            activeOpacity={0.85}
          >
            <Ionicons name="checkmark-circle" size={17} color={THEME.accentInk} />
            <Text style={styles.liveBtnText}>I&apos;m safe now</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* After safe-end */}
      {postSafeOffer && !isCovertSosLive && (
        <View style={styles.noteCard}>
          <View style={styles.noteIcon}>
            <Ionicons name="heart" size={15} color={THEME.sage} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.noteTitle}>Glad you&apos;re home safe</Text>
            <Text style={styles.noteSub}>
              Save a private voice note of what happened?
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              onDismissPostSafeOffer();
              onOpenIncidentLog();
            }}
            style={styles.noteBtn}
          >
            <Text style={styles.noteBtnText}>Record</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onDismissPostSafeOffer} hitSlop={10}>
            <Ionicons name="close" size={17} color={THEME.textMuted} />
          </TouchableOpacity>
        </View>
      )}

      {/* Call studio */}
      {selected && (
        <View style={styles.studio}>
          <View
            style={[styles.glow, { backgroundColor: modeColor }]}
            pointerEvents="none"
          />

          {/* Mode tabs */}
          <View style={styles.modeTabs}>
            {(
              [
                { id: "safety", label: "Safety" },
                { id: "bailout", label: "Bailout" },
              ] as { id: CallSafetyMode; label: string }[]
            ).map((m) => {
              const active = config.callMode === m.id;
              return (
                <TouchableOpacity
                  key={m.id}
                  onPress={() => switchMode(m.id)}
                  style={[styles.modeTab, active && styles.modeTabActive]}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.modeTabText,
                      active && { color: THEME.textPrimary },
                    ]}
                  >
                    {m.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.modeHint}>
            {isBailout
              ? "A believable excuse to leave. No location is shared."
              : "A real-sounding call. Family quietly gets your live trip."}
          </Text>

          {/* Selected caller */}
          <View style={styles.callerHero}>
            <View style={[styles.heroRing, { borderColor: modeColor }]}>
              <View
                style={[styles.heroAvatar, { backgroundColor: selected.avatarBg }]}
              >
                <Text style={styles.heroInitials}>
                  {initialsOf(selected.displayName)}
                </Text>
              </View>
            </View>
            <Text style={styles.heroName}>{selected.displayName}</Text>
            <Text style={styles.heroMeta}>
              {selected.relationLabel} · {selected.phoneDisplay}
            </Text>
          </View>

          {/* Caller switcher */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.switcher}
          >
            {orderedPersonas.map((p) => {
              const active = p.id === selected.id;
              return (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setSelectedId(p.id);
                  }}
                  style={[
                    styles.switchChip,
                    active && {
                      backgroundColor: THEME.surfaceGlassStrong,
                      borderColor: THEME.hairlineStrong,
                    },
                  ]}
                  activeOpacity={0.8}
                >
                  <View
                    style={[styles.switchAvatar, { backgroundColor: p.avatarBg }]}
                  >
                    <Text style={styles.switchInitials}>
                      {initialsOf(p.displayName)}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.switchName,
                      active && { color: THEME.textPrimary },
                    ]}
                  >
                    {p.displayName}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Primary action */}
          <TouchableOpacity
            style={[styles.callBtn, { backgroundColor: modeColor }]}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              onCallNow(selected);
            }}
            activeOpacity={0.88}
          >
            <Ionicons name="call" size={19} color={modeInk} />
            <Text style={[styles.callBtnText, { color: modeInk }]}>
              Call now
            </Text>
          </TouchableOpacity>

          {/* Scheduled ring */}
          {armedHint ? (
            <TouchableOpacity
              style={styles.armed}
              onPress={onCancelArm}
              activeOpacity={0.8}
            >
              <Ionicons name="timer-outline" size={16} color={modeColor} />
              <Text style={styles.armedText}>{armedHint}</Text>
              <Text style={styles.armedCancel}>Cancel</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.ringBlock}>
              <Text style={styles.ringLabel}>Or have them call you in</Text>
              <View style={styles.ringRow}>
                {RING_OPTIONS.map((o) => (
                  <TouchableOpacity
                    key={o.label}
                    style={styles.ringChip}
                    onPress={() => {
                      void Haptics.impactAsync(
                        Haptics.ImpactFeedbackStyle.Light,
                      );
                      onRingRandom(selected, o.sec);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.ringChipText}>{o.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </View>
      )}

      {/* Setup checklist (only while incomplete) */}
      {remaining.length > 0 && (
        <TouchableOpacity
          style={styles.setupCard}
          onPress={onOpenVault}
          activeOpacity={0.85}
        >
          <View style={styles.rowBetween}>
            <Text style={styles.setupTitle}>Finish setting up</Text>
            <Text style={styles.setupCount}>
              {setupTasks.length - remaining.length}/{setupTasks.length}
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${((setupTasks.length - remaining.length) / setupTasks.length) * 100}%`,
                },
              ]}
            />
          </View>
          {setupTasks.map((t) => (
            <View key={t.label} style={styles.setupItem}>
              <Ionicons
                name={t.done ? "checkmark-circle" : "ellipse-outline"}
                size={17}
                color={t.done ? THEME.sage : THEME.textMuted}
              />
              <Text
                style={[
                  styles.setupItemText,
                  t.done && styles.setupItemDone,
                ]}
              >
                {t.label}
              </Text>
            </View>
          ))}
        </TouchableOpacity>
      )}

      {/* Tools */}
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Tools</Text>
      </View>
      <View style={styles.toolsRow}>
        <TouchableOpacity
          style={[styles.toolCard, scannedRide && styles.toolCardOn]}
          onPress={onOpenRideScan}
          activeOpacity={0.85}
        >
          <View
            style={[
              styles.toolIcon,
              { backgroundColor: scannedRide ? THEME.sageSoft : THEME.accentSoft },
            ]}
          >
            <Ionicons
              name={scannedRide ? "checkmark" : "scan-outline"}
              size={18}
              color={scannedRide ? THEME.sage : THEME.accent}
            />
          </View>
          <Text style={styles.toolTitle} numberOfLines={1}>
            {scannedRide ? scannedRide.vehicleNumber : "Scan your ride"}
          </Text>
          <Text style={styles.toolSub} numberOfLines={2}>
            {scannedRide
              ? `${scannedRide.driverName || "Driver"} · shared with family on your next call`
              : "Snap the plate or an Uber/Ola screenshot"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolCard}
          onPress={onOpenIncidentLog}
          activeOpacity={0.85}
        >
          <View style={[styles.toolIcon, { backgroundColor: THEME.mistSoft }]}>
            <Ionicons name="mic-outline" size={18} color={THEME.mist} />
          </View>
          <Text style={styles.toolTitle} numberOfLines={1}>
            Voice report
          </Text>
          <Text style={styles.toolSub} numberOfLines={2}>
            Speak what happened. Saved only on this phone.
          </Text>
        </TouchableOpacity>
      </View>

      {/* Preferences */}
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Preferences</Text>
      </View>
      <View style={styles.group}>
        <View style={styles.groupRow}>
          <View style={[styles.rowIcon, { backgroundColor: THEME.claySoft }]}>
            <Ionicons name="sparkles-outline" size={15} color={THEME.clay} />
          </View>
          <View style={styles.groupText}>
            <Text style={styles.groupTitle}>Live Sarvam AI voice</Text>
            <Text style={styles.groupSub}>
              {config.mockMode
                ? "Off · demo voice, uses no credits"
                : isExpoGo
                  ? "On · Expo Go clip mode"
                  : "On · real-time voice agent"}
            </Text>
          </View>
          <Switch
            value={!config.mockMode}
            onValueChange={(live) => onUpdateConfig({ mockMode: !live })}
            trackColor={{ false: THEME.switchOff, true: THEME.clay }}
            thumbColor="#fff"
          />
        </View>
        <View style={styles.divider} />
        <View style={styles.groupRow}>
          <View style={[styles.rowIcon, { backgroundColor: THEME.accentSoft }]}>
            <Ionicons name="calculator-outline" size={15} color={THEME.accent} />
          </View>
          <View style={styles.groupText}>
            <Text style={styles.groupTitle}>Open as Calculator</Text>
            <Text style={styles.groupSub}>Long-press AC to come back here</Text>
          </View>
          <Switch
            value={config.launchAsCalculator}
            onValueChange={(v) => onUpdateConfig({ launchAsCalculator: v })}
            trackColor={{ false: THEME.switchOff, true: THEME.accent }}
            thumbColor="#fff"
          />
        </View>
        <View style={styles.divider} />
        <View style={styles.groupRow}>
          <View style={[styles.rowIcon, { backgroundColor: THEME.mistSoft }]}>
            <Ionicons name="refresh-outline" size={15} color={THEME.mist} />
          </View>
          <View style={styles.groupText}>
            <Text style={styles.groupTitle}>Fake &quot;Retry&quot; screen</Text>
            <Text style={styles.groupSub}>Tap Retry twice to get a call</Text>
          </View>
          <Switch
            value={config.failToOpenEnabled}
            onValueChange={(v) => onUpdateConfig({ failToOpenEnabled: v })}
            trackColor={{ false: THEME.switchOff, true: THEME.mist }}
            thumbColor="#fff"
          />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 116,
    gap: 18,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  header: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  greetingSmall: { color: THEME.textSecondary, fontSize: 15 },
  greetingName: {
    color: THEME.textPrimary,
    fontFamily: FONTS.display,
    fontSize: 34,
    marginTop: 1,
    letterSpacing: -0.4,
  },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 6 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { color: THEME.textSecondary, fontSize: 12.5 },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: THEME.surfaceGlassStrong,
    borderWidth: 1,
    borderColor: THEME.hairline,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 4,
  },

  liveCard: {
    backgroundColor: THEME.accentSoft,
    borderColor: THEME.accentBorder,
    borderWidth: 1,
    borderRadius: THEME.radiusLg,
    padding: 16,
    gap: 8,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: THEME.accent },
  liveTitle: { color: THEME.textPrimary, fontSize: 15, fontWeight: "600" },
  liveLink: { color: THEME.accent, fontSize: 13, fontWeight: "600" },
  liveMeta: { color: THEME.textSecondary, fontSize: 12.5 },
  liveBtn: {
    marginTop: 4,
    height: 46,
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.accent,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  liveBtnText: { color: THEME.accentInk, fontSize: 14.5, fontWeight: "700" },

  noteCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: THEME.sageSoft,
    borderColor: THEME.sageBorder,
    borderWidth: 1,
    borderRadius: THEME.radiusMd,
    padding: 13,
  },
  noteIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(157,192,163,0.16)",
    justifyContent: "center",
    alignItems: "center",
  },
  noteTitle: { color: THEME.textPrimary, fontSize: 13.5, fontWeight: "600" },
  noteSub: { color: THEME.textSecondary, fontSize: 12, marginTop: 1 },
  noteBtn: {
    backgroundColor: THEME.sage,
    borderRadius: THEME.radiusPill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  noteBtnText: { color: "#132016", fontSize: 12.5, fontWeight: "700" },

  studio: {
    backgroundColor: THEME.surface,
    borderRadius: THEME.radiusXl,
    borderWidth: 1,
    borderColor: THEME.hairline,
    padding: 18,
    gap: 16,
    overflow: "hidden",
  },
  glow: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    top: -150,
    alignSelf: "center",
    opacity: 0.09,
  },
  modeTabs: {
    flexDirection: "row",
    alignSelf: "center",
    backgroundColor: THEME.surfaceGlass,
    borderRadius: THEME.radiusPill,
    borderWidth: 1,
    borderColor: THEME.hairline,
    padding: 3,
  },
  modeTab: {
    paddingHorizontal: 22,
    paddingVertical: 8,
    borderRadius: THEME.radiusPill,
  },
  modeTabActive: { backgroundColor: THEME.surfaceElevated },
  modeTabText: { color: THEME.textMuted, fontSize: 13.5, fontWeight: "600" },
  modeHint: {
    color: THEME.textSecondary,
    fontSize: 12.5,
    textAlign: "center",
    marginTop: -6,
    paddingHorizontal: 12,
    lineHeight: 18,
  },

  callerHero: { alignItems: "center", gap: 4, marginTop: 2 },
  heroRing: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 2,
    padding: 5,
    justifyContent: "center",
    alignItems: "center",
  },
  heroAvatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    justifyContent: "center",
    alignItems: "center",
  },
  heroInitials: {
    color: "#fff",
    fontSize: 30,
    fontFamily: FONTS.display,
  },
  heroName: {
    color: THEME.textPrimary,
    fontFamily: FONTS.display,
    fontSize: 28,
    marginTop: 10,
  },
  heroMeta: { color: THEME.textSecondary, fontSize: 13 },

  switcher: { gap: 8, paddingHorizontal: 2 },
  switchChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingLeft: 4,
    paddingRight: 12,
    paddingVertical: 4,
    borderRadius: THEME.radiusPill,
    borderWidth: 1,
    borderColor: "transparent",
  },
  switchAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  switchInitials: { color: "#fff", fontSize: 11, fontWeight: "700" },
  switchName: { color: THEME.textMuted, fontSize: 13, fontWeight: "500" },

  callBtn: {
    height: 58,
    borderRadius: THEME.radiusPill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },
  callBtnText: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },

  ringBlock: { gap: 9 },
  ringLabel: {
    color: THEME.textMuted,
    fontSize: 12,
    textAlign: "center",
  },
  ringRow: { flexDirection: "row", gap: 8 },
  ringChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.surfaceGlass,
    borderWidth: 1,
    borderColor: THEME.hairline,
  },
  ringChipText: { color: THEME.textPrimary, fontSize: 12.5, fontWeight: "500" },
  armed: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    height: 46,
    borderRadius: THEME.radiusPill,
    backgroundColor: THEME.surfaceGlassStrong,
    borderWidth: 1,
    borderColor: THEME.hairlineStrong,
  },
  armedText: { flex: 1, color: THEME.textPrimary, fontSize: 13.5 },
  armedCancel: { color: THEME.textSecondary, fontSize: 13, fontWeight: "600" },

  setupCard: {
    backgroundColor: THEME.surface,
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.hairline,
    padding: 16,
    gap: 10,
  },
  setupTitle: { color: THEME.textPrimary, fontSize: 15, fontWeight: "600" },
  setupCount: { color: THEME.accent, fontSize: 13, fontWeight: "600" },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: THEME.surfaceGlassStrong,
    overflow: "hidden",
  },
  progressFill: { height: 4, borderRadius: 2, backgroundColor: THEME.accent },
  setupItem: { flexDirection: "row", alignItems: "center", gap: 10 },
  setupItemText: { color: THEME.textPrimary, fontSize: 13.5 },
  setupItemDone: {
    color: THEME.textMuted,
    textDecorationLine: "line-through",
  },

  sectionHead: { marginBottom: -8, paddingHorizontal: 4 },
  sectionTitle: {
    color: THEME.textPrimary,
    fontFamily: FONTS.display,
    fontSize: 20,
  },
  toolsRow: { flexDirection: "row", gap: 12 },
  toolCard: {
    flex: 1,
    backgroundColor: THEME.surface,
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.hairline,
    padding: 15,
    gap: 6,
  },
  toolCardOn: { borderColor: THEME.sageBorder },
  toolIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
  },
  toolTitle: { color: THEME.textPrimary, fontSize: 14.5, fontWeight: "600" },
  toolSub: { color: THEME.textMuted, fontSize: 12, lineHeight: 16 },

  group: {
    backgroundColor: THEME.surface,
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.hairline,
    overflow: "hidden",
  },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  groupText: { flex: 1, gap: 1 },
  groupTitle: { color: THEME.textPrimary, fontSize: 14.5, fontWeight: "500" },
  groupSub: { color: THEME.textMuted, fontSize: 12 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: THEME.hairline,
    marginLeft: 58,
  },
});
