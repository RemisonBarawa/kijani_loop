import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { LogisticsMap } from "@/components/logistics-map";
import { OutlineButton, palette, Pill, PrimaryButton } from "@/components/kijani-ui";
import { ScreenContainer } from "@/components/screen-container";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";

export default function PickupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pickupId = Number(id);
  const { user, isAuthenticated } = useAuth();
  const detail = trpc.pickups.detail.useQuery({ pickupId }, { enabled: isAuthenticated && Number.isFinite(pickupId) });
  const update = trpc.pickups.updateStatus.useMutation({ onSuccess: () => detail.refetch() });
  const pickup = detail.data;

  if (!isAuthenticated) return <ScreenContainer className="bg-[#F4F7F3] p-5"><Text style={styles.notFound}>Sign in to view this pickup.</Text><OutlineButton label="Sign in" onPress={() => router.push("/sign-in" as never)} /></ScreenContainer>;
  if (detail.isLoading) return <ScreenContainer className="bg-[#F4F7F3] items-center justify-center"><ActivityIndicator color={palette.leaf} /></ScreenContainer>;
  if (!pickup) return <ScreenContainer className="bg-[#F4F7F3] p-5"><Text style={styles.notFound}>This pickup is not available in your workspace.</Text><OutlineButton label="Open activity" onPress={() => router.replace("/activity" as never)} /></ScreenContainer>;
  const tone = pickup.status === "collected" ? "green" : pickup.status === "requested" ? "amber" : "blue";
  const operator = user?.role === "collector" || user?.role === "admin" || user?.role === "county_officer";
  const proof = pickup.proofs[0];

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]} containerClassName="bg-[#F4F7F3]" className="bg-[#F4F7F3]">
      <View style={styles.header}><Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹</Text></Pressable><View><Text style={styles.headerTitle}>Pickup details</Text><Text style={styles.headerSub}>Request #{pickup.id}</Text></View></View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}><Pill label={pickup.status.replace("_", " ")} tone={tone} /><Text style={styles.heroTitle}>{pickup.status === "collected" ? "Collection verified" : pickup.status === "assigned" ? "Collector assigned" : "Pickup request saved"}</Text><Text style={styles.heroText}>{pickup.formattedAddress} · {pickup.pickupWindow}</Text></View>
        <LogisticsMap stops={[{ id: pickup.id, label: pickup.addressLabel, latitude: pickup.latitude, longitude: pickup.longitude, status: pickup.status }]} />
        <View style={styles.summary}><View><Text style={styles.small}>MATERIAL</Text><Text style={styles.value}>{pickup.materialType} · {pickup.verifiedWeightKg ?? pickup.estimatedWeightKg} kg</Text></View><View style={styles.divider} /><View><Text style={styles.small}>{pickup.verifiedValueKes !== null ? "VERIFIED VALUE" : "EST. VALUE"}</Text><Text style={styles.value}>KES {pickup.verifiedValueKes ?? pickup.estimatedValueKes}</Text></View><View style={styles.divider} /><View><Text style={styles.small}>POINTS</Text><Text style={styles.value}>+{pickup.rewardPoints}</Text></View></View>
        {pickup.verifiedWeightKg !== null ? <View style={styles.evidence}><View style={styles.evidenceCopy}><Text style={styles.evidenceEyebrow}>VERIFIED COLLECTION</Text><Text style={styles.evidenceTitle}>{pickup.verifiedWeightKg.toFixed(2)} kg recorded</Text><Text style={styles.evidenceText}>Proof and scale record submitted {pickup.verifiedAt ? new Date(pickup.verifiedAt).toLocaleDateString() : "today"}.</Text>{pickup.payoutEligible ? <Pill label="Payout eligible" tone="green" /> : null}</View>{proof ? <Image source={{ uri: proof.proofUrl }} style={styles.evidenceImage} /> : null}</View> : null}
        {pickup.events.length ? <View style={styles.timeline}><Text style={styles.timelineTitle}>Collection timeline</Text>{pickup.events.slice(0, 4).map((event) => <View key={event.id} style={styles.event}><View style={styles.eventDot} /><View style={styles.eventCopy}><Text style={styles.eventTitle}>{event.message}</Text><Text style={styles.eventMeta}>{event.actorName ?? "Kijani Loop"} · {new Date(event.createdAt).toLocaleString()}</Text></View></View>)}</View> : null}
        {operator && pickup.status !== "collected" ? <PrimaryButton label={pickup.status === "assigned" ? "Start route to pickup" : "Verify collection"} onPress={() => pickup.status === "assigned" ? update.mutate({ pickupId: pickup.id, status: "en_route", message: "Collector is en route" }) : router.push(`/pickup/${pickup.id}/verify` as never)} disabled={update.isPending} /> : null}
        <OutlineButton label="Open settlement ledger" onPress={() => router.push("/settlements" as never)} />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 9, paddingBottom: 15, flexDirection: "row", alignItems: "center", gap: 11 }, back: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper, alignItems: "center", justifyContent: "center" }, backText: { color: palette.ink, fontSize: 31, lineHeight: 32, marginTop: -4 }, headerTitle: { color: palette.ink, fontSize: 19, lineHeight: 25, fontWeight: "900" }, headerSub: { color: palette.muted, fontSize: 11, lineHeight: 16 }, content: { padding: 20, paddingTop: 7, paddingBottom: 34, gap: 17 }, hero: { borderRadius: 22, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper, padding: 19 }, heroTitle: { color: palette.ink, fontSize: 23, lineHeight: 30, fontWeight: "900", marginTop: 12 }, heroText: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 4 }, summary: { padding: 16, borderRadius: 18, backgroundColor: "#EAF4EC", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 9 }, small: { color: palette.muted, fontSize: 8, lineHeight: 12, letterSpacing: 0.7, fontWeight: "900" }, value: { color: palette.ink, fontSize: 12, lineHeight: 17, fontWeight: "900", marginTop: 3 }, divider: { width: 1, height: 34, backgroundColor: "#C9DEC9" }, evidence: { borderRadius: 19, backgroundColor: "#E8F4E9", padding: 14, flexDirection: "row", gap: 12, alignItems: "center" }, evidenceCopy: { flex: 1, gap: 3 }, evidenceEyebrow: { color: palette.leaf, fontSize: 9, lineHeight: 13, letterSpacing: 0.8, fontWeight: "900" }, evidenceTitle: { color: palette.ink, fontSize: 16, lineHeight: 21, fontWeight: "900" }, evidenceText: { color: palette.muted, fontSize: 10, lineHeight: 15 }, evidenceImage: { width: 82, height: 82, borderRadius: 13, backgroundColor: palette.line }, timeline: { borderRadius: 19, backgroundColor: palette.paper, borderWidth: 1, borderColor: palette.line, padding: 15, gap: 12 }, timelineTitle: { color: palette.ink, fontSize: 15, lineHeight: 21, fontWeight: "900" }, event: { flexDirection: "row", gap: 10 }, eventDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: palette.leaf, marginTop: 4 }, eventCopy: { flex: 1 }, eventTitle: { color: palette.ink, fontSize: 12, lineHeight: 17, fontWeight: "800" }, eventMeta: { color: palette.muted, fontSize: 10, lineHeight: 15, marginTop: 1 }, notFound: { color: palette.ink, fontSize: 20, lineHeight: 28, fontWeight: "900", marginVertical: 16 },
});
