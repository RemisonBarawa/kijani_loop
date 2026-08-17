import crypto from "crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { COOKIE_NAME } from "../shared/const.js";
import { userRoles, type UserRole } from "../drizzle/schema";
import * as db from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { sdk } from "./_core/sdk";
import { sendVerificationSms } from "./integrations/africas-talking";
import { initiateB2CPayout, initiateStkPush } from "./integrations/mpesa";

const roleSchema = z.enum(userRoles);
const phoneSchema = z.string().trim().regex(/^\+?[1-9]\d{7,14}$/, "Use an international phone format, for example +254712345678");
const normalizePhone = (phone: string) => phone.startsWith("+") ? phone : `+${phone}`;
const codeHash = (code: string) => crypto.createHash("sha256").update(code).digest("hex");
function requireRole(role: UserRole, allowed: UserRole[]) { if (!allowed.includes(role)) throw new TRPCError({ code: "FORBIDDEN", message: "Your selected role cannot perform this action" }); }

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => { const cookieOptions = getSessionCookieOptions(ctx.req); ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 }); return { success: true } as const; }),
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
    collectors: protectedProcedure.query(({ ctx }) => { requireRole(ctx.user.role, ["admin", "county_officer", "collector"]); return db.listEligibleCollectors(); }),
  }),
  pickups: router({
    list: protectedProcedure.query(({ ctx }) => db.listPickupsForUser(ctx.user.id, ctx.user.role)),
    create: protectedProcedure.input(z.object({ label: z.string().min(2).max(96), formattedAddress: z.string().min(5).max(255), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180), materialType: z.string().min(2).max(64), estimatedWeightKg: z.number().positive().max(1000), estimatedValueKes: z.number().nonnegative(), rewardPoints: z.number().int().nonnegative(), pickupWindow: z.string().min(4).max(128) })).mutation(async ({ ctx, input }) => db.createPickup({ citizenUserId: ctx.user.id, ...input })),
    assign: protectedProcedure.input(z.object({ pickupId: z.number().int().positive(), collectorUserId: z.number().int().positive(), routeOrder: z.number().int().positive().optional() })).mutation(async ({ ctx, input }) => { requireRole(ctx.user.role, ["admin", "county_officer", "collector"]); return db.assignCollector({ ...input, assignedByUserId: ctx.user.id }); }),
    updateStatus: protectedProcedure.input(z.object({ pickupId: z.number().int().positive(), status: z.enum(["en_route", "collected", "cancelled"]), message: z.string().min(3).max(255) })).mutation(async ({ ctx, input }) => { requireRole(ctx.user.role, ["admin", "county_officer", "collector"]); return db.updatePickupStatus({ ...input, actorUserId: ctx.user.id }); }),
    verifyCollection: protectedProcedure.input(z.object({ pickupId: z.number().int().positive(), verifiedWeightKg: z.number().positive().max(1000), verifiedValueKes: z.number().nonnegative().max(1000000), imageBase64: z.string().min(20).max(7_000_000), mimeType: z.enum(["image/jpeg", "image/png"]), note: z.string().max(255).optional() })).mutation(async ({ ctx, input }) => { requireRole(ctx.user.role, ["collector", "admin", "county_officer"]); return db.completePickupWithEvidence({ ...input, collectorUserId: ctx.user.id }); }),
    evidence: protectedProcedure.input(z.object({ pickupId: z.number().int().positive() })).query(async ({ ctx, input }) => { const pickup = await db.getPickupById(input.pickupId); if (!pickup) throw new TRPCError({ code: "NOT_FOUND", message: "Pickup not found" }); const allowed = ctx.user.role === "admin" || ctx.user.role === "county_officer" || pickup.citizenUserId === ctx.user.id || pickup.collectorUserId === ctx.user.id; if (!allowed) throw new TRPCError({ code: "FORBIDDEN", message: "You cannot view this collection evidence" }); return db.listPickupEvidence(input.pickupId); }),
  }),
  routes: router({
    plan: protectedProcedure.query(async ({ ctx }) => { requireRole(ctx.user.role, ["collector", "admin", "county_officer"]); return db.getCollectorRoutePlan(ctx.user.id); }),
    profile: protectedProcedure.query(async ({ ctx }) => { requireRole(ctx.user.role, ["collector", "admin", "county_officer"]); return db.getCollectorRouteProfile(ctx.user.id); }),
    updateProfile: protectedProcedure.input(z.object({ capacityKg: z.number().positive().max(2000), averageSpeedKph: z.number().positive().max(120), serviceMinutesPerStop: z.number().int().positive().max(90) })).mutation(async ({ ctx, input }) => { requireRole(ctx.user.role, ["collector", "admin", "county_officer"]); return db.updateCollectorRouteProfile({ collectorUserId: ctx.user.id, ...input }); }),
  }),
  settlements: router({
    list: protectedProcedure.query(({ ctx }) => db.listSettlementsForUser(ctx.user.id)),
    requestCollection: protectedProcedure.input(z.object({ pickupId: z.number().int().positive().optional(), amountKes: z.number().positive().max(150000), phone: phoneSchema, accountReference: z.string().min(3).max(32) })).mutation(async ({ ctx, input }) => {
      const settlement = await db.createSettlement({ pickupId: input.pickupId, userId: ctx.user.id, phone: normalizePhone(input.phone), direction: "collection", amountKes: input.amountKes, narrative: "Mobile-money payment requested" });
      if (!settlement) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Could not open settlement ledger" });
      try { const response = await initiateStkPush({ phone: normalizePhone(input.phone), amountKes: input.amountKes, accountReference: input.accountReference, description: "Kijani Loop settlement" }); return db.markSettlementInitiated(settlement.id, { merchantRequestId: response.MerchantRequestID, checkoutRequestId: response.CheckoutRequestID }); } catch (error) { throw new TRPCError({ code: "BAD_GATEWAY", message: error instanceof Error ? error.message : "M-Pesa request failed" }); }
    }),
    requestPayout: protectedProcedure.input(z.object({ pickupId: z.number().int().positive().optional(), amountKes: z.number().positive().max(150000), phone: phoneSchema, accountReference: z.string().min(3).max(32), remarks: z.string().min(3).max(100).default("Kijani Loop materials payout") })).mutation(async ({ ctx, input }) => {
      requireRole(ctx.user.role, ["citizen", "recycler", "admin", "county_officer"]);
      const settlement = await db.createSettlement({ pickupId: input.pickupId, userId: ctx.user.id, phone: normalizePhone(input.phone), direction: "payout", amountKes: input.amountKes, narrative: "B2C payout requested" });
      if (!settlement) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Could not open payout ledger entry" });
      try { const response = await initiateB2CPayout({ phone: normalizePhone(input.phone), amountKes: input.amountKes, accountReference: input.accountReference, remarks: input.remarks }); return db.markB2CPayoutInitiated(settlement.id, { conversationId: response.ConversationID, originatorConversationId: response.OriginatorConversationID }); } catch (error) { throw new TRPCError({ code: "BAD_GATEWAY", message: error instanceof Error ? error.message : "M-Pesa B2C payout was not accepted" }); }
    }),
  }),
});
export type AppRouter = typeof appRouter;
