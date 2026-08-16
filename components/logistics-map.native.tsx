import MapView, { Marker } from "react-native-maps";
import { StyleSheet, View } from "react-native";

type MapStop = { id: number; label: string; latitude: number; longitude: number; status: string };
export function LogisticsMap({ stops, height = 190 }: { stops: MapStop[]; height?: number }) {
  const initial = stops[0] ?? { latitude: -1.2921, longitude: 36.8219 };
  return <View style={[styles.wrap, { height }]}><MapView style={StyleSheet.absoluteFill} initialRegion={{ latitude: initial.latitude, longitude: initial.longitude, latitudeDelta: 0.045, longitudeDelta: 0.045 }}>{stops.map((stop) => <Marker key={stop.id} coordinate={{ latitude: stop.latitude, longitude: stop.longitude }} title={stop.label} description={stop.status} pinColor={stop.status === "collected" ? "#2E8B61" : "#176B4D"} />)}</MapView></View>;
}
const styles = StyleSheet.create({ wrap: { borderRadius: 20, overflow: "hidden" } });
