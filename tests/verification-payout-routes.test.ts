/**
 * Deterministic unit tests for:
 *  1. Collection verification value and reward calculation
 *  2. M-Pesa B2C payout credential readiness
 *  3. Route-plan optimisation (greedy nearest-neighbour, capacity + time constraints)
 *
 * These tests run without a database or network — they exercise pure business logic.
 */

import { describe, expect, it } from "vitest";

// ---------------------------------------------------------------------------
// 1. Collection verification — value and reward re-calculation
// ---------------------------------------------------------------------------
describe("collection verification calculations", () => {
  function calcVerification(input: {
    estimatedWeightKg: number;
    estimatedValueKes: number;
    estimatedRewardPoints: number;
    measuredWeightKg: number;
  }) {
    const unitRate =
      input.estimatedWeightKg > 0
        ? input.estimatedValueKes / input.estimatedWeightKg
        : 0;
    const verifiedValueKes =
      Math.round(input.measuredWeightKg * unitRate * 100) / 100;
    const rewardPoints =
      input.estimatedWeightKg > 0
        ? Math.max(0, Math.round((input.estimatedRewardPoints / input.estimatedWeightKg) * input.measuredWeightKg))
        : 0;
    return { verifiedValueKes, rewardPoints };
  }

  it("scales value and points linearly when measured weight equals estimate", () => {
    const result = calcVerification({
      estimatedWeightKg: 5,
      estimatedValueKes: 140,
      estimatedRewardPoints: 50,
      measuredWeightKg: 5,
    });
    expect(result.verifiedValueKes).toBe(140);
    expect(result.rewardPoints).toBe(50);
  });

  it("reduces value and points proportionally when weight is lower than estimate", () => {
    const result = calcVerification({
      estimatedWeightKg: 10,
      estimatedValueKes: 280,
      estimatedRewardPoints: 100,
      measuredWeightKg: 5,
    });
    expect(result.verifiedValueKes).toBe(140);
    expect(result.rewardPoints).toBe(50);
  });

  it("increases value and points proportionally when weight exceeds estimate", () => {
    const result = calcVerification({
      estimatedWeightKg: 4,
      estimatedValueKes: 112,
      estimatedRewardPoints: 40,
      measuredWeightKg: 6,
    });
    expect(result.verifiedValueKes).toBe(168);
    expect(result.rewardPoints).toBe(60);
  });

  it("returns zero value when estimated weight is zero (avoids division by zero)", () => {
    const result = calcVerification({
      estimatedWeightKg: 0,
      estimatedValueKes: 100,
      estimatedRewardPoints: 10,
      measuredWeightKg: 3,
    });
    expect(result.verifiedValueKes).toBe(0);
  });

  it("clamps reward points to zero when estimated weight is zero (avoids NaN)", () => {
    const result = calcVerification({
      estimatedWeightKg: 0,
      estimatedValueKes: 0,
      estimatedRewardPoints: 0,
      measuredWeightKg: 5,
    });
    expect(result.rewardPoints).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 2. M-Pesa B2C readiness detection
// ---------------------------------------------------------------------------
describe("M-Pesa B2C readiness", () => {
  function getB2cReadiness(env: Record<string, string | undefined>) {
    const shortcode = env.MPESA_B2C_SHORTCODE ?? env.MPESA_SHORTCODE;
    const configured = Boolean(
      env.MPESA_CONSUMER_KEY &&
        env.MPESA_CONSUMER_SECRET &&
        shortcode &&
        env.MPESA_CALLBACK_BASE_URL &&
        env.MPESA_B2C_INITIATOR_NAME &&
        env.MPESA_B2C_SECURITY_CREDENTIAL,
    );
    return {
      configured,
      shortcodeSuffix: shortcode ? shortcode.slice(-4) : null,
      environment: env.MPESA_ENVIRONMENT ?? "sandbox",
    };
  }

  it("reports not configured when all env vars are absent", () => {
    expect(getB2cReadiness({}).configured).toBe(false);
  });

  it("reports not configured when any required var is missing", () => {
    const partial = {
      MPESA_CONSUMER_KEY: "key",
      MPESA_CONSUMER_SECRET: "secret",
      MPESA_SHORTCODE: "174379",
      MPESA_CALLBACK_BASE_URL: "https://example.com",
      // MPESA_B2C_INITIATOR_NAME missing
      MPESA_B2C_SECURITY_CREDENTIAL: "cred",
    };
    expect(getB2cReadiness(partial).configured).toBe(false);
  });

  it("reports configured when all required vars are present", () => {
    const full = {
      MPESA_CONSUMER_KEY: "key",
      MPESA_CONSUMER_SECRET: "secret",
      MPESA_SHORTCODE: "174379",
      MPESA_CALLBACK_BASE_URL: "https://example.com",
      MPESA_B2C_INITIATOR_NAME: "initiator",
      MPESA_B2C_SECURITY_CREDENTIAL: "cred",
    };
    const result = getB2cReadiness(full);
    expect(result.configured).toBe(true);
    expect(result.shortcodeSuffix).toBe("4379");
    expect(result.environment).toBe("sandbox");
  });

  it("uses B2C-specific shortcode over the shared shortcode when both are set", () => {
    const env = {
      MPESA_CONSUMER_KEY: "key",
      MPESA_CONSUMER_SECRET: "secret",
      MPESA_SHORTCODE: "111111",
      MPESA_B2C_SHORTCODE: "600000",
      MPESA_CALLBACK_BASE_URL: "https://example.com",
      MPESA_B2C_INITIATOR_NAME: "initiator",
      MPESA_B2C_SECURITY_CREDENTIAL: "cred",
    };
    const result = getB2cReadiness(env);
    expect(result.shortcodeSuffix).toBe("0000");
  });

  it("reflects production environment label from env var", () => {
    const env = {
      MPESA_CONSUMER_KEY: "k",
      MPESA_CONSUMER_SECRET: "s",
      MPESA_SHORTCODE: "174379",
      MPESA_CALLBACK_BASE_URL: "https://prod.example.com",
      MPESA_B2C_INITIATOR_NAME: "i",
      MPESA_B2C_SECURITY_CREDENTIAL: "c",
      MPESA_ENVIRONMENT: "production",
    };
    expect(getB2cReadiness(env).environment).toBe("production");
  });
});

// ---------------------------------------------------------------------------
// 3. Route optimisation — greedy nearest-neighbour algorithm
// ---------------------------------------------------------------------------
describe("route plan optimisation", () => {
  type Stop = { id: number; lat: number; lon: number; weightKg: number };

  function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function optimiseRoute(input: {
    startLat: number;
    startLon: number;
    capacityKg: number;
    timeBudgetMinutes: number;
    avgSpeedKmh: number;
    stops: Stop[];
  }) {
    let remainingCapacity = input.capacityKg;
    let remainingMinutes = input.timeBudgetMinutes;
    let curLat = input.startLat;
    let curLon = input.startLon;

    const remaining = [...input.stops];
    const included: Array<{ stopId: number; order: number; weightKg: number; legMinutes: number }> = [];
    const deferred: Stop[] = [];

    while (remaining.length > 0) {
      let bestIdx = -1;
      let bestDist = Infinity;

      for (let i = 0; i < remaining.length; i++) {
        const s = remaining[i]!;
        const dist = haversineKm(curLat, curLon, s.lat, s.lon);
        const legMin = Math.ceil((dist / input.avgSpeedKmh) * 60);
        if (s.weightKg <= remainingCapacity && legMin <= remainingMinutes && dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }

      if (bestIdx === -1) {
        deferred.push(...remaining.splice(0));
        break;
      }

      const chosen = remaining.splice(bestIdx, 1)[0]!;
      const legMin = Math.ceil((bestDist / input.avgSpeedKmh) * 60);
      included.push({ stopId: chosen.id, order: included.length + 1, weightKg: chosen.weightKg, legMinutes: legMin });
      remainingCapacity -= chosen.weightKg;
      remainingMinutes -= legMin;
      curLat = chosen.lat;
      curLon = chosen.lon;
    }

    return { included, deferred, capacityReserve: remainingCapacity, timeReserve: remainingMinutes };
  }

  // Stops placed on a simple east-west line in Nairobi area.
  const nairobi = { lat: -1.2921, lon: 36.8219 };
  const stop1: Stop = { id: 1, lat: -1.292, lon: 36.823, weightKg: 5 };  // ~0.1 km east
  const stop2: Stop = { id: 2, lat: -1.292, lon: 36.84, weightKg: 3 };   // ~2 km east
  const stop3: Stop = { id: 3, lat: -1.292, lon: 36.87, weightKg: 8 };   // ~5 km east (heavy)

  it("includes all stops when capacity and time are sufficient", () => {
    const result = optimiseRoute({
      startLat: nairobi.lat,
      startLon: nairobi.lon,
      capacityKg: 20,
      timeBudgetMinutes: 120,
      avgSpeedKmh: 20,
      stops: [stop1, stop2, stop3],
    });
    expect(result.included).toHaveLength(3);
    expect(result.deferred).toHaveLength(0);
  });

  it("visits nearest stop first (greedy order)", () => {
    const result = optimiseRoute({
      startLat: nairobi.lat,
      startLon: nairobi.lon,
      capacityKg: 20,
      timeBudgetMinutes: 120,
      avgSpeedKmh: 20,
      stops: [stop3, stop2, stop1], // deliberately reversed
    });
    // stop1 is closest to origin, should be first
    expect(result.included[0]!.stopId).toBe(stop1.id);
  });

  it("defers stops that exceed remaining capacity", () => {
    const result = optimiseRoute({
      startLat: nairobi.lat,
      startLon: nairobi.lon,
      capacityKg: 8,        // only enough for stop1 + stop2 (5+3)
      timeBudgetMinutes: 120,
      avgSpeedKmh: 20,
      stops: [stop1, stop2, stop3],
    });
    expect(result.deferred.map((s) => s.id)).toContain(stop3.id); // 8 kg overflows
    expect(result.included.map((s) => s.stopId)).not.toContain(stop3.id);
  });

  it("defers stops that exceed remaining time budget", () => {
    const result = optimiseRoute({
      startLat: nairobi.lat,
      startLon: nairobi.lon,
      capacityKg: 20,
      timeBudgetMinutes: 5,  // very tight — only the nearest stop can fit
      avgSpeedKmh: 20,
      stops: [stop1, stop2, stop3],
    });
    // stop3 is 5 km away at 20 km/h → 15 min, which exceeds budget after stop1
    expect(result.included.length).toBeLessThan(3);
    expect(result.deferred.length).toBeGreaterThan(0);
  });

  it("returns empty included list when no stops fit at all", () => {
    const result = optimiseRoute({
      startLat: nairobi.lat,
      startLon: nairobi.lon,
      capacityKg: 1,   // every stop weighs more than 1 kg
      timeBudgetMinutes: 0,
      avgSpeedKmh: 20,
      stops: [stop1, stop2, stop3],
    });
    expect(result.included).toHaveLength(0);
    expect(result.deferred).toHaveLength(3);
  });

  it("correctly accumulates plannedLoadKg across included stops", () => {
    const result = optimiseRoute({
      startLat: nairobi.lat,
      startLon: nairobi.lon,
      capacityKg: 20,
      timeBudgetMinutes: 120,
      avgSpeedKmh: 20,
      stops: [stop1, stop2],
    });
    const totalLoad = result.included.reduce((sum, s) => sum + s.weightKg, 0);
    expect(totalLoad).toBe(stop1.weightKg + stop2.weightKg);
  });

  it("capacity reserve reflects weight consumed by included stops", () => {
    const capacity = 20;
    const result = optimiseRoute({
      startLat: nairobi.lat,
      startLon: nairobi.lon,
      capacityKg: capacity,
      timeBudgetMinutes: 120,
      avgSpeedKmh: 20,
      stops: [stop1, stop2],
    });
    const consumed = result.included.reduce((sum, s) => sum + s.weightKg, 0);
    expect(result.capacityReserve).toBeCloseTo(capacity - consumed, 5);
  });
});
