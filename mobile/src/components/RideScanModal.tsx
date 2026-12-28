import { Ionicons } from "@expo/vector-icons";
import { File } from "expo-file-system";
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
import { THEME } from "../theme";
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
    asset: {
      uri: string;
      base64?: string | null;
      mimeType?: string | null;
      fileName?: string | null;
    } | null,
    forceMock: boolean,
  ) => {
    setBusy(true);
    setError(null);
    try {
      const useMock = forceMock || mockMode;
      let imageBase64: string | undefined;
      let safeMime = "image/jpeg";
      let safeName = "ride-photo.jpg";

      if (asset && !useMock) {
        const rawMime = (asset.mimeType || "image/jpeg").toLowerCase();
        safeMime = rawMime.includes("png")
          ? "image/png"
          : rawMime.includes("webp")
            ? "image/webp"
            : "image/jpeg";
        safeName =
          safeMime === "image/png"
            ? "ride-photo.png"
            : safeMime === "image/webp"
              ? "ride-photo.webp"
              : "ride-photo.jpg";

        imageBase64 = asset.base64 || undefined;
        if (!imageBase64 && asset.uri) {
          const localFile = new File(asset.uri);
          imageBase64 = await localFile.base64();
        }
      }

      const res = await fetch(`${API_BASE_URL}/api/doc-scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language,
          mock: useMock,
          ...(imageBase64
            ? { imageBase64, mimeType: safeMime, filename: safeName }
            : {}),
        }),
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
      quality: 0.55,
      base64: true,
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
      quality: 0.6,
      base64: true,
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
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <View style={styles.titleRow}>
                <Ionicons name="car-outline" size={18} color="#A9BED1" />
                <Text style={styles.title}>Scan Ride / Auto Plate</Text>
              </View>
              <Text style={styles.sub}>
                Powered by Sarvam Document AI — zero typing. Photo is discarded
                immediately after extraction.
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color="#ABA396" />
            </TouchableOpacity>
          </View>

          <View style={styles.btnGrid}>
            <TouchableOpacity
              style={styles.pickBtn}
              disabled={busy}
              onPress={() => void handleCamera()}
              activeOpacity={0.8}
            >
              <Ionicons name="camera-outline" size={24} color="#A9BED1" />
              <Text style={styles.pickBtnText}>Snap Plate Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.pickBtn}
              disabled={busy}
              onPress={() => void handleGallery()}
              activeOpacity={0.8}
            >
              <Ionicons name="images-outline" size={24} color="#E9A23B" />
              <Text style={styles.pickBtnText}>Uber / Ola Screenshot</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.sampleBtn}
            disabled={busy}
            onPress={() => void uploadScan(null, true)}
            activeOpacity={0.8}
          >
            <Ionicons name="sparkles" size={14} color="#E9A23B" />
            <Text style={styles.sampleBtnText}>
              Try Sample Uber Screenshot (0 Credits)
            </Text>
          </TouchableOpacity>

          {busy && (
            <View style={styles.busyBox}>
              <ActivityIndicator size="small" color="#A9BED1" />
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
                  <Ionicons name="checkmark-circle" size={16} color="#E9A23B" />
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
              {currentRide.vehicleDescription ? (
                <Text style={styles.detailText}>
                  {currentRide.vehicleDescription}
                </Text>
              ) : null}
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
    backgroundColor: "rgba(3,4,7,0.82)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: THEME.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: THEME.hairlineStrong,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 36,
    gap: 14,
  },
  handle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.18)",
    marginBottom: 4,
  },
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  title: {
    color: THEME.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  sub: {
    color: THEME.textSecondary,
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  btnGrid: {
    flexDirection: "row",
    gap: 12,
    marginTop: 4,
  },
  pickBtn: {
    flex: 1,
    backgroundColor: THEME.surfaceGlassStrong,
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.hairline,
    paddingVertical: 20,
    alignItems: "center",
    gap: 9,
  },
  pickBtnText: {
    color: THEME.textPrimary,
    fontSize: 12.5,
    fontWeight: "600",
  },
  sampleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: THEME.accentSoft,
    borderRadius: THEME.radiusPill,
    borderWidth: 1,
    borderColor: THEME.accentBorder,
    paddingVertical: 12,
  },
  sampleBtnText: {
    color: THEME.accent,
    fontSize: 12.5,
    fontWeight: "600",
  },
  busyBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: THEME.mistSoft,
    borderRadius: THEME.radiusPill,
    paddingVertical: 12,
  },
  busyText: {
    color: "#C9D6E2",
    fontSize: 12.5,
  },
  errorText: {
    color: "#EBA3A3",
    fontSize: 12,
    backgroundColor: THEME.roseSoft,
    borderRadius: THEME.radiusMd,
    padding: 12,
  },
  rideCard: {
    backgroundColor: "rgba(233,162,59,0.10)",
    borderRadius: THEME.radiusLg,
    borderWidth: 1,
    borderColor: THEME.accentBorder,
    padding: 16,
    gap: 6,
  },
  rideHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rideBadge: {
    color: THEME.accent,
    fontSize: 12.5,
    fontWeight: "700",
  },
  sourceTag: {
    color: THEME.textSecondary,
    fontSize: 10.5,
    fontFamily: "Courier",
  },
  plateText: {
    color: THEME.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  detailText: {
    color: "#D6CEC0",
    fontSize: 12.5,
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
    color: "#ABA396",
    fontSize: 10,
  },
  clearText: {
    color: "#EBA3A3",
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
