import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { API_BASE_URL } from "../constants/defaults";
import type { ScannedRideInfo, SupportedLanguage } from "../types";

type ImagePickerModule = typeof import("expo-image-picker");

function loadImagePicker(): ImagePickerModule | null {
  try {
    // Lazy-require so an older dev binary without ExpoImagePicker still boots cleanly
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo-image-picker") as ImagePickerModule;
  } catch {
    return null;
  }
}

interface RideScanModalProps {
  visible: boolean;
  mockMode: boolean;
  language: SupportedLanguage;
  currentRide: ScannedRideInfo | null;
  onAttachRide: (ride: ScannedRideInfo | null) => void;
  onClose: () => void;
}

export default function RideScanModal({
  visible,
  mockMode,
  language,
  currentRide,
  onAttachRide,
  onClose,
}: RideScanModalProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const uploadScan = async (
    asset: { uri: string; mimeType?: string | null; fileName?: string | null } | null,
    forceMock: boolean,
  ) => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("language", language);
      form.append("mock", forceMock || mockMode ? "true" : "false");

      if (asset && !forceMock && !mockMode) {
        const rawMime = (asset.mimeType || "image/jpeg").toLowerCase();
        const safeMime =
          rawMime.includes("png")
            ? "image/png"
            : rawMime.includes("webp")
              ? "image/webp"
              : "image/jpeg";
        const safeName =
          safeMime === "image/png"
            ? "ride-photo.png"
            : safeMime === "image/webp"
              ? "ride-photo.webp"
              : "ride-photo.jpg";
        form.append("file", {
          uri: asset.uri,
          name: safeName,
          type: safeMime,
        } as unknown as Blob);
      }

      const res = await fetch(`${API_BASE_URL}/api/doc-scan`, {
        method: "POST",
        body: form,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ride?: ScannedRideInfo;
        error?: string;
      };
      if (!res.ok || !data.ride) {
        setError(
          data.error || "Could not extract ride details. Try a clearer photo.",
        );
        return;
      }
      onAttachRide(data.ride);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleCamera = async () => {
    setError(null);
    const ImagePicker = loadImagePicker();
    if (!ImagePicker) {
      setError(
        "Camera module isn't compiled into this iPhone build yet. Press ⌘R in Xcode once to update the app.",
      );
      return;
    }
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError("Camera permission denied. Enable Camera in iPhone Settings.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.75,
    });
    if (result.canceled || !result.assets?.[0]) return;
    await uploadScan(result.assets[0], false);
  };

  const handleGallery = async () => {
    setError(null);
    const ImagePicker = loadImagePicker();
    if (!ImagePicker) {
      setError(
        "Photo library module isn't compiled into this iPhone build yet. Press ⌘R in Xcode once to update the app.",
      );
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("Photo library permission denied.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.[0]) return;
    await uploadScan(result.assets[0], false);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <View style={styles.titleRow}>
                <Ionicons name="car-outline" size={18} color="#38bdf8" />
                <Text style={styles.title}>Scan Ride / Auto Plate</Text>
              </View>
              <Text style={styles.sub}>
                Powered by Sarvam Document AI — zero typing. Photo is discarded
                immediately after extraction.
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color="#a1a1aa" />
            </TouchableOpacity>
          </View>

          <View style={styles.btnGrid}>
            <TouchableOpacity
              style={styles.pickBtn}
              disabled={busy}
              onPress={() => void handleCamera()}
              activeOpacity={0.8}
            >
              <Ionicons name="camera-outline" size={24} color="#38bdf8" />
              <Text style={styles.pickBtnText}>Snap Plate Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.pickBtn}
              disabled={busy}
              onPress={() => void handleGallery()}
              activeOpacity={0.8}
            >
              <Ionicons name="images-outline" size={24} color="#34d399" />
              <Text style={styles.pickBtnText}>Uber / Ola Screenshot</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.sampleBtn}
            disabled={busy}
            onPress={() => void uploadScan(null, true)}
            activeOpacity={0.8}
          >
            <Ionicons name="sparkles" size={14} color="#6ee7b7" />
            <Text style={styles.sampleBtnText}>
              Try Sample Uber Screenshot (0 Credits)
            </Text>
          </TouchableOpacity>

          {busy && (
            <View style={styles.busyBox}>
              <ActivityIndicator size="small" color="#7dd3fc" />
              <Text style={styles.busyText}>
                {mockMode
                  ? "Running Document AI sample..."
                  : "Scanning with Sarvam Document AI..."}
              </Text>
            </View>
          )}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {currentRide && (
            <View style={styles.rideCard}>
              <View style={styles.rideHead}>
                <View style={styles.titleRow}>
                  <Ionicons name="checkmark-circle" size={16} color="#34d399" />
                  <Text style={styles.rideBadge}>Attached to Active Trip</Text>
                </View>
                <Text style={styles.sourceTag}>
                  {currentRide.source === "document-ai"
                    ? "Document AI"
                    : "Sample"}
                </Text>
              </View>

              <Text style={styles.plateText}>
                {currentRide.vehicleNumber}
                {currentRide.vehicleType ? ` • ${currentRide.vehicleType}` : ""}
              </Text>
              {currentRide.driverName &&
                currentRide.driverName !== "Not listed" && (
                  <Text style={styles.detailText}>
                    Driver: {currentRide.driverName}
                  </Text>
                )}
              {currentRide.dropLocation ? (
                <Text style={styles.detailText}>
                  Drop: {currentRide.dropLocation}
                </Text>
              ) : null}

              <View style={styles.rideFoot}>
                <Text style={styles.privacyHint}>Auto-clears on Safe-End</Text>
                <TouchableOpacity onPress={() => onAttachRide(null)}>
                  <Text style={styles.clearText}>Clear</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <Text style={styles.footerNote}>
            {mockMode
              ? "Mock Mode ON (0 credits) — flip Home toggle to Live Sarvam AI to scan real photos."
              : "Live Sarvam Document AI active — original photo is never stored."}
          </Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.78)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#0d1017",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 20,
    paddingBottom: 34,
    gap: 12,
  },
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  title: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "700",
  },
  sub: {
    color: "#a1a1aa",
    fontSize: 11,
    marginTop: 4,
    lineHeight: 16,
  },
  btnGrid: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  pickBtn: {
    flex: 1,
    backgroundColor: "#18181b",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#27272a",
    paddingVertical: 18,
    alignItems: "center",
    gap: 8,
  },
  pickBtnText: {
    color: "#f4f4f5",
    fontSize: 12,
    fontWeight: "600",
  },
  sampleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "rgba(16,185,129,0.12)",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.3)",
    paddingVertical: 11,
  },
  sampleBtnText: {
    color: "#6ee7b7",
    fontSize: 12,
    fontWeight: "600",
  },
  busyBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(14,165,233,0.12)",
    borderRadius: 14,
    paddingVertical: 12,
  },
  busyText: {
    color: "#bae6fd",
    fontSize: 12,
  },
  errorText: {
    color: "#fda4af",
    fontSize: 12,
    backgroundColor: "rgba(225,29,72,0.14)",
    borderRadius: 12,
    padding: 10,
  },
  rideCard: {
    backgroundColor: "rgba(6,78,59,0.22)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.35)",
    padding: 14,
    gap: 6,
  },
  rideHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rideBadge: {
    color: "#6ee7b7",
    fontSize: 12,
    fontWeight: "700",
  },
  sourceTag: {
    color: "#a1a1aa",
    fontSize: 10,
    fontFamily: "Courier",
  },
  plateText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "700",
  },
  detailText: {
    color: "#d4d4d8",
    fontSize: 12,
  },
  rideFoot: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "rgba(16,185,129,0.2)",
    paddingTop: 8,
    marginTop: 4,
  },
  privacyHint: {
    color: "#a1a1aa",
    fontSize: 10,
  },
  clearText: {
    color: "#fda4af",
    fontSize: 12,
    fontWeight: "600",
  },
  footerNote: {
    color: "#71717a",
    fontSize: 10,
    textAlign: "center",
    marginTop: 4,
  },
});
