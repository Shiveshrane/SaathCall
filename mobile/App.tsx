import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import DecoyShortcutModal from "./src/components/DecoyShortcutModal";
import IncidentReportModal from "./src/components/IncidentReportModal";
import RideScanModal from "./src/components/RideScanModal";
import SafeEndPinModal from "./src/components/SafeEndPinModal";
import { createDefaultMobileConfig } from "./src/constants/defaults";
import ActiveCallScreen from "./src/screens/ActiveCallScreen";
import CalculatorDisguiseScreen from "./src/screens/CalculatorDisguiseScreen";
import DecoyCrashScreen from "./src/screens/DecoyCrashScreen";
import FamilyTab from "./src/screens/FamilyTab";
import HomeTab from "./src/screens/HomeTab";
import IncomingCallScreen from "./src/screens/IncomingCallScreen";
import OnboardingScreen from "./src/screens/OnboardingScreen";
import PersonasTab from "./src/screens/PersonasTab";
import {
  attachRideToActiveTrip,
  generateOneTimeTripCode,
  reportPrismTurn,
  startTripTracking,
  stopTripTracking,
} from "./src/services/locationService";
import { isExpoGoRuntime } from "./src/services/voiceEngine";
import {
  isOnboardingComplete,
  loadDeviceConfig,
  markOnboardingComplete,
  saveDeviceConfig,
} from "./src/storage/deviceVault";
import { THEME } from "./src/theme";
import type {
  AppScreen,
  DecoyAppPreset,
  MainTab,
  MobileAppConfig,
  PersonaConfig,
  ScannedRideInfo,
  TelemetryPoint,
  TurnAnalysisPayload,
} from "./src/types";

function parseDecoyDeepLink(
  url: string | null | undefined,
): { preset: DecoyAppPreset; autoTrigger: boolean } | null {
  if (!url) return null;
  const lower = url.toLowerCase();
  if (!lower.includes("saathcall://decoy") && !lower.includes("/decoy")) {
    return null;
  }
  const match = url.match(/[?&]app=([^&]+)/i);
  const raw = match ? decodeURIComponent(match[1]).trim().toLowerCase() : "";
  const preset: DecoyAppPreset =
    raw === "journal" ? "Journal" : raw === "notes" ? "Notes" : "Calculator";
  const autoTrigger = /[?&]auto=1\b/i.test(url);
  return { preset, autoTrigger };
}

