import crypto from "crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { COOKIE_NAME } from "../shared/const.js";
import { userRoles, type UserRole } from "../drizzle/schema";
import * as db from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { systemRouter } from "./_core/systemRouter";
import { sdk } from "./_core/sdk";
import { storagePut } from "./storage";
import { sendVerificationSms } from "./integrations/africas-talking";
import { getB2cReadiness, initiateB2cPayout, initiateStkPush } from "./integrations/mpesa";

const roleSchema = z.enum(userRoles);
const phoneSchema = z.string().trim().regex(/^\+?[1-9]\d{7,14}$/, "Use an international phone format, for example +254712345678");
const imageMimeSchema = z.enum(["image/jpeg", "image/png", "image/webp"]);
const normalizePhone = (phone: string) => phone.startsWith("+") ? phone : `+${phone}`;
const codeHash = (code: string) => crypto.createHash("sha256").update(code).digest("hex");

function requireRole(role: UserRole, allowed: UserRole[]) {
  if (!allowed.includes(role)) throw new TRPCError({ code: "FORBIDDEN", message: "Your selected role cannot perform this action" });
}

async function requirePickupOperator(input: { pickupId: number; actorUserId: number; role: UserRole }) {
  requireRole(input.role, ["admin", "county_officer", "collector"]);
  const pickup = await db.getPickupById(input.pickupId);
  if (!pickup) throw new TRPCError({ code: "NOT_FOUND", message: "Pickup not found" });
  if (input.role === "collector" && pickup.collectorUserId !== input.actorUserId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This pickup is not assigned to you" });
  }
  return pickup;
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  phoneAuth: router({
    requestCode: publicProcedure.input(z.object({ phone: phoneSchema })).mutation(async ({ input }) => {
      const phone = normalizePhone(input.phone);
      const code = crypto.randomInt(100000, 1000000).toString();
      await db.createPhoneVerificationCode(phone, codeHash(code), new Date(Date.now() + 10 * 60 * 1000));
      await sendVerificationSms(phone, code);
      return { delivered: true, expiresInSeconds: 600 };
    }),
    verifyCode: publicProcedure.input(z.object({ phone: phoneSchema, code: z.string().regex(/^\d{6}$/), role: roleSchema, name: z.string().trim().min(2).max(80).optional() })).mutation(async ({ input }) => {
      const phone = normalizePhone(input.phone);
      const valid = await db.consumePhoneVerificationCode(phone, codeHash(input.code));
      if (!valid) throw new TRPCError({ code: "UNAUTHORIZED", message: "That verification code is invalid or has expired" });
      const user = await db.createOrUpdatePhoneUser(phone, input.role, input.name);
      const sessionToken = await sdk.createSessionToken(user.openId, { name: user.name ?? phone });
      return { sessionToken, user };
    }),
  }),
  account: router({
    me: protectedProcedure.query(({ ctx }) => ctx.user),
    updateRole: protectedProcedure.input(z.object({ role: roleSchema })).mutation(async ({ ctx, input }) => {
      await db.upsertUser({ openId: ctx.user.openId, role: input.role, onboardingComplete: true, lastSignedIn: new Date() });
      return db.getUserByOpenId(ctx.user.openId);
    }),
    collectors: protectedProcedure.query(({ ctx }) => {
      requireRole(ctx.user.role, ["admin", "county_officer", "collector"]);
      return db.listEligibleCollectors();
    }),
  }),
  pickups: router({
    list: protectedProcedure.query(({ ctx }) => db.listPickupsForUser(ctx.user.id, ctx.user.role)),
    detail: protectedProcedure.input(z.object({ pickupId: z.number().int().positive() })).query(async ({ ctx, input }) => {
      const pickup = await db.getPickupById(input.pickupId);
      if (!pickup) throw new TRPCError({ code: "NOT_FOUND", message: "Pickup not found" });
      const visible = ctx.user.role === "admin" || ctx.user.role === "county_officer" || pickup.citizenUserId === ctx.user.id || pickup.collectorUserId === ctx.user.id;
      if (!visible) throw new TRPCError({ code: "FORBIDDEN", message: "This pickup is not available in your workspace" });
      return db.getPickupDetail(input.pickupId);
    }),
    create: protectedProcedure.input(z.object({ label: z.string().min(2).max(96), formattedAddress: z.string().min(5).max(255), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180), materialType: z.string().min(2).max(64), estimatedWeightKg: z.number().positive().max(1000), estimatedValueKes: z.number().nonnegative(), rewardPoints: z.number().int().nonnegative(), pickupWindow: z.string().min(4).max(128) })).mutation(async ({ ctx, input }) => db.createPickup({ citizenUserId: ctx.user.id, ...input })),
    assign: protectedProcedure.input(z.object({ pickupId: z.number().int().positive(), collectorUserId: z.number().int().positive(), routeOrder: z.number().int().positive().optional() })).mutation(async ({ ctx, input }) => {
      requireRole(ctx.user.role, ["admin", "county_officer", "collector"]);
      return db.assignCollector({ ...input, assignedByUserId: ctx.user.id });
    }),
    updateStatus: protectedProcedure.input(z.object({ pickupId: z.number().int().positive(), status: z.enum(["en_route", "collected", "cancelled"]), message: z.string().min(3).max(255) })).mutation(async ({ ctx, input }) => {
      await requirePickupOperator({ pickupId: input.pickupId, actorUserId: ctx.user.id, role: ctx.user.role });
      if (input.status === "collected") throw new TRPCError({ code: "BAD_REQUEST", message: "Use collection verification to complete a pickup" });
      return db.updatePickupStatus({ ...input, actorUserId: ctx.user.id });
    }),
    verifyCollection: protectedProcedure.input(z.object({
      pickupId: z.number().int().positive(),
      measuredWeightKg: z.number().positive().max(1000),
      imageBase64: z.string().min(32).max(7_000_000),
      contentType: imageMimeSchema,
      capturedAt: z.string().datetime().optional(),
    })).mutation(async ({ ctx, input }) => {
      const pickup = await requirePickupOperator({ pickupId: input.pickupId, actorUserId: ctx.user.id, role: ctx.user.role });
      if (pickup.status === "collected") throw new TRPCError({ code: "CONFLICT", message: "This pickup has already been verified" });
      const proofBytes = Buffer.from(input.imageBase64, "base64");
      if (!proofBytes.length || proofBytes.length > 5 * 1024 * 1024) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Collection proof must be an image smaller than 5 MB" });
      const extension = input.contentType === "image/png" ? "png" : input.contentType === "image/webp" ? "webp" : "jpg";
      const proof = await storagePut(`collection-proofs/pickup-${pickup.id}-${Date.now()}.${extension}`, proofBytes, input.contentType);
      const unitRate = pickup.estimatedWeightKg > 0 ? pickup.estimatedValueKes / pickup.estimatedWeightKg : 0;
      const verifiedValueKes = Math.round(input.measuredWeightKg * unitRate * 100) / 100;
      const rewardPoints = pickup.estimatedWeightKg > 0 ? Math.max(0, Math.round((pickup.rewardPoints / pickup.estimatedWeightKg) * input.measuredWeightKg)) : 0;
      return db.recordCollectionVerification({
        pickupId: pickup.id,
        verifiedByUserId: ctx.user.id,
        measuredWeightKg: input.measuredWeightKg,
        verifiedValueKes,
        rewardPoints,
        proof: { storageKey: proof.key, proofUrl: proof.url, contentType: input.contentType, capturedAt: input.capturedAt ? new Date(input.capturedAt) : undefined },
      });
    }),
  }),
  routes: router({
    capacity: protectedProcedure.query(async ({ ctx }) => {
      requireRole(ctx.user.role, ["admin", "county_officer", "collector"]);
      return db.getCollectorCapacityProfile(ctx.user.role === "collector" ? ctx.user.id : ctx.user.id);
    }),
    updateCapacity: protectedProcedure.input(z.object({ collectorUserId: z.number().int().positive().optional(), capacityKg: z.number().positive().max(5000), routeTimeBudgetMinutes: z.number().int().min(15).max(1440), currentLatitude: z.number().min(-90).max(90).optional(), currentLongitude: z.number().min(-180).max(180).optional() })).mutation(async ({ ctx, input }) => {
      requireRole(ctx.user.role, ["admin", "county_officer", "collector"]);
      const collectorUserId = input.collectorUserId ?? ctx.user.id;
      if (ctx.user.role === "collector" && collectorUserId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Collectors can only change their own route constraints" });
      return db.upsertCollectorCapacityProfile({ collectorUserId, capacityKg: input.capacityKg, routeTimeBudgetMinutes: input.routeTimeBudgetMinutes, currentLatitude: input.currentLatitude, currentLongitude: input.currentLongitude });
    }),
    currentPlan: protectedProcedure.input(z.object({ collectorUserId: z.number().int().positive().optional() }).optional()).query(async ({ ctx, input }) => {
      requireRole(ctx.user.role, ["admin", "county_officer", "collector"]);
      const collectorUserId = input?.collectorUserId ?? ctx.user.id;
      if (ctx.user.role === "collector" && collectorUserId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "This route plan is not available to you" });
      return db.getLatestRoutePlan(collectorUserId);
    }),
    optimizePlan: protectedProcedure
      .input(z.object({
        collectorUserId: z.number().int().positive().optional(),
        avgSpeedKmh: z.number().positive().max(120).default(20),
      }))
      .mutation(async ({ ctx, input }) => {
        requireRole(ctx.user.role, ["admin", "county_officer", "collector"]);
        const collectorUserId = input.collectorUserId ?? ctx.user.id;
        if (ctx.user.role === "collector" && collectorUserId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Collectors can only optimize their own route" });

        const [profile, openPickups] = await Promise.all([
          db.getCollectorCapacityProfile(collectorUserId),
          db.listOpenPickupsForCollector(collectorUserId),
        ]);

        if (!openPickups.length) throw new TRPCError({ code: "BAD_REQUEST", message: "No assigned pickups available to plan a route" });

        // Greedy nearest-neighbour with capacity and time-budget constraints.
        // Uses haversine distance to estimate travel time between stops.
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

        const startLat = profile.currentLatitude ?? openPickups[0]!.latitude;
        const startLon = profile.currentLongitude ?? openPickups[0]!.longitude;
        const avgSpeedKmh = input.avgSpeedKmh;

        let remainingCapacity = profile.capacityKg;
        let remainingMinutes = profile.routeTimeBudgetMinutes;
        let curLat = startLat;
        let curLon = startLon;

        const remaining = [...openPickups];
        const includedStops: Array<{ pickupId: number; routeOrder: number; plannedWeightKg: number; legTravelMinutes: number }> = [];
        const deferred: typeof openPickups = [];

        while (remaining.length > 0) {
          // Find nearest eligible stop.
          let bestIdx = -1;
          let bestDistKm = Infinity;
          for (let i = 0; i < remaining.length; i++) {
            const stop = remaining[i]!;
            const distKm = haversineKm(curLat, curLon, stop.latitude, stop.longitude);
            const legMinutes = Math.ceil((distKm / avgSpeedKmh) * 60);
            const weight = stop.estimatedWeightKg;
            if (weight <= remainingCapacity && legMinutes <= remainingMinutes && distKm < bestDistKm) {
              bestDistKm = distKm;
              bestIdx = i;
            }
          }

          if (bestIdx === -1) {
            // No more stops fit; remainder is deferred.
            deferred.push(...remaining.splice(0));
            break;
          }

          const chosen = remaining.splice(bestIdx, 1)[0]!;
          const legMinutes = Math.ceil((bestDistKm / avgSpeedKmh) * 60);
          includedStops.push({ pickupId: chosen.id, routeOrder: includedStops.length + 1, plannedWeightKg: chosen.estimatedWeightKg, legTravelMinutes: legMinutes });
          remainingCapacity -= chosen.estimatedWeightKg;
          remainingMinutes -= legMinutes;
          curLat = chosen.latitude;
          curLon = chosen.longitude;
        }

        if (!includedStops.length) throw new TRPCError({ code: "BAD_REQUEST", message: "No stops fit within the current capacity and time budget — adjust your route constraints and try again" });

        const totalTravelMinutes = includedStops.reduce((sum, s) => sum + s.legTravelMinutes, 0);
        const plannedLoadKg = includedStops.reduce((sum, s) => sum + s.plannedWeightKg, 0);

        const plan = await db.saveRoutePlan({
          collectorUserId,
          capacityKg: profile.capacityKg,
          plannedLoadKg,
          totalTravelMinutes,
          timeBudgetMinutes: profile.routeTimeBudgetMinutes,
          stops: includedStops,
        });

        return {
          plan,
          deferredCount: deferred.length,
          deferredPickupIds: deferred.map((p) => p.id),
          capacityReserveKg: Math.round((remainingCapacity) * 100) / 100,
          timeReserveMinutes: remainingMinutes,
        };
      }),
  }),
  settlements: router({
    list: protectedProcedure.query(({ ctx }) => db.listSettlementsForUser(ctx.user.id, ctx.user.role)),
    payoutReadiness: protectedProcedure.query(({ ctx }) => {
      requireRole(ctx.user.role, ["admin", "county_officer"]);
      return getB2cReadiness();
    }),
    requestCollection: protectedProcedure.input(z.object({ pickupId: z.number().int().positive().optional(), amountKes: z.number().positive().max(150000), phone: phoneSchema, accountReference: z.string().min(3).max(32) })).mutation(async ({ ctx, input }) => {
      const settlement = await db.createSettlement({ pickupId: input.pickupId, userId: ctx.user.id, phone: normalizePhone(input.phone), direction: "collection", amountKes: input.amountKes, narrative: "Mobile-money payment requested" });
      if (!settlement) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Could not open settlement ledger" });
      try {
        const response = await initiateStkPush({ phone: normalizePhone(input.phone), amountKes: input.amountKes, accountReference: input.accountReference, description: "Kijani Loop settlement" });
        return db.markSettlementInitiated(settlement.id, { merchantRequestId: response.MerchantRequestID, checkoutRequestId: response.CheckoutRequestID });
      } catch (error) {
        throw new TRPCError({ code: "BAD_GATEWAY", message: error instanceof Error ? error.message : "M-Pesa request failed" });
      }
    }),
    initiatePayout: protectedProcedure.input(z.object({ pickupId: z.number().int().positive(), recipientUserId: z.number().int().positive().optional(), amountKes: z.number().positive().max(150000).optional(), remarks: z.string().trim().min(3).max(100).default("Verified Kijani Loop collection payout") })).mutation(async ({ ctx, input }) => {
      requireRole(ctx.user.role, ["admin", "county_officer"]);
      const pickup = await db.getPickupById(input.pickupId);
      if (!pickup || pickup.status !== "collected" || !pickup.payoutEligible || !pickup.verifiedValueKes) throw new TRPCError({ code: "BAD_REQUEST", message: "Only a verified collection is eligible for a payout" });
      const recipientUserId = input.recipientUserId ?? pickup.citizenUserId;
      const recipient = await db.getUserById(recipientUserId);
      if (!recipient || (recipient.role !== "citizen" && recipient.role !== "recycler") || !recipient.phone) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a citizen or recycler with a verified M-Pesa phone number" });
      const amountKes = input.amountKes ?? pickup.verifiedValueKes;
      if (amountKes > pickup.verifiedValueKes) throw new TRPCError({ code: "BAD_REQUEST", message: "Payout cannot exceed the verified collection value" });
      const existing = await db.getPayoutForPickupAndUser(pickup.id, recipient.id);
      if (existing && ["pending", "initiated", "confirmed", "manual_review"].includes(existing.status)) throw new TRPCError({ code: "CONFLICT", message: "This verified collection already has a payout record for the selected recipient" });
      const settlement = await db.createSettlement({ pickupId: pickup.id, userId: recipient.id, phone: recipient.phone, direction: "payout", amountKes, narrative: `Verified collection payout initiated by ${ctx.user.name ?? "operator"}` });
      if (!settlement) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Could not open payout ledger" });
      try {
        const response = await initiateB2cPayout({ phone: recipient.phone, amountKes, remarks: input.remarks, occasion: `Pickup ${pickup.id}`, commandId: "BusinessPayment" });
        return db.markB2cSettlementInitiated(settlement.id, { conversationId: response.ConversationID, originatorConversationId: response.OriginatorConversationID });
      } catch (error) {
        await db.markSettlementFailed(settlement.id, error instanceof Error ? error.message : "M-Pesa B2C payout request failed");
        throw new TRPCError({ code: "BAD_GATEWAY", message: error instanceof Error ? error.message : "M-Pesa B2C payout request failed" });
      }
    }),
  }),
});

export type AppRouter = typeof appRouter;
