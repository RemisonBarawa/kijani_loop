import { describe, expect, it } from "vitest";
import { optimizeCollectorRoute } from "../server/route-optimizer";

const profile = { capacityKg: 10, averageSpeedKph: 20, serviceMinutesPerStop: 5 };
describe("collector route optimizer", () => {
  it("keeps the route within capacity and defers excess load", () => {
    const plan = optimizeCollectorRoute([
      { id: 1, latitude: -1.29, longitude: 36.82, estimatedWeightKg: 6, status: "assigned", createdAt: new Date("2026-01-01") },
      { id: 2, latitude: -1.30, longitude: 36.83, estimatedWeightKg: 5, status: "assigned", createdAt: new Date("2026-01-02") },
      { id: 3, latitude: -1.31, longitude: 36.84, estimatedWeightKg: 3, status: "assigned", createdAt: new Date("2026-01-03") },
    ], profile);
    expect(plan.plannedLoadKg).toBeLessThanOrEqual(profile.capacityKg);
    expect(plan.deferredStops.length).toBeGreaterThan(0);
  });
  it("reports transparent route-time assumptions", () => {
    const plan = optimizeCollectorRoute([{ id: 1, latitude: -1.29, longitude: 36.82, estimatedWeightKg: 2, status: "assigned", createdAt: new Date() }], profile);
    expect(plan.assumptions.averageSpeedKph).toBe(20);
    expect(plan.estimatedRouteMinutes).toBe(5);
  });
});
