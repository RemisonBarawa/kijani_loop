import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";

import { OutlineButton, palette, Pill, PrimaryButton, Section } from "@/components/kijani-ui";
import { ScreenContainer } from "@/components/screen-container";
import { useCircular } from "@/lib/circular-context";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";

export default function Home() {
  const router = useRouter();
  const { active: localActive, totalPoints: localTotalPoints, pickups: localPickups } = useCircular();
  const { user, isAuthenticated } = useAuth();
  const serverPickups = trpc.pickups.list.useQuery(undefined, { enabled: isAuthenticated });
  const remoteActive = serverPickups.data?.find((item) => item.status !== "collected" && item.status !== "cancelled");
  const active = remoteActive
    ? { id: remoteActive.id, status: remoteActive.status.replace("_", " "), collector: remoteActive.collectorName ?? "Matching nearby collector", category: remoteActive.materialType, weightKg: remoteActive.verifiedWeightKg ?? remoteActive.estimatedWeightKg, eta: remoteActive.status === "en_route" ? "On the way" : remoteActive.status === "assigned" ? "Assigned" : "Update shortly" }
    : serverPickups.data
      ? undefined
      : localActive;
  const totalPoints = serverPickups.data
    ? serverPickups.data.filter((item) => item.status === "collected").reduce((total, item) => total + item.rewardPoints, 0)
    : localTotalPoints;
  const completed = serverPickups.data
    ? serverPickups.data.filter((item) => item.status === "collected").length
    : localPickups.filter((item) => item.status === "Collected").length;

  return (
    <ScreenContainer containerClassName="bg-[#F4F7F3]" className="bg-[#F4F7F3]">
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.top}>
          <View>
            <Text style={styles.greeting}>Good afternoon, {user?.name?.split(" ")[0] ?? "neighbor"}</Text>
            <Text style={styles.sub}>Taka yako, thamani yako.</Text>
          </View>
          <Pressable onPress={() => router.push(isAuthenticated ? "/profile" as never : "/sign-in" as never)} style={styles.avatar}><Text style={styles.avatarText}>{user?.name?.slice(0, 2).toUpperCase() ?? "IN"}</Text></Pressable>
        </View>

        {active ? (
          <Pressable onPress={() => router.push(`/pickup/${active.id}` as never)} style={({ pressed }) => [styles.active, pressed && styles.pressed]}>
            <View style={styles.activeHeader}>
              <View style={styles.routeMark}><Text style={styles.routeMarkText}>↗</Text></View>
              <View style={styles.activeCopy}><Text style={styles.kicker}>ACTIVE PICKUP</Text><Text style={styles.activeTitle}>{active.status}</Text></View>
              <Pill label={active.eta} tone="blue" />
            </View>
            <View style={styles.activeInfo}>
              <View><Text style={styles.small}>COLLECTOR</Text><Text style={styles.infoValue}>{active.collector}</Text></View>
              <View style={styles.rule} />
              <View><Text style={styles.small}>MATERIAL</Text><Text style={styles.infoValue}>{active.category} · {active.weightKg} kg</Text></View>
            </View>
            <Text style={styles.track}>Track pickup  ›</Text>
          </Pressable>
        ) : (
          <View style={styles.empty}><Text style={styles.emptyTitle}>Your next collection starts here.</Text><Text style={styles.emptyText}>Request a pickup in less than a minute.</Text></View>
        )}

        {!isAuthenticated ? <View style={styles.signInCard}><View><Text style={styles.signInTitle}>Secure your Kijani Loop account</Text><Text style={styles.signInText}>Sign in with your phone to save pickups, receive assignments, and use the settlement ledger.</Text></View><OutlineButton label="Sign in" onPress={() => router.push("/sign-in" as never)} /></View> : null}
        <PrimaryButton label="Request pickup  ·  Omba uchukuzi" onPress={() => router.push(isAuthenticated ? "/request-pickup" as never : "/sign-in" as never)} />
        <View style={styles.impact}>
          <View><Text style={styles.impactEye}>YOUR CIRCULAR IMPACT</Text><Text style={styles.impactTitle}>{totalPoints} points earned</Text><Text style={styles.impactText}>{completed} completed pickup{completed === 1 ? "" : "s"} · Keep materials in the loop.</Text></View>
          <Text style={styles.coin}>♻</Text>
        </View>
        <Section eyebrow="Explore" title="What would you like to do?" />
        <View style={styles.grid}>
          <Action title="Check prices" sub="Soko la taka" glyph="⌁" color="#E2F2F8" onPress={() => router.push("/marketplace" as never)} />
          <Action title="Use rewards" sub="Tumia pointi" glyph="★" color="#EDF6D9" onPress={() => router.push("/rewards" as never)} />
        </View>
        <View style={styles.ussd}>
          <View style={styles.ussdIcon}><Text style={styles.ussdGlyph}>#</Text></View>
          <View style={styles.ussdCopy}><Text style={styles.ussdTitle}>No data? Use USSD</Text><Text style={styles.ussdText}>Dial *384*44# to request a collection.</Text></View>
          <OutlineButton label="How it works" onPress={() => router.push("/profile" as never)} />
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

function Action({ title, sub, glyph, color, onPress }: { title: string; sub: string; glyph: string; color: string; onPress: () => void }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}><View style={[styles.actionIcon, { backgroundColor: color }]}><Text style={styles.actionGlyph}>{glyph}</Text></View><Text style={styles.actionTitle}>{title}</Text><Text style={styles.actionSub}>{sub}</Text></Pressable>;
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 36, gap: 18 }, top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 }, greeting: { color: palette.ink, fontSize: 25, lineHeight: 32, fontWeight: "900" }, sub: { color: palette.muted, fontSize: 14, lineHeight: 20, fontWeight: "600" }, avatar: { height: 42, width: 42, borderRadius: 21, backgroundColor: palette.leaf, alignItems: "center", justifyContent: "center" }, avatarText: { color: palette.paper, fontSize: 12, fontWeight: "900" }, signInCard: { borderRadius: 18, padding: 15, backgroundColor: "#E7F2F7", gap: 9 }, signInTitle: { color: palette.ink, fontSize: 14, lineHeight: 19, fontWeight: "900" }, signInText: { color: palette.muted, fontSize: 11, lineHeight: 16, marginTop: 2 }, active: { backgroundColor: palette.paper, borderColor: palette.line, borderWidth: 1, borderRadius: 22, padding: 18, gap: 16 }, activeHeader: { flexDirection: "row", alignItems: "center", gap: 10 }, routeMark: { width: 39, height: 39, borderRadius: 13, backgroundColor: "#E1F2F7", alignItems: "center", justifyContent: "center" }, routeMarkText: { color: "#28708D", fontSize: 22, fontWeight: "900" }, activeCopy: { flex: 1 }, kicker: { color: palette.success, fontSize: 10, lineHeight: 14, letterSpacing: 1, fontWeight: "900" }, activeTitle: { color: palette.ink, fontSize: 18, lineHeight: 24, fontWeight: "900" }, activeInfo: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: palette.mist, padding: 12, borderRadius: 14 }, small: { color: palette.muted, fontSize: 9, lineHeight: 13, letterSpacing: 0.8, fontWeight: "900" }, infoValue: { color: palette.ink, fontSize: 12, lineHeight: 18, fontWeight: "800", marginTop: 2 }, rule: { width: 1, height: 32, backgroundColor: palette.line }, track: { color: palette.leaf, fontSize: 13, lineHeight: 18, fontWeight: "900" }, empty: { borderRadius: 22, padding: 20, backgroundColor: "#E7F2E9" }, emptyTitle: { color: palette.ink, fontSize: 18, lineHeight: 25, fontWeight: "900" }, emptyText: { color: palette.muted, fontSize: 13, lineHeight: 19, marginTop: 3 }, impact: { minHeight: 124, padding: 19, borderRadius: 22, backgroundColor: palette.leaf, flexDirection: "row", justifyContent: "space-between", overflow: "hidden" }, impactEye: { color: "#C8E7D1", fontSize: 10, lineHeight: 14, letterSpacing: 1, fontWeight: "900" }, impactTitle: { color: palette.paper, fontSize: 22, lineHeight: 29, fontWeight: "900", marginTop: 5 }, impactText: { color: "#D9EBDE", fontSize: 12, lineHeight: 18, maxWidth: 245, marginTop: 3 }, coin: { color: palette.lime, width: 58, height: 58, borderRadius: 29, paddingTop: 12, textAlign: "center", backgroundColor: "#2D815F", fontSize: 27, marginTop: 17 }, grid: { flexDirection: "row", gap: 12 }, action: { flex: 1, padding: 15, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper }, actionIcon: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center" }, actionGlyph: { color: palette.leaf, fontSize: 20, fontWeight: "900" }, actionTitle: { color: palette.ink, fontSize: 14, lineHeight: 19, fontWeight: "900", marginTop: 10 }, actionSub: { color: palette.muted, fontSize: 11, lineHeight: 16, fontWeight: "600" }, ussd: { padding: 14, borderRadius: 18, backgroundColor: "#FEF6ED", flexDirection: "row", alignItems: "center", gap: 9 }, ussdIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: "#F8D9B6", alignItems: "center", justifyContent: "center" }, ussdGlyph: { color: "#9A6410", fontSize: 19, fontWeight: "900" }, ussdCopy: { flex: 1 }, ussdTitle: { color: palette.ink, fontSize: 12, lineHeight: 17, fontWeight: "900" }, ussdText: { color: palette.muted, fontSize: 10, lineHeight: 15 }, pressed: { opacity: 0.78, transform: [{ scale: 0.99 }] }
});