export default function App() {
  const [config, setConfig] = useState<MobileAppConfig>(() =>
    createDefaultMobileConfig(),
  );
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<AppScreen>("MAIN_TABS");
  const [activeTab, setActiveTab] = useState<MainTab>("home");
  const [activePersona, setActivePersona] = useState<PersonaConfig>(
    () => createDefaultMobileConfig().personas[0],
  );

  // Live Safety Trip state (strictly null in Bailout mode!)
  const [isCovertSosLive, setIsCovertSosLive] = useState(false);
  const [isPrismEscalated, setIsPrismEscalated] = useState(false);
  const [activeTripCode, setActiveTripCode] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [armedHint, setArmedHint] = useState<string | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);

  // Ephemeral Document AI ride scan (cleared on Safe-End) + Dictate modal
  const [scannedRide, setScannedRide] = useState<ScannedRideInfo | null>(null);
  const [rideScanOpen, setRideScanOpen] = useState(false);
  const [incidentModalOpen, setIncidentModalOpen] = useState(false);
  const [postSafeOffer, setPostSafeOffer] = useState(false);

  // External Home-Screen Decoy Trigger (saathcall://decoy?app=Calculator)
  const [decoyModalOpen, setDecoyModalOpen] = useState(false);
  const [decoyAppName, setDecoyAppName] = useState<DecoyAppPreset>("Calculator");
  const [decoyToastVisible, setDecoyToastVisible] = useState(false);

  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const decoyToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const launchedViaExternalDecoyRef = useRef(false);
  const lastLocRef = useRef<TelemetryPoint | null>(null);
  const activeTripRef = useRef<string | null>(null);
  const scannedRideRef = useRef<ScannedRideInfo | null>(null);
  scannedRideRef.current = scannedRide;
  const lastRandomPersonaIdRef = useRef<string | null>(null);
  const forceSafetyNextCallRef = useRef(false);
  const configRef = useRef(config);
  configRef.current = config;

  useEffect(() => {
    void Promise.all([loadDeviceConfig(), Linking.getInitialURL()]).then(
      ([loaded, initialUrl]) => {
        setConfig(loaded);
        const initial =
          loaded.personas.find((p) => p.id === loaded.defaultPersonaId) ??
          loaded.personas[0];
        setActivePersona(initial);

        // Only enter Decoy Crash if launched via a Home Screen decoy shortcut;
        // opening the normal SaathCall icon opens Onboarding (first install) or Home.
        const decoy = parseDecoyDeepLink(initialUrl);
        if (decoy) {
          launchedViaExternalDecoyRef.current = true;
          setDecoyAppName(decoy.preset);
          if (decoy.autoTrigger) {
            handleDecoyDiagnosticTrigger();
          } else {
            setScreen("DECOY_CRASH");
          }
        } else if (!isOnboardingComplete(loaded)) {
          setScreen("ONBOARDING");
        }
        setReady(true);
      },
    );

    const sub = Linking.addEventListener("url", ({ url }) => {
      const decoy = parseDecoyDeepLink(url);
      if (decoy) {
        launchedViaExternalDecoyRef.current = true;
        setDecoyAppName(decoy.preset);
        if (decoy.autoTrigger) {
          handleDecoyDiagnosticTrigger();
        } else {
          setScreen("DECOY_CRASH");
        }
      }
    });

    return () => {
      sub.remove();
      if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
      if (decoyToastTimerRef.current) clearTimeout(decoyToastTimerRef.current);
    };
  }, []);

  const persistConfig = async (next: MobileAppConfig) => {
    setConfig(next);
    const saved = await saveDeviceConfig(next);
    setConfig(saved);
  };

  const patchConfig = (patch: Partial<MobileAppConfig>) => {
    const next = { ...configRef.current, ...patch };
    setConfig(next);
    void saveDeviceConfig(next);
  };

  const clearRingTimer = () => {
    if (ringTimerRef.current) {
      clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    setArmedHint(null);
  };

  const beginSafetyTripIfNeeded = (
    persona: PersonaConfig,
    reason: string,
    forceSafety = false,
  ) => {
    const cfg = configRef.current;
    if (!forceSafety && cfg.callMode === "bailout") return;
    if (activeTripRef.current) return;

    const tripCode = generateOneTimeTripCode();
    activeTripRef.current = tripCode;
    setActiveTripCode(tripCode);
    setIsCovertSosLive(true);
    setIsPrismEscalated(false);

    void startTripTracking({
      tripCode,
      riderName: cfg.riderName,
      activePersona: persona.id,
      triggerReason: reason,
      contacts: cfg.contacts,
      mockMode: cfg.mockMode,
      rideInfo: scannedRideRef.current,
      onUpdate: (pt) => {
        lastLocRef.current = pt;
      },
      onStatus: setGpsStatus,
      onRemoteSafeEnd: () => {
        activeTripRef.current = null;
        setActiveTripCode(null);
        setIsCovertSosLive(false);
        setIsPrismEscalated(false);
        setScannedRide(null);
        setPostSafeOffer(true);
        setGpsStatus("Confirmed safe by family — GPS stopped.");
      },
    });
  };

  const pickRandomUserPersona = (): PersonaConfig => {
    const all = configRef.current.personas;
    const safetyPool = all.filter((p) => !p.isBailoutPreset);
    const pool = safetyPool.length > 0 ? safetyPool : all;
    const withoutPrev =
      pool.length > 1
        ? pool.filter((p) => p.id !== lastRandomPersonaIdRef.current)
        : pool;
    const chosen =
      withoutPrev[Math.floor(Math.random() * withoutPrev.length)] ?? pool[0];
    lastRandomPersonaIdRef.current = chosen.id;
    return chosen;
  };

  const handleDecoyDiagnosticTrigger = () => {
    clearRingTimer();
    if (decoyToastTimerRef.current) clearTimeout(decoyToastTimerRef.current);

    // Stay completely covert — NEVER show SaathCall Home after Send Diagnostic or after hangup!
    launchedViaExternalDecoyRef.current = true;
    setScreen("DECOY_CLOSED");
    setDecoyToastVisible(true);
    decoyToastTimerRef.current = setTimeout(() => {
      setDecoyToastVisible(false);
    }, 1400);

    const delayMs = 3000 + Math.floor(Math.random() * 7000);
    ringTimerRef.current = setTimeout(() => {
      ringTimerRef.current = null;
      const randomPersona = pickRandomUserPersona();
      forceSafetyNextCallRef.current = true;
      setActivePersona(randomPersona);
      setScreen("INCOMING_CALL");
    }, delayMs);
  };

  const handleDismissDecoy = () => {
    clearRingTimer();
    const wasDecoy = launchedViaExternalDecoyRef.current;
    if (wasDecoy) {
      setDecoyToastVisible(false);
      // Stay on pure black screen so SaathCall UI is NEVER revealed after hanging up!
      setScreen("DECOY_CLOSED");
      if (Platform.OS === "android") {
        launchedViaExternalDecoyRef.current = false;
        BackHandler.exitApp();
      }
      return;
    }
    setScreen("MAIN_TABS");
  };

  const handleCallNow = (persona: PersonaConfig) => {
    clearRingTimer();
    setActivePersona(persona);
    setScreen("ACTIVE_CALL");
    beginSafetyTripIfNeeded(
      persona,
      `Decoy call started (${persona.displayName}) — live GPS active`,
    );
  };

  const handleRingRandom = (persona: PersonaConfig, delaySec?: number) => {
    clearRingTimer();
    setActivePersona(persona);
    const delayMs =
      typeof delaySec === "number"
        ? delaySec * 1000
        : 1000 + Math.floor(Math.random() * 9000);
    setArmedHint(
      typeof delaySec === "number"
        ? `${persona.displayName} will call in ${delaySec >= 60 ? `${Math.round(delaySec / 60)} min` : `${delaySec} sec`}`
        : `${persona.displayName} will call any moment`,
    );
    ringTimerRef.current = setTimeout(() => {
      setArmedHint(null);
      setScreen("INCOMING_CALL");
    }, delayMs);
  };

  const handleConfirmSafeEnd = () => {
    const code = activeTripRef.current;
    activeTripRef.current = null;
    lastLocRef.current = null;
    setActiveTripCode(null);
    setIsCovertSosLive(false);
    setIsPrismEscalated(false);
    setScannedRide(null);
    setPostSafeOffer(true);
    setGpsStatus(null);
    void stopTripTracking({ tripCode: code });
  };

  const handleVoiceTurnAnalyzed = (payload: TurnAnalysisPayload) => {
    if (configRef.current.callMode === "bailout") return;
    const code = activeTripRef.current;
    if (!code) return;
    if (payload.triggered) setIsPrismEscalated(true);
    void reportPrismTurn({
      tripCode: code,
      riderName: configRef.current.riderName,
      contacts: configRef.current.contacts,
      mockMode: configRef.current.mockMode,
      lastLocation: lastLocRef.current,
      payload,
    });
  };

  if (!ready) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.loading}>
          <StatusBar style="light" />
          <ActivityIndicator size="large" color="#E9A23B" />
          <Text style={styles.loadingText}>Opening on-device vault...</Text>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {screen === "ONBOARDING" ? (
        <OnboardingScreen
          config={config}
          onComplete={async (nextCfg) => {
            await persistConfig(nextCfg);
            markOnboardingComplete();
            setScreen("MAIN_TABS");
          }}
        />
      ) : screen === "DECOY_CRASH" ? (
        <DecoyCrashScreen
          appName={decoyAppName}
          onSendDiagnostic={handleDecoyDiagnosticTrigger}
          onDismiss={handleDismissDecoy}
        />
      ) : screen === "DECOY_CLOSED" ? (
        <Pressable
          style={styles.decoyClosed}
          delayLongPress={1500}
          onLongPress={() => {
            clearRingTimer();
            launchedViaExternalDecoyRef.current = false;
            setScreen("MAIN_TABS");
          }}
        >
          <SafeAreaView style={styles.decoyClosedInner}>
            {decoyToastVisible ? (
              <View style={styles.decoyToast}>
                <Text style={styles.decoyToastText}>Diagnostic report sent</Text>
              </View>
            ) : null}
          </SafeAreaView>
        </Pressable>
      ) : screen === "CALCULATOR" ? (
        <CalculatorDisguiseScreen
          failToOpenEnabled={config.failToOpenEnabled}
          safeEndPin={config.safeEndPin}
          isCovertSosLive={isCovertSosLive}
          onTriggerDecoyCall={handleDecoyDiagnosticTrigger}
          onOpenSafeEndPin={() => setPinModalOpen(true)}
          onExitToSetup={() => setScreen("MAIN_TABS")}
        />
      ) : screen === "INCOMING_CALL" ? (
        <IncomingCallScreen
          persona={activePersona}
          onAccept={() => {
            const forceSafety = forceSafetyNextCallRef.current;
            forceSafetyNextCallRef.current = false;
            setScreen("ACTIVE_CALL");
            beginSafetyTripIfNeeded(
              activePersona,
              forceSafety
                ? `Decoy shortcut (${decoyAppName}) → ${activePersona.displayName} call active`
                : `Decoy call picked up (${activePersona.displayName}) — live GPS active`,
              forceSafety,
            );
          }}
          onDecline={() => {
            forceSafetyNextCallRef.current = false;
            handleDismissDecoy();
          }}
        />
      ) : screen === "ACTIVE_CALL" ? (
        <ActiveCallScreen
          riderName={config.riderName}
          persona={activePersona}
          catchphrases={config.catchphrases}
          language={config.preferredLanguage}
          mockMode={config.mockMode}
          callMode={isCovertSosLive ? "safety" : config.callMode}
          isCovertSosLive={isCovertSosLive}
          isPrismEscalated={isPrismEscalated}
          safeEndPin={config.safeEndPin}
          onPinSafeEnd={handleConfirmSafeEnd}
          onVoiceTurnAnalyzed={handleVoiceTurnAnalyzed}
          onEndCall={handleDismissDecoy}
        />
      ) : (
        <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
          <View style={styles.content}>
            {activeTab === "home" && (
              <HomeTab
                config={config}
                isExpoGo={isExpoGoRuntime}
                isCovertSosLive={isCovertSosLive}
                activeTripCode={activeTripCode}
                gpsStatus={gpsStatus}
                armedHint={armedHint}
                scannedRide={scannedRide}
                postSafeOffer={postSafeOffer}
                onUpdateConfig={patchConfig}
                onCallNow={handleCallNow}
                onRingRandom={handleRingRandom}
                onCancelArm={clearRingTimer}
                onOpenDecoySetup={() => setDecoyModalOpen(true)}
                onOpenSafeEndPin={() => setPinModalOpen(true)}
                onOpenRideScan={() => setRideScanOpen(true)}
                onOpenIncidentLog={() => setIncidentModalOpen(true)}
                onDismissPostSafeOffer={() => setPostSafeOffer(false)}
                onOpenVault={() => setActiveTab("family")}
              />
            )}
            {activeTab === "family" && (
              <FamilyTab config={config} onSaveConfig={persistConfig} />
            )}
            {activeTab === "personas" && (
              <PersonasTab
                config={config}
                onSaveConfig={persistConfig}
                onTestCall={handleCallNow}
              />
            )}
          </View>

          <SafeAreaView edges={["bottom"]} style={styles.tabDockWrap} pointerEvents="box-none">
            <View style={styles.tabDock}>
              <TabItem
                icon="shield-outline"
                activeIcon="shield"
                label="Home"
                active={activeTab === "home"}
                onPress={() => setActiveTab("home")}
              />
              <TabItem
                icon="people-outline"
                activeIcon="people"
                label="Vault"
                active={activeTab === "family"}
                onPress={() => setActiveTab("family")}
              />
              <TabItem
                icon="call-outline"
                activeIcon="call"
                label="Callers"
                active={activeTab === "personas"}
                onPress={() => setActiveTab("personas")}
              />
            </View>
          </SafeAreaView>
        </SafeAreaView>
      )}

      <SafeEndPinModal
        visible={pinModalOpen}
        expectedPin={config.safeEndPin}
        onConfirmSafe={handleConfirmSafeEnd}
        onClose={() => setPinModalOpen(false)}
      />

      <RideScanModal
        visible={rideScanOpen}
        mockMode={config.mockMode}
        language={config.preferredLanguage}
        currentRide={scannedRide}
        onAttachRide={(ride) => {
          setScannedRide(ride);
          if (ride && activeTripRef.current) {
            void attachRideToActiveTrip({
              tripCode: activeTripRef.current,
              rideInfo: ride,
            });
          }
        }}
        onClose={() => setRideScanOpen(false)}
      />

      <IncidentReportModal
        visible={incidentModalOpen}
        mockMode={config.mockMode}
        language={config.preferredLanguage}
        onClose={() => setIncidentModalOpen(false)}
      />

      <DecoyShortcutModal
        visible={decoyModalOpen}
        personaCount={
          config.personas.filter((p) => !p.isBailoutPreset).length ||
          config.personas.length
        }
        onPreviewDecoy={(preset) => {
          launchedViaExternalDecoyRef.current = false;
          setDecoyAppName(preset);
          setScreen("DECOY_CRASH");
        }}
        onClose={() => setDecoyModalOpen(false)}
      />
    </SafeAreaProvider>
  );
}

