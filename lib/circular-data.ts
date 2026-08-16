export type WasteCategory = "Plastic" | "Paper" | "Metal" | "Organic";
export type PickupStatus = "Collector en route" | "Scheduled" | "Collected";
export type PickupRequest = { id: string; category: WasteCategory; weightKg: number; window: string; status: PickupStatus; collector: string; eta: string; valueKes: number; points: number; createdAt: string };
export type RouteStop = { id: string; name: string; area: string; category: WasteCategory; estimate: string; status: "Next" | "Queued" | "Complete" };

export const categories: Array<{ name: WasteCategory; swahili: string; color: string; glyph: string; rate: number }> = [
  { name: "Plastic", swahili: "Plastiki", color: "#54A8C7", glyph: "♻", rate: 28 },
  { name: "Paper", swahili: "Karatasi", color: "#B7DE5E", glyph: "▤", rate: 10 },
  { name: "Metal", swahili: "Chuma", color: "#8799A5", glyph: "◆", rate: 52 },
  { name: "Organic", swahili: "Taka hai", color: "#E9A66B", glyph: "●", rate: 6 },
];

export const seedPickups: PickupRequest[] = [
  { id: "P-1048", category: "Plastic", weightKg: 6, window: "Today · 2:00–4:00 PM", status: "Collector en route", collector: "Njeri W.", eta: "18 min away", valueKes: 168, points: 60, createdAt: "Today, 9:15 AM" },
  { id: "P-1035", category: "Paper", weightKg: 9, window: "8 Aug · 10:00–12:00 PM", status: "Collected", collector: "Otieno K.", eta: "Completed", valueKes: 90, points: 90, createdAt: "8 Aug, 9:48 AM" },
];

export const seedStops: RouteStop[] = [
  { id: "stop-1", name: "Amina Mwangi", area: "Kilimani · 0.7 km", category: "Plastic", estimate: "4 kg estimated", status: "Next" },
  { id: "stop-2", name: "Kariuki Home", area: "Hurlingham · 1.2 km", category: "Paper", estimate: "7 kg estimated", status: "Queued" },
  { id: "stop-3", name: "M. Otieno", area: "Yaya · 1.8 km", category: "Metal", estimate: "3 kg estimated", status: "Queued" },
];

export const offers = [
  { id: "o1", recycler: "GreenCycle Kenya", material: "Plastic" as WasteCategory, price: 32, distance: "2.4 km away", demand: "High demand", color: "#54A8C7" },
  { id: "o2", recycler: "Jua Paper Works", material: "Paper" as WasteCategory, price: 12, distance: "4.1 km away", demand: "Steady demand", color: "#B7DE5E" },
  { id: "o3", recycler: "Mtaa Metals", material: "Metal" as WasteCategory, price: 55, distance: "5.8 km away", demand: "High demand", color: "#8799A5" },
];

export function estimatePickup(category: WasteCategory, weightKg: number) {
  const rate = categories.find((item) => item.name === category)?.rate ?? 0;
  return { valueKes: rate * weightKg, points: weightKg * 10 };
}
