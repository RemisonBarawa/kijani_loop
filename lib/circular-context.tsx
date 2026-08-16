import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, type PropsWithChildren, useContext, useEffect, useMemo, useState } from "react";
import { estimatePickup, type PickupRequest, type RouteStop, seedPickups, seedStops, type WasteCategory } from "@/lib/circular-data";

type Draft = { category: WasteCategory; weightKg: number; window: string };
type Value = { pickups: PickupRequest[]; stops: RouteStop[]; active?: PickupRequest; totalPoints: number; submit: (draft: Draft) => string; collect: (id: string) => void; completeStop: (id: string) => void; reset: () => void };
const Context = createContext<Value | null>(null);
const KEY = "kijani-loop-v1";

export function CircularProvider({ children }: PropsWithChildren) {
  const [pickups, setPickups] = useState(seedPickups);
  const [stops, setStops] = useState(seedStops);
  useEffect(() => { void AsyncStorage.getItem(KEY).then((raw) => { if (!raw) return; const saved = JSON.parse(raw) as { pickups?: PickupRequest[]; stops?: RouteStop[] }; if (saved.pickups) setPickups(saved.pickups); if (saved.stops) setStops(saved.stops); }).catch(() => undefined); }, []);
  const save = (nextPickups: PickupRequest[], nextStops: RouteStop[]) => { setPickups(nextPickups); setStops(nextStops); void AsyncStorage.setItem(KEY, JSON.stringify({ pickups: nextPickups, stops: nextStops })); };
  const submit = (draft: Draft) => { const estimate = estimatePickup(draft.category, draft.weightKg); const id = `P-${String(Date.now()).slice(-4)}`; const request: PickupRequest = { id, ...draft, ...estimate, status: "Scheduled", collector: "Matching nearby collector", eta: "Update shortly", createdAt: "Just now" }; save([request, ...pickups], stops); return id; };
  const collect = (id: string) => save(pickups.map((item) => item.id === id ? { ...item, status: "Collected" as const, eta: "Completed" } : item), stops);
  const completeStop = (id: string) => save(pickups, stops.map((item) => item.id === id ? { ...item, status: "Complete" as const } : item));
  const value = useMemo<Value>(() => ({ pickups, stops, active: pickups.find((item) => item.status !== "Collected"), totalPoints: pickups.filter((item) => item.status === "Collected").reduce((total, item) => total + item.points, 0), submit, collect, completeStop, reset: () => save(seedPickups, seedStops) }), [pickups, stops]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useCircular() { const value = useContext(Context); if (!value) throw new Error("CircularProvider is required"); return value; }
