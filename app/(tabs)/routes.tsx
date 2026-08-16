import { router } from "expo-router";
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { LogisticsMap } from "@/components/logistics-map";
import { OutlineButton, palette, Pill, PrimaryButton, Section } from "@/components/kijani-ui";
import { ScreenContainer } from "@/components/screen-container";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";

export default function Routes() {
  const { user, isAuthenticated } = useAuth();
  const canOperate = user?.role === "collector" || user?.role === "admin" || user?.role === "county_officer";

  const pickups = trpc.pickups.list.useQuery(undefined, { enabled: isAuthenticated && canOperate });
  const routePlan = trpc.routes.currentPlan.useQuery(undefined, { enabled: isAuthenticated && canOperate });
  const optimize = trpc.routes.optimizePlan.useMutation({
    onSuccess: () => {
      pickups.refetch();
      routePlan.refetch();
    },
    onError: (error) => Alert.alert("Could not optimize route", error.message),
  });
  const update = trpc.pickups.updateStatus.useMutation({
    onSuccess: () => { pickups.refetch(); routePlan.refetch(); },
    onError: (error) => Alert.alert("Could not update stop", error.message),
  });

  const data = pickups.data ?? [];
  const plan = routePlan.data;

  // Use plan stops order when a plan exists, otherwise fall back to raw list.
  const displayStops = plan?.stops.length
    ? plan.stops
        .map((stop) => data.find((p) => p.id === stop.pickupId))
        .filter((p): p is NonNullable<typeof p> => !!p)
    : data;

  if (!isAuthenticated) {
    return (
      <ScreenContainer className="bg-[#F4F7F3] p-5">
        <Text style={styles.lockTitle}>Sign in to open a workspace</Text>
        <Text style={styles.lockText}>Collector routes are available after secure phone verification and role selection.</Text>
        <PrimaryButton label="Sign in" onPress={() => router.push("/sign-in" as never)} />
      </ScreenContainer>
    );
  }

  if (!canOperate) {
    return (
      <ScreenContainer className="bg-[#F4F7F3] p-5">
        <Text style={styles.lockTitle}>Collector workspace</Text>
        <Text style={styles.lockText}>Your current role is {user?.role ?? "citizen"}. Change your primary workspace in Account & Access to operate collection routes.</Text>
        <OutlineButton label="Open account" onPress={() => router.push("/profile" as never)} />
      </ScreenContainer>
    );
  }

  const totalLoad = plan ? plan.plannedLoadKg : data.reduce((t, i) => t + i.estimatedWeightKg, 0);
  const capacityReserve = plan ? plan.capacityKg - plan.plannedLoadKg : null;
  const travelMinutes = plan?.totalTravelMinutes ?? null;

  return (
    <ScreenContainer containerClassName="bg-[#F4F7F3]" className="bg-[#F4F7F3]">
      <FlatList
        data={displayStops}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <View>
                <Text style={styles.title}>Collector route</Text>
                <Text style={styles.sub}>Live assignments and routing pins</Text>
              </View>
              <Pill label={plan ? "Planned" : "Live"} tone={plan ? "green" : "blue"} />
            </View>

            <LogisticsMap
              stops={displayStops.map((item) => ({
                id: item.id,
                label: item.addressLabel,
                latitude: item.latitude,
                longitude: item.longitude,
                status: item.status,
              }))}
            />

            {/* Route metrics */}
            <View style={styles.metrics}>
              <Metric label="STOPS" value={String(displayStops.length)} />
              <View style={styles.metricDivider} />
              <Metric label="LOAD" value={`${totalLoad.toFixed(1)} kg`} />
              <View style={styles.metricDivider} />
              <Metric
                label={travelMinutes !== null ? "TRAVEL" : "STATUS"}
                value={travelMinutes !== null ? `${travelMinutes} min` : pickups.isFetching ? "Syncing" : "Ready"}
              />
              {capacityReserve !== null && (
                <>
                  <View style={styles.metricDivider} />
                  <Metric label="RESERVE" value={`${capacityReserve.toFixed(1)} kg`} warn={capacityReserve < 10} />
                </>
              )}
            </View>

            {/* Optimize action */}
            {data.some((p) => p.status === "assigned" || p.status === "en_route") && (
              <View style={styles.optimizeRow}>
                <View style={styles.optimizeInfo}>
                  {plan ? (
                    <>
                      <Text style={styles.optimizeTitle}>Route optimized</Text>
                      <Text style={styles.optimizeSub}>
                        {plan.stops.length} stop{plan.stops.length !== 1 ? "s" : ""} planned ·{" "}
                        {plan.plannedLoadKg.toFixed(1)} kg · {plan.totalTravelMinutes} min travel
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.optimizeTitle}>Optimize this route</Text>
                      <Text style={styles.optimizeSub}>Order stops by distance within your capacity and time budget.</Text>
                    </>
                  )}
                </View>
                <Pressable
                  onPress={() => optimize.mutate({})}
                  disabled={optimize.isPending}
                  style={[styles.optimizeBtn, optimize.isPending && styles.optimizeBtnDisabled]}
                >
                  <Text style={styles.optimizeBtnText}>{optimize.isPending ? "Planning…" : plan ? "Re-optimize" : "Optimize"}</Text>
                </Pressable>
              </View>
            )}

            <Section eyebrow="Assigned pickups" title="Route queue" />
          </View>
        }
        renderItem={({ item, index }) => {
          const planStop = plan?.stops.find((s) => s.pickupId === item.id);
          return (
            <View style={styles.stop}>
              <View style={styles.stopIndex}>
                <Text style={styles.stopIndexText}>{planStop ? planStop.routeOrder : index + 1}</Text>
              </View>
              <View style={styles.stopCopy}>
                <Text style={styles.stopName}>{item.addressLabel}</Text>
                <Text style={styles.stopMeta}>
                  {item.formattedAddress} · {item.materialType} · {item.estimatedWeightKg} kg
                  {planStop ? ` · ~${planStop.legTravelMinutes} min` : ""}
                </Text>
                <Pill
                  label={item.status.replace("_", " ")}
                  tone={item.status === "collected" ? "green" : item.status === "requested" ? "amber" : "blue"}
                />
              </View>
              {item.status === "collected" ? (
                <Pill label="Done" />
              ) : (
                <Pressable
                  onPress={() =>
                    item.status === "assigned"
                      ? update.mutate({ pickupId: item.id, status: "en_route", message: "Collector is en route" })
                      : router.push(`/pickup/${item.id}` as never)
                  }
                  style={styles.complete}
                >
                  <Text style={styles.completeText}>{item.status === "assigned" ? "Start" : "Verify"}</Text>
                </Pressable>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No assigned pickups yet.</Text>
            <Text style={styles.emptyText}>Assignments appear here when a dispatcher or county officer matches you to a request.</Text>
          </View>
        }
        ListFooterComponent={
          <View style={styles.footer}>
            <OutlineButton label="Refresh assignments" onPress={() => { pickups.refetch(); routePlan.refetch(); }} />
          </View>
        }
      />
    </ScreenContainer>
  );
}

function Metric({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, warn && styles.metricWarn]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 38, gap: 10 },
  header: { gap: 17 },
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 5 },
  title: { color: palette.ink, fontSize: 26, lineHeight: 33, fontWeight: "900" },
  sub: { color: palette.muted, fontSize: 12, lineHeight: 18, fontWeight: "600" },
  metrics: { minHeight: 68, borderRadius: 17, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper, flexDirection: "row", alignItems: "center", justifyContent: "space-around" },
  metric: { flex: 1, alignItems: "center" },
  metricLabel: { color: palette.muted, fontSize: 8, lineHeight: 12, letterSpacing: 0.7, fontWeight: "900" },
  metricValue: { color: palette.ink, fontSize: 12, lineHeight: 18, fontWeight: "900", marginTop: 2 },
  metricWarn: { color: "#9A6410" },
  metricDivider: { width: 1, height: 30, backgroundColor: palette.line },
  optimizeRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper },
  optimizeInfo: { flex: 1 },
  optimizeTitle: { color: palette.ink, fontSize: 13, lineHeight: 18, fontWeight: "900" },
  optimizeSub: { color: palette.muted, fontSize: 10, lineHeight: 15, marginTop: 2 },
  optimizeBtn: { minHeight: 36, paddingHorizontal: 14, borderRadius: 12, backgroundColor: palette.leaf, alignItems: "center", justifyContent: "center" },
  optimizeBtnDisabled: { backgroundColor: "#9CB8AA" },
  optimizeBtnText: { color: palette.paper, fontSize: 11, lineHeight: 15, fontWeight: "900" },
  stop: { padding: 14, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper, flexDirection: "row", alignItems: "center", gap: 11 },
  stopIndex: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#E6F2E8", alignItems: "center", justifyContent: "center" },
  stopIndexText: { color: palette.leaf, fontSize: 12, fontWeight: "900" },
  stopCopy: { flex: 1, gap: 3 },
  stopName: { color: palette.ink, fontSize: 14, lineHeight: 19, fontWeight: "900" },
  stopMeta: { color: palette.muted, fontSize: 10, lineHeight: 15 },
  complete: { minHeight: 34, paddingHorizontal: 10, borderRadius: 11, backgroundColor: palette.leaf, alignItems: "center", justifyContent: "center" },
  completeText: { color: palette.paper, fontSize: 10, lineHeight: 14, fontWeight: "900" },
  footer: { marginTop: 8 },
  empty: { padding: 18, borderRadius: 18, backgroundColor: "#E8F4E9" },
  emptyTitle: { color: palette.ink, fontSize: 15, lineHeight: 21, fontWeight: "900" },
  emptyText: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  lockTitle: { color: palette.ink, fontSize: 25, lineHeight: 32, fontWeight: "900", marginTop: 18 },
  lockText: { color: palette.muted, fontSize: 14, lineHeight: 21, marginVertical: 10 },
});