function TabItem({
  icon,
  activeIcon,
  label,
  active,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  activeIcon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.tabItem, active && styles.tabItemActive]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <Ionicons
        name={active ? activeIcon : icon}
        size={19}
        color={active ? THEME.accent : THEME.textMuted}
      />
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: THEME.bg,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  loadingText: {
    color: THEME.textSecondary,
    fontSize: 13,
  },
  decoyClosed: {
    flex: 1,
    backgroundColor: "#000000",
  },
  decoyClosedInner: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    paddingBottom: 72,
  },
  decoyToast: {
    backgroundColor: "#1C1C1E",
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  decoyToastText: {
    color: "#E5E5EA",
    fontSize: 13,
  },
  root: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  content: {
    flex: 1,
  },
  tabDockWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
  tabDock: {
    flexDirection: "row",
    backgroundColor: "#181512",
    borderRadius: THEME.radiusPill,
    borderWidth: 1,
    borderColor: THEME.hairlineStrong,
    padding: 5,
    gap: 4,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  tabItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderRadius: THEME.radiusPill,
  },
  tabItemActive: {
    backgroundColor: THEME.accentSoft,
  },
  tabLabel: {
    color: THEME.textMuted,
    fontSize: 12.5,
    fontWeight: "600",
  },
  tabLabelActive: {
    color: THEME.accent,
  },
});
