import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface CalculatorDisguiseScreenProps {
  failToOpenEnabled: boolean;
  safeEndPin: string;
  isCovertSosLive: boolean;
  onTriggerDecoyCall: () => void;
  onOpenSafeEndPin: () => void;
  onExitToSetup: () => void;
}

type FailPhase = "SPLASH" | "FAILED_ONCE" | "RETRYING" | "FAILED_TWICE" | "CANCELLED";

function compute(a: number, b: number, op: string): number {
  let res = b;
  if (op === "+") res = a + b;
  if (op === "-") res = a - b;
  if (op === "×") res = a * b;
  if (op === "÷") res = b === 0 ? 0 : a / b;
  return Math.round(res * 1e6) / 1e6;
}

export default function CalculatorDisguiseScreen({
  failToOpenEnabled,
  safeEndPin,
  isCovertSosLive,
  onTriggerDecoyCall,
  onOpenSafeEndPin,
  onExitToSetup,
}: CalculatorDisguiseScreenProps) {
  const [failPhase, setFailPhase] = useState<FailPhase>("SPLASH");
  const [display, setDisplay] = useState("0");
  const [prevVal, setPrevVal] = useState<number | null>(null);
  const [op, setOp] = useState<string | null>(null);
  const [resetNext, setResetNext] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastEqualsAtRef = useRef(0);

  useEffect(() => {
    if (!failToOpenEnabled) return;
    setFailPhase("SPLASH");
    timerRef.current = setTimeout(() => setFailPhase("FAILED_ONCE"), 260);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [failToOpenEnabled]);

  const handleRetry = () => {
    if (failPhase === "FAILED_ONCE") {
      setFailPhase("RETRYING");
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setFailPhase("FAILED_TWICE"), 340);
    } else if (failPhase === "FAILED_TWICE") {
      onTriggerDecoyCall();
    }
  };

  const handleCancel = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setFailPhase("CANCELLED");
  };

  const handleReopen = () => {
    setFailPhase("SPLASH");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setFailPhase("FAILED_ONCE"), 360);
  };

  const inputDigit = (d: string) => {
    if (resetNext || display === "0") {
      setDisplay(d);
      setResetNext(false);
    } else if (display.length < 12) {
      setDisplay(display + d);
    }
  };

  const chooseOp = (nextOp: string) => {
    const val = parseFloat(display);
    if (prevVal !== null && op && !resetNext) {
      const computed = compute(prevVal, val, op);
      setDisplay(String(computed));
      setPrevVal(computed);
    } else {
      setPrevVal(val);
    }
    setOp(nextOp);
    setResetNext(true);
  };

  const handleEquals = () => {
    const now = Date.now();
    if (display === safeEndPin.trim() || now - lastEqualsAtRef.current < 900) {
      lastEqualsAtRef.current = 0;
      onTriggerDecoyCall();
      return;
    }
    lastEqualsAtRef.current = now;
    if (prevVal !== null && op) {
      const computed = compute(prevVal, parseFloat(display), op);
      setDisplay(String(computed));
      setPrevVal(null);
      setOp(null);
      setResetNext(true);
    }
  };

  const clearAll = () => {
    setDisplay("0");
    setPrevVal(null);
    setOp(null);
    setResetNext(false);
  };

  return (
    <SafeAreaView style={styles.root}>
      {/* Discreet top corner: tiny 6px green dot when tracking is active; long-press left title returns to Setup */}
      <View style={styles.topRow}>
        <TouchableOpacity
          onLongPress={onExitToSetup}
          delayLongPress={1500}
          activeOpacity={1}
          style={styles.brandTouch}
        >
          <Ionicons name="calculator-outline" size={16} color="#fb923c" />
          <Text style={styles.brandLabel}>Calculator</Text>
        </TouchableOpacity>

        {isCovertSosLive ? (
          <TouchableOpacity
            onPress={onOpenSafeEndPin}
            hitSlop={16}
            style={styles.dotHit}
          >
            <View style={styles.covertDot} />
          </TouchableOpacity>
        ) : (
          <View style={styles.dotHit} />
        )}
      </View>

      {failToOpenEnabled ? (
        <View style={styles.centerBox}>
          {failPhase === "SPLASH" || failPhase === "RETRYING" ? (
            <View style={styles.splash}>
              <View style={styles.calcIconBox}>
                <Ionicons name="calculator" size={34} color="#fb923c" />
              </View>
              <View style={styles.rowCenter}>
                <ActivityIndicator size="small" color="#a1a1aa" />
                <Text style={styles.splashText}>
                  {failPhase === "RETRYING"
                    ? "Retrying Calculator..."
                    : "Starting Calculator..."}
                </Text>
              </View>
            </View>
          ) : failPhase === "CANCELLED" ? (
            <View style={styles.dialogCard}>
              <Text style={styles.dialogTitle}>Calculator closed</Text>
              <Text style={styles.dialogBody}>No actions started.</Text>
              <View style={styles.cancelBtns}>
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={handleReopen}
                >
                  <Text style={styles.secondaryBtnText}>Open Again</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={onExitToSetup}
                >
                  <Text style={styles.secondaryBtnText}>Back</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.dialogCard}>
              <View style={styles.dialogHead}>
                <View style={styles.errIconWrap}>
                  <Ionicons name="alert-circle-outline" size={22} color="#d4d4d8" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dialogTitle}>
                    {failPhase === "FAILED_ONCE"
                      ? "Calculator failed to open"
                      : "Calculator still isn't responding"}
                  </Text>
                  <Text style={styles.errCode}>ERR_CALC_INIT_04</Text>
                </View>
              </View>
              <Text style={styles.dialogBody}>
                {failPhase === "FAILED_ONCE"
                  ? "The app could not load its local cache. Please retry or cancel to close."
                  : "Initialization timed out again. Tap Retry to force-start or Cancel to exit."}
              </Text>
              <View style={styles.dialogActions}>
                <TouchableOpacity
                  style={styles.dialogGhostBtn}
                  onPress={handleCancel}
                >
                  <Text style={styles.dialogGhostText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dialogRetryBtn}
                  onPress={handleRetry}
                >
                  <Text style={styles.dialogRetryText}>Retry</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      ) : (
        <View style={styles.calcWrap}>
          <View style={styles.displayArea}>
            <Text style={styles.historyText}>
              {prevVal !== null && op ? `${prevVal} ${op}` : " "}
            </Text>
            <Text style={styles.displayText} numberOfLines={1} adjustsFontSizeToFit>
              {display}
            </Text>
          </View>

          <View style={styles.calcGrid}>
            <CalcRow>
              <CalcKey
                label="AC"
                tone="muted"
                onPress={clearAll}
                onLongPress={onExitToSetup}
              />
              <CalcKey
                label="⌫"
                tone="muted"
                onPress={() =>
                  setDisplay((d) => (d.length <= 1 ? "0" : d.slice(0, -1)))
                }
              />
              <CalcKey
                label="%"
                tone="muted"
                onPress={() => setDisplay(String(parseFloat(display) / 100))}
              />
              <CalcKey label="÷" tone="op" onPress={() => chooseOp("÷")} />
            </CalcRow>
            <CalcRow>
              <CalcKey label="7" onPress={() => inputDigit("7")} />
              <CalcKey label="8" onPress={() => inputDigit("8")} />
              <CalcKey label="9" onPress={() => inputDigit("9")} />
              <CalcKey label="×" tone="op" onPress={() => chooseOp("×")} />
            </CalcRow>
            <CalcRow>
              <CalcKey label="4" onPress={() => inputDigit("4")} />
              <CalcKey label="5" onPress={() => inputDigit("5")} />
              <CalcKey label="6" onPress={() => inputDigit("6")} />
              <CalcKey label="−" tone="op" onPress={() => chooseOp("-")} />
            </CalcRow>
            <CalcRow>
              <CalcKey label="1" onPress={() => inputDigit("1")} />
              <CalcKey label="2" onPress={() => inputDigit("2")} />
              <CalcKey label="3" onPress={() => inputDigit("3")} />
              <CalcKey label="+" tone="op" onPress={() => chooseOp("+")} />
            </CalcRow>
            <CalcRow>
              <CalcKey label="0" wide onPress={() => inputDigit("0")} />
              <CalcKey
                label="."
                onPress={() => {
                  if (!display.includes(".")) setDisplay(display + ".");
                }}
              />
              <CalcKey label="=" tone="eq" onPress={handleEquals} />
            </CalcRow>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

function CalcRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.calcRow}>{children}</View>;
}

function CalcKey({
  label,
  tone = "num",
  wide = false,
  onPress,
  onLongPress,
}: {
  label: string;
  tone?: "num" | "muted" | "op" | "eq";
  wide?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const bg =
    tone === "eq"
      ? "#f97316"
      : tone === "op"
        ? "rgba(249,115,22,0.22)"
        : tone === "muted"
          ? "#27272a"
          : "#18181b";
  const color = tone === "op" ? "#fdba74" : "#f4f4f5";
  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={1500}
      activeOpacity={0.75}
      style={[
        styles.calcKey,
        { backgroundColor: bg, flex: wide ? 2.15 : 1 },
      ]}
    >
      <Text style={[styles.calcKeyText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#0d0f14",
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  brandTouch: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  brandLabel: {
    color: "#71717a",
    fontSize: 12,
    fontWeight: "500",
  },
  dotHit: {
    width: 24,
    height: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  covertDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(16,185,129,0.75)",
  },
  centerBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  splash: {
    alignItems: "center",
    gap: 16,
  },
  calcIconBox: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: "#18181b",
    justifyContent: "center",
    alignItems: "center",
  },
  rowCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  splashText: {
    color: "#a1a1aa",
    fontSize: 13,
  },
  dialogCard: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: "#1e2128",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 22,
  },
  dialogHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  errIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#27272a",
    justifyContent: "center",
    alignItems: "center",
  },
  dialogTitle: {
    color: "#f4f4f5",
    fontSize: 16,
    fontWeight: "600",
  },
  errCode: {
    color: "#71717a",
    fontSize: 10,
    marginTop: 2,
  },
  dialogBody: {
    color: "#d4d4d8",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 14,
  },
  dialogActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 22,
  },
  dialogGhostBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  dialogGhostText: {
    color: "#d4d4d8",
    fontSize: 14,
    fontWeight: "500",
  },
  dialogRetryBtn: {
    backgroundColor: "rgba(14,165,233,0.22)",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  dialogRetryText: {
    color: "#7dd3fc",
    fontSize: 14,
    fontWeight: "600",
  },
  cancelBtns: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  secondaryBtn: {
    flex: 1,
    backgroundColor: "#27272a",
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
  },
  secondaryBtnText: {
    color: "#e4e4e7",
    fontSize: 12,
    fontWeight: "600",
  },
  calcWrap: {
    flex: 1,
    justifyContent: "flex-end",
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  displayArea: {
    alignItems: "flex-end",
    paddingHorizontal: 8,
    marginBottom: 24,
  },
  historyText: {
    color: "#71717a",
    fontSize: 15,
    marginBottom: 4,
  },
  displayText: {
    color: "#ffffff",
    fontSize: 56,
    fontWeight: "300",
  },
  calcGrid: {
    gap: 12,
  },
  calcRow: {
    flexDirection: "row",
    gap: 12,
  },
  calcKey: {
    height: 68,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  calcKeyText: {
    fontSize: 22,
    fontWeight: "500",
  },
});
