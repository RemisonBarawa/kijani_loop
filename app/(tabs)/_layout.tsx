import { Tabs } from "expo-router";
import { Platform, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HapticTab } from "@/components/haptic-tab";
import { palette } from "@/components/kijani-ui";

const tabGlyphs = { index: "⌂", activity: "◷", marketplace: "⌁", rewards: "★", routes: "⌖", dispatcher: "◉", profile: "●" } as const;

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bottom = Platform.OS === "web" ? 10 : Math.max(insets.bottom, 8);
  return <Tabs screenOptions={({ route }) => ({ headerShown: false, tabBarActiveTintColor: palette.leaf, tabBarInactiveTintColor: "#839188", tabBarButton: HapticTab, tabBarStyle: { height: 60 + bottom, paddingTop: 7, paddingBottom: bottom, borderTopColor: palette.line, backgroundColor: palette.paper }, tabBarLabelStyle: { fontSize: 10, fontWeight: "700" }, tabBarIcon: ({ color }) => <Text style={[styles.glyph, { color }]}>{tabGlyphs[route.name as keyof typeof tabGlyphs] ?? "•"}</Text> })}><Tabs.Screen name="index" options={{ title: "Home" }} /><Tabs.Screen name="activity" options={{ title: "Activity" }} /><Tabs.Screen name="marketplace" options={{ title: "Market" }} /><Tabs.Screen name="rewards" options={{ title: "Rewards" }} /><Tabs.Screen name="routes" options={{ href: null }} /><Tabs.Screen name="dispatcher" options={{ href: null }} /><Tabs.Screen name="profile" options={{ href: null }} /></Tabs>;
}

const styles = StyleSheet.create({ glyph: { fontSize: 21, lineHeight: 24, fontWeight: "800" } });
