import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { OutlineButton, palette, Pill, PrimaryButton } from "@/components/kijani-ui";
import { ScreenContainer } from "@/components/screen-container";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";

type ProofImage = {
  uri: string;
  base64: string;
};

export default function VerifyCollection() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const pickupId = Number(id);
  const { user, isAuthenticated } = useAuth();
  const [proof, setProof] = useState<ProofImage | null>(null);
  const [weight, setWeight] = useState("");
  const [error, setError] = useState("");

  const detail = trpc.pickups.detail.useQuery(
    { pickupId },
    { enabled: isAuthenticated && Number.isFinite(pickupId) },
  );
  const verify = trpc.pickups.verifyCollection.useMutation({
    onSuccess: () => router.replace(`/pickup/${pickupId}` as never),
    onError: (mutationError) => setError(mutationError.message),
  });

  const pickup = detail.data;
  const measuredWeightKg = Number(weight);
  const estimatedValue = pickup && Number.isFinite(measuredWeightKg) && measuredWeightKg > 0
    ? Math.round((measuredWeightKg / pickup.estimatedWeightKg) * pickup.estimatedValueKes * 100) / 100
    : 0;
  const canVerify = Boolean(proof) && Number.isFinite(measuredWeightKg) && measuredWeightKg > 0 && measuredWeightKg <= 1000;
  const isOperator = user?.role === "collector" || user?.role === "admin" || user?.role === "county_officer";

  const chooseProof = async (source: "camera" | "library") => {
    setError("");
    try {
      const permission = source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError(`${source === "camera" ? "Camera" : "Photo library"} permission is required to attach collection proof.`);
        return;
      }

      const result = source === "camera"
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, quality: 0.7, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, quality: 0.7, base64: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset?.base64) {
        setError("The selected photo could not be prepared for upload. Please choose another image.");
        return;
      }
      setProof({ uri: asset.uri, base64: asset.base64 });
    } catch (selectionError) {
      setError(selectionError instanceof Error ? selectionError.message : "Could not open the photo picker.");
    }
  };

  const submit = () => {
    if (!proof || !canVerify) {
      setError("Attach a proof photo and enter the positive weight shown on the scale.");
      return;
    }
    verify.mutate({
      pickupId,
      measuredWeightKg,
      imageBase64: proof.base64,
      contentType: "image/jpeg",
      capturedAt: new Date().toISOString(),
    });
  };

  if (!isAuthenticated) {
    return (
      <ScreenContainer edges={["top", "bottom", "left", "right"]} containerClassName="bg-[#F4F7F3]" className="bg-[#F4F7F3] p-5">
        <Text style={styles.notFound}>Sign in to verify a collection.</Text>
        <OutlineButton label="Sign in" onPress={() => router.replace("/sign-in" as never)} />
      </ScreenContainer>
    );
  }

  if (detail.isLoading) {
    return (
      <ScreenContainer edges={["top", "bottom", "left", "right"]} containerClassName="bg-[#F4F7F3]" className="bg-[#F4F7F3] items-center justify-center">
        <ActivityIndicator color={palette.leaf} />
      </ScreenContainer>
    );
  }

  if (!pickup) {
    return (
      <ScreenContainer edges={["top", "bottom", "left", "right"]} containerClassName="bg-[#F4F7F3]" className="bg-[#F4F7F3] p-5">
        <Text style={styles.notFound}>This pickup is not available in your workspace.</Text>
        <OutlineButton label="Open activity" onPress={() => router.replace("/activity" as never)} />
      </ScreenContainer>
    );
  }

  if (!isOperator) {
    return (
      <ScreenContainer edges={["top", "bottom", "left", "right"]} containerClassName="bg-[#F4F7F3]" className="bg-[#F4F7F3] p-5">
        <Text style={styles.notFound}>Only an assigned collector or operations officer can verify this pickup.</Text>
        <OutlineButton label="Back to pickup" onPress={() => router.replace(`/pickup/${pickupId}` as never)} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]} containerClassName="bg-[#F4F7F3]" className="bg-[#F4F7F3]">
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back} accessibilityLabel="Go back">
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Verify collection</Text>
          <Text style={styles.headerSub}>Pickup #{pickup.id} · proof of handoff</Text>
        </View>
        <Pill label="Required" tone="amber" />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text style={styles.title}>Record what was actually collected.</Text>
          <Text style={styles.sub}>A proof photo and the scale reading create the audit record used for rewards and payouts.</Text>
        </View>

        <View style={styles.photoCard}>
          {proof ? <Image source={{ uri: proof.uri }} style={styles.preview} resizeMode="cover" /> : <View style={styles.photoPlaceholder}><Text style={styles.photoGlyph}>▣</Text><Text style={styles.photoTitle}>No proof photo yet</Text><Text style={styles.photoText}>Take a clear photo of the sorted material and scale.</Text></View>}
          <View style={styles.photoActions}>
            <OutlineButton label={Platform.OS === "web" ? "Choose photo" : "Take photo"} onPress={() => chooseProof(Platform.OS === "web" ? "library" : "camera")} />
            {Platform.OS !== "web" ? <OutlineButton label="Use library" onPress={() => chooseProof("library")} /> : null}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>MEASURED WEIGHT</Text>
          <View style={styles.weightField}><TextInput value={weight} onChangeText={(value) => { setWeight(value.replace(/[^0-9.]/g, "")); setError(""); }} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor="#93A199" style={styles.input} accessibilityLabel="Measured weight in kilograms" /><Text style={styles.unit}>kg</Text></View>
          <Text style={styles.helper}>Estimated request: {pickup.estimatedWeightKg} kg · Maximum accepted: 1,000 kg</Text>
        </View>

        <View style={styles.review}>
          <View><Text style={styles.reviewLabel}>RECALCULATED VALUE</Text><Text style={styles.reviewValue}>KES {estimatedValue.toLocaleString()}</Text><Text style={styles.reviewNote}>Based on the request rate and verified kilograms.</Text></View>
          <View style={styles.reviewBadge}><Text style={styles.reviewBadgeNumber}>{pickup.estimatedWeightKg > 0 && measuredWeightKg > 0 ? Math.max(0, Math.round((pickup.rewardPoints / pickup.estimatedWeightKg) * measuredWeightKg)) : 0}</Text><Text style={styles.reviewBadgeLabel}>POINTS</Text></View>
        </View>

        {error ? <View style={styles.error}><Text style={styles.errorTitle}>Could not complete verification</Text><Text style={styles.errorText}>{error}</Text></View> : null}
        <PrimaryButton label={verify.isPending ? "Saving verified record…" : "Submit verified collection"} onPress={submit} disabled={verify.isPending || !canVerify} />
        <Text style={styles.disclaimer}>The pickup is not marked collected until both proof and a positive scale reading are submitted.</Text>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 9, paddingBottom: 15, flexDirection: "row", alignItems: "center", gap: 11 },
  back: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper, alignItems: "center", justifyContent: "center" },
  backText: { color: palette.ink, fontSize: 31, lineHeight: 32, marginTop: -4 },
  headerCopy: { flex: 1 },
  headerTitle: { color: palette.ink, fontSize: 19, lineHeight: 25, fontWeight: "900" },
  headerSub: { color: palette.muted, fontSize: 11, lineHeight: 16 },
  content: { padding: 20, paddingTop: 7, paddingBottom: 38, gap: 17 },
  intro: { gap: 4 },
  title: { color: palette.ink, fontSize: 24, lineHeight: 31, fontWeight: "900" },
  sub: { color: palette.muted, fontSize: 13, lineHeight: 20 },
  photoCard: { padding: 13, borderRadius: 21, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper, gap: 12 },
  photoPlaceholder: { minHeight: 190, borderRadius: 15, backgroundColor: palette.mist, alignItems: "center", justifyContent: "center", padding: 20 },
  photoGlyph: { color: palette.leaf, fontSize: 32, fontWeight: "900" },
  photoTitle: { color: palette.ink, fontSize: 16, lineHeight: 22, fontWeight: "900", marginTop: 6 },
  photoText: { color: palette.muted, fontSize: 11, lineHeight: 16, textAlign: "center", maxWidth: 230, marginTop: 2 },
  preview: { width: "100%", height: 210, borderRadius: 15, backgroundColor: palette.mist },
  photoActions: { flexDirection: "row", gap: 9 },
  fieldGroup: { gap: 7 },
  label: { color: palette.muted, fontSize: 10, lineHeight: 15, letterSpacing: 1, fontWeight: "900" },
  weightField: { minHeight: 56, borderRadius: 15, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper, flexDirection: "row", alignItems: "center", paddingHorizontal: 14 },
  input: { flex: 1, color: palette.ink, fontSize: 24, lineHeight: 30, fontWeight: "900", paddingVertical: 9 },
  unit: { color: palette.muted, fontSize: 15, lineHeight: 20, fontWeight: "800" },
  helper: { color: palette.muted, fontSize: 10, lineHeight: 15 },
  review: { padding: 18, borderRadius: 21, backgroundColor: palette.leaf, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  reviewLabel: { color: "#C8E7D1", fontSize: 10, lineHeight: 14, letterSpacing: 1, fontWeight: "900" },
  reviewValue: { color: palette.paper, fontSize: 28, lineHeight: 35, fontWeight: "900", marginTop: 3 },
  reviewNote: { color: "#DCEEE1", fontSize: 10, lineHeight: 15, maxWidth: 210 },
  reviewBadge: { width: 58, height: 58, borderRadius: 29, backgroundColor: "#2D815F", alignItems: "center", justifyContent: "center" },
  reviewBadgeNumber: { color: palette.lime, fontSize: 16, lineHeight: 20, fontWeight: "900" },
  reviewBadgeLabel: { color: "#C8E7D1", fontSize: 8, lineHeight: 11, letterSpacing: 0.6, fontWeight: "900" },
  error: { borderRadius: 15, padding: 13, backgroundColor: "#FCEEEE", borderWidth: 1, borderColor: "#F3C6C6", gap: 3 },
  errorTitle: { color: "#9D3434", fontSize: 12, lineHeight: 17, fontWeight: "900" },
  errorText: { color: "#9D3434", fontSize: 11, lineHeight: 16 },
  disclaimer: { color: palette.muted, fontSize: 10, lineHeight: 15, textAlign: "center", paddingHorizontal: 10 },
  notFound: { color: palette.ink, fontSize: 20, lineHeight: 28, fontWeight: "900", marginVertical: 16 },
});
