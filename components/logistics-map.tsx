import { StyleSheet, Text, View } from "react-native";
import { palette } from "@/components/kijani-ui";

type MapStop = { id: number; label: string; latitude: number; longitude: number; status: string };
export function LogisticsMap({ stops, height = 190 }: { stops: MapStop[]; height?: number }) {
  return <View style={[styles.map, { height }]}><Text style={styles.title}>Route map</Text><Text style={styles.text}>{stops.length} collected address pin{stops.length === 1 ? "" : "s"}</Text></View>;
}
const styles = StyleSheet.create({ map: { borderRadius: 20, backgroundColor: "#E5F1E5", justifyContent: "center", alignItems: "center" }, title: { color: palette.ink, fontSize: 15, fontWeight: "900" }, text: { color: palette.muted, fontSize: 11, marginTop: 3 } });
