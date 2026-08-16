import { describe, expect, it } from "vitest";
import { estimatePickup } from "../lib/circular-data";
describe("pickup estimates", () => { it("prices plastic and awards ten points per kilogram", () => expect(estimatePickup("Plastic", 5)).toEqual({ valueKes: 140, points: 50 })); it("prices metal above paper", () => expect(estimatePickup("Metal", 2).valueKes).toBeGreaterThan(estimatePickup("Paper", 2).valueKes)); });
