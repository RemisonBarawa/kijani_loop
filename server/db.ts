import { and, desc, eq, gt, isNull, or, type InferSelectModel } from "drizzle-orm";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import {
  addresses,
  collectionProofs,
  collectorAssignments,
  collectorCapacityProfiles,
  type InsertUser,
  phoneVerificationCodes,
  pickupEvents,
  pickupRequests,
  routePlans,
  routePlanStops,
  settlements,
  settlementLedgerEntries,
  type PickupStatus,
  type SettlementStatus,
  type UserRole,
  users,
  weightRecords,
} from "../drizzle/schema";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch {
      _db = null;
    }
  }
  return _db;
}

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("Database is unavailable");
  return db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required");
  const db = await getDb();
  if (!db) return;
  const values: InsertUser = { openId: user.openId, lastSignedIn: user.lastSignedIn ?? new Date() };
  const updateSet: Record<string, unknown> = { lastSignedIn: values.lastSignedIn };
  for (const field of ["name", "email", "phone", "loginMethod", "role", "onboardingComplete"] as const) {
    if (user[field] !== undefined) {
      (values as any)[field] = user[field];
      updateSet[field] = user[field];
    }
  }
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export async function getUserById(id: number) {
  const db = await requireDb();
  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result[0];
}

export async function getUserByPhone(phone: string) {
  const db = await requireDb();
  const result = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
  return result[0];
}

export async function createOrUpdatePhoneUser(phone: string, role: UserRole, name?: string) {
  const openId = `phone:${phone}`;
  await upsertUser({ openId, phone, name: name ?? null, loginMethod: "phone", role, onboardingComplete: true, lastSignedIn: new Date() });
  const user = await getUserByOpenId(openId);
  if (!user) throw new Error("Phone account could not be provisioned");
  return user;
}

export async function createPhoneVerificationCode(phone: string, codeHash: string, expiresAt: Date) {
  const db = await requireDb();
  await db.insert(phoneVerificationCodes).values({ phone, codeHash, expiresAt });
}

export async function consumePhoneVerificationCode(phone: string, codeHash: string) {
  const db = await requireDb();
  const result = await db
    .select()
    .from(phoneVerificationCodes)
    .where(and(eq(phoneVerificationCodes.phone, phone), eq(phoneVerificationCodes.codeHash, codeHash), isNull(phoneVerificationCodes.consumedAt), gt(phoneVerificationCodes.expiresAt, new Date())))
    .orderBy(desc(phoneVerificationCodes.createdAt))
    .limit(1);
  const code = result[0];
  if (!code) return false;
  await db.update(phoneVerificationCodes).set({ consumedAt: new Date() }).where(eq(phoneVerificationCodes.id, code.id));
  return true;
}

export async function listEligibleCollectors() {
  const db = await requireDb();
  return db.select({ id: users.id, name: users.name, phone: users.phone }).from(users).where(eq(users.role, "collector"));
}

export async function createPickup(input: {
  citizenUserId: number;
  label: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  materialType: string;
  estimatedWeightKg: number;
  estimatedValueKes: number;
  rewardPoints: number;
  pickupWindow: string;
}) {
  const db = await requireDb();
  const addressResult = await db.insert(addresses).values({
    userId: input.citizenUserId,
    label: input.label,
    formattedAddress: input.formattedAddress,
    latitude: input.latitude,
    longitude: input.longitude,
  });
  const addressId = Number((addressResult as any).insertId);
  const pickupResult = await db.insert(pickupRequests).values({
    citizenUserId: input.citizenUserId,
    addressId,
    materialType: input.materialType,
    estimatedWeightKg: input.estimatedWeightKg,
    estimatedValueKes: input.estimatedValueKes,
    rewardPoints: input.rewardPoints,
    pickupWindow: input.pickupWindow,
  });
  const pickupId = Number((pickupResult as any).insertId);
  await db.insert(pickupEvents).values({ pickupId, actorUserId: input.citizenUserId, eventType: "requested", message: "Pickup request submitted" });
  return getPickupById(pickupId);
}

const pickupProjection = {
  id: pickupRequests.id,
  status: pickupRequests.status,
  materialType: pickupRequests.materialType,
  estimatedWeightKg: pickupRequests.estimatedWeightKg,
  estimatedValueKes: pickupRequests.estimatedValueKes,
  verifiedWeightKg: pickupRequests.verifiedWeightKg,
  verifiedValueKes: pickupRequests.verifiedValueKes,
  verifiedAt: pickupRequests.verifiedAt,
  payoutEligible: pickupRequests.payoutEligible,
  rewardPoints: pickupRequests.rewardPoints,
  pickupWindow: pickupRequests.pickupWindow,
  createdAt: pickupRequests.createdAt,
  citizenUserId: pickupRequests.citizenUserId,
  collectorUserId: pickupRequests.collectorUserId,
  addressLabel: addresses.label,
  formattedAddress: addresses.formattedAddress,
  latitude: addresses.latitude,
  longitude: addresses.longitude,
  collectorName: users.name,
};

export async function getPickupById(id: number) {
  const db = await requireDb();
  const result = await db
    .select(pickupProjection)
    .from(pickupRequests)
    .innerJoin(addresses, eq(pickupRequests.addressId, addresses.id))
    .leftJoin(users, eq(pickupRequests.collectorUserId, users.id))
    .where(eq(pickupRequests.id, id))
    .limit(1);
  return result[0];
}

export async function getPickupDetail(id: number) {
  const db = await requireDb();
  const pickup = await getPickupById(id);
  if (!pickup) return undefined;
  const [proofs, weights, events] = await Promise.all([
    db.select().from(collectionProofs).where(eq(collectionProofs.pickupId, id)).orderBy(desc(collectionProofs.createdAt)),
    db.select().from(weightRecords).where(eq(weightRecords.pickupId, id)).orderBy(desc(weightRecords.createdAt)),
    db
      .select({ id: pickupEvents.id, eventType: pickupEvents.eventType, message: pickupEvents.message, createdAt: pickupEvents.createdAt, actorName: users.name })
      .from(pickupEvents)
      .leftJoin(users, eq(pickupEvents.actorUserId, users.id))
      .where(eq(pickupEvents.pickupId, id))
      .orderBy(desc(pickupEvents.createdAt)),
  ]);
  return { ...pickup, proofs, weights, events };
}

export async function listPickupsForUser(userId: number, role: UserRole) {
  const db = await requireDb();
  const where = role === "collector"
    ? eq(pickupRequests.collectorUserId, userId)
    : role === "admin" || role === "county_officer"
      ? undefined
      : eq(pickupRequests.citizenUserId, userId);
  const query = db
    .select(pickupProjection)
    .from(pickupRequests)
    .innerJoin(addresses, eq(pickupRequests.addressId, addresses.id))
    .leftJoin(users, eq(pickupRequests.collectorUserId, users.id));
  return where ? query.where(where).orderBy(desc(pickupRequests.createdAt)) : query.orderBy(desc(pickupRequests.createdAt));
}

export async function assignCollector(input: { pickupId: number; collectorUserId: number; assignedByUserId: number; routeOrder?: number }) {
  const db = await requireDb();
  await db.update(pickupRequests).set({ collectorUserId: input.collectorUserId, status: "assigned" }).where(eq(pickupRequests.id, input.pickupId));
  await db.insert(collectorAssignments).values({ pickupId: input.pickupId, collectorUserId: input.collectorUserId, assignedByUserId: input.assignedByUserId, routeOrder: input.routeOrder });
  await db.insert(pickupEvents).values({ pickupId: input.pickupId, actorUserId: input.assignedByUserId, eventType: "assigned", message: "Collector assigned" });
  return getPickupById(input.pickupId);
}

export async function updatePickupStatus(input: { pickupId: number; actorUserId: number; status: PickupStatus; message: string }) {
  const db = await requireDb();
  await db.update(pickupRequests).set({ status: input.status }).where(eq(pickupRequests.id, input.pickupId));
  await db.insert(pickupEvents).values({ pickupId: input.pickupId, actorUserId: input.actorUserId, eventType: input.status, message: input.message });
  return getPickupById(input.pickupId);
}

export async function recordCollectionVerification(input: {
  pickupId: number;
  verifiedByUserId: number;
  measuredWeightKg: number;
  verifiedValueKes: number;
  rewardPoints: number;
  proof: { storageKey: string; proofUrl: string; contentType: string; capturedAt?: Date };
}) {
  const db = await requireDb();
  await db.transaction(async (tx: MySql2Database) => {
    await tx.insert(collectionProofs).values({
      pickupId: input.pickupId,
      uploadedByUserId: input.verifiedByUserId,
      storageKey: input.proof.storageKey,
      proofUrl: input.proof.proofUrl,
      contentType: input.proof.contentType,
      capturedAt: input.proof.capturedAt ?? new Date(),
    });
    await tx.insert(weightRecords).values({
      pickupId: input.pickupId,
      verifiedByUserId: input.verifiedByUserId,
      measuredWeightKg: input.measuredWeightKg,
      verifiedValueKes: input.verifiedValueKes,
      rewardPoints: input.rewardPoints,
    });
    await tx.update(pickupRequests).set({
      status: "collected",
      verifiedWeightKg: input.measuredWeightKg,
      verifiedValueKes: input.verifiedValueKes,
      verifiedAt: new Date(),
      payoutEligible: true,
    }).where(eq(pickupRequests.id, input.pickupId));
    await tx.insert(pickupEvents).values({
      pickupId: input.pickupId,
      actorUserId: input.verifiedByUserId,
      eventType: "collection_verified",
      message: `Verified ${input.measuredWeightKg.toFixed(2)} kg with proof of collection`,
    });
  });
  return getPickupDetail(input.pickupId);
}

export async function getCollectorCapacityProfile(collectorUserId: number) {
  const db = await requireDb();
  const result = await db.select().from(collectorCapacityProfiles).where(eq(collectorCapacityProfiles.collectorUserId, collectorUserId)).limit(1);
  return result[0] ?? { collectorUserId, capacityKg: 100, routeTimeBudgetMinutes: 480, currentLatitude: null, currentLongitude: null };
}

export async function upsertCollectorCapacityProfile(input: {
  collectorUserId: number;
  capacityKg: number;
  routeTimeBudgetMinutes: number;
  currentLatitude?: number;
  currentLongitude?: number;
}) {
  const db = await requireDb();
  await db.insert(collectorCapacityProfiles).values(input).onDuplicateKeyUpdate({ set: { capacityKg: input.capacityKg, routeTimeBudgetMinutes: input.routeTimeBudgetMinutes, currentLatitude: input.currentLatitude ?? null, currentLongitude: input.currentLongitude ?? null } });
  return getCollectorCapacityProfile(input.collectorUserId);
}

export async function listOpenPickupsForCollector(collectorUserId: number) {
  const db = await requireDb();
  return db
    .select(pickupProjection)
    .from(pickupRequests)
    .innerJoin(addresses, eq(pickupRequests.addressId, addresses.id))
    .leftJoin(users, eq(pickupRequests.collectorUserId, users.id))
    .where(and(eq(pickupRequests.collectorUserId, collectorUserId), or(eq(pickupRequests.status, "assigned"), eq(pickupRequests.status, "en_route"))))
    .orderBy(desc(pickupRequests.createdAt));
}

export async function saveRoutePlan(input: {
  collectorUserId: number;
  capacityKg: number;
  plannedLoadKg: number;
  totalTravelMinutes: number;
  timeBudgetMinutes: number;
  stops: Array<{ pickupId: number; routeOrder: number; plannedWeightKg: number; legTravelMinutes: number }>;
}) {
  const db = await requireDb();
  await db.transaction(async (tx: MySql2Database) => {
    await tx.update(routePlans).set({ status: "superseded" }).where(and(eq(routePlans.collectorUserId, input.collectorUserId), eq(routePlans.status, "active")));
    const result = await tx.insert(routePlans).values({
      collectorUserId: input.collectorUserId,
      capacityKg: input.capacityKg,
      plannedLoadKg: input.plannedLoadKg,
      totalTravelMinutes: input.totalTravelMinutes,
      timeBudgetMinutes: input.timeBudgetMinutes,
    });
    const routePlanId = Number((result as any).insertId);
    if (input.stops.length) {
      await tx.insert(routePlanStops).values(input.stops.map((stop) => ({ ...stop, routePlanId })));
    }
  });
  return getLatestRoutePlan(input.collectorUserId);
}

export async function getLatestRoutePlan(collectorUserId: number) {
  const db = await requireDb();
  const plan = (await db.select().from(routePlans).where(and(eq(routePlans.collectorUserId, collectorUserId), eq(routePlans.status, "active"))).orderBy(desc(routePlans.generatedAt)).limit(1))[0];
  if (!plan) return undefined;
  const stops = await db
    .select({ id: routePlanStops.id, pickupId: routePlanStops.pickupId, routeOrder: routePlanStops.routeOrder, plannedWeightKg: routePlanStops.plannedWeightKg, legTravelMinutes: routePlanStops.legTravelMinutes, status: routePlanStops.status, addressLabel: addresses.label, formattedAddress: addresses.formattedAddress, materialType: pickupRequests.materialType, latitude: addresses.latitude, longitude: addresses.longitude })
    .from(routePlanStops)
    .innerJoin(pickupRequests, eq(routePlanStops.pickupId, pickupRequests.id))
    .innerJoin(addresses, eq(pickupRequests.addressId, addresses.id))
    .where(eq(routePlanStops.routePlanId, plan.id))
    .orderBy(routePlanStops.routeOrder);
  return { ...plan, stops };
}

export async function createSettlement(input: { pickupId?: number; userId: number; phone: string; direction: "collection" | "payout"; amountKes: number; narrative: string }) {
  const db = await requireDb();
  const result = await db.insert(settlements).values({ pickupId: input.pickupId, userId: input.userId, phone: input.phone, direction: input.direction, amountKes: input.amountKes, status: "pending" });
  const settlementId = Number((result as any).insertId);
  await db.insert(settlementLedgerEntries).values({ settlementId, entryType: "created", amountKes: input.amountKes, narrative: input.narrative });
  return getSettlementById(settlementId);
}

export async function getSettlementById(id: number) {
  const db = await requireDb();
  const result = await db.select().from(settlements).where(eq(settlements.id, id)).limit(1);
  return result[0];
}

export async function listSettlementsForUser(userId: number, role: UserRole) {
  const db = await requireDb();
  const where = role === "admin" || role === "county_officer" ? undefined : eq(settlements.userId, userId);
  const query = db.select().from(settlements);
  return where ? query.where(where).orderBy(desc(settlements.createdAt)) : query.orderBy(desc(settlements.createdAt));
}

export async function markSettlementInitiated(id: number, ids: { merchantRequestId?: string; checkoutRequestId?: string }) {
  const db = await requireDb();
  await db.update(settlements).set({ status: "initiated", providerMerchantRequestId: ids.merchantRequestId, providerCheckoutRequestId: ids.checkoutRequestId }).where(eq(settlements.id, id));
  await db.insert(settlementLedgerEntries).values({ settlementId: id, entryType: "payment_initiated", amountKes: 0, narrative: "M-Pesa STK request initiated" });
  return getSettlementById(id);
}

export async function markB2cSettlementInitiated(id: number, ids: { conversationId?: string; originatorConversationId?: string }) {
  const db = await requireDb();
  await db.update(settlements).set({ status: "initiated", providerConversationId: ids.conversationId, providerOriginatorConversationId: ids.originatorConversationId }).where(eq(settlements.id, id));
  await db.insert(settlementLedgerEntries).values({ settlementId: id, entryType: "payout_initiated", amountKes: 0, narrative: "M-Pesa B2C payout accepted for processing" });
  return getSettlementById(id);
}

export async function resolveMpesaCallback(input: { checkoutRequestId: string; resultCode: number; resultDescription: string; receipt?: string }) {
  const db = await requireDb();
  const result = await db.select().from(settlements).where(eq(settlements.providerCheckoutRequestId, input.checkoutRequestId)).limit(1);
  const settlement = result[0];
  if (!settlement) throw new Error("Settlement not found for M-Pesa callback");
  const status: SettlementStatus = input.resultCode === 0 ? "confirmed" : "failed";
  await db.update(settlements).set({ status, providerResultCode: input.resultCode, providerResultDescription: input.resultDescription, providerReceipt: input.receipt, failureReason: input.resultCode === 0 ? null : input.resultDescription }).where(eq(settlements.id, settlement.id));
  await db.insert(settlementLedgerEntries).values({ settlementId: settlement.id, entryType: status === "confirmed" ? "payment_confirmed" : "payment_failed", amountKes: settlement.amountKes, narrative: input.resultCode === 0 ? "M-Pesa callback confirmed payment" : input.resultDescription });
  return getSettlementById(settlement.id);
}

export async function resolveMpesaB2cResult(input: { originatorConversationId: string; conversationId?: string; resultCode: number; resultDescription: string; receipt?: string }) {
  const db = await requireDb();
  const result = await db.select().from(settlements).where(eq(settlements.providerOriginatorConversationId, input.originatorConversationId)).limit(1);
  const settlement = result[0];
  if (!settlement) throw new Error("Payout settlement not found for M-Pesa result");
  const status: SettlementStatus = input.resultCode === 0 ? "confirmed" : "failed";
  await db.update(settlements).set({ status, providerConversationId: input.conversationId, providerResultCode: input.resultCode, providerResultDescription: input.resultDescription, providerReceipt: input.receipt, failureReason: input.resultCode === 0 ? null : input.resultDescription }).where(eq(settlements.id, settlement.id));
  await db.insert(settlementLedgerEntries).values({ settlementId: settlement.id, entryType: status === "confirmed" ? "payout_confirmed" : "payout_failed", amountKes: settlement.amountKes, narrative: input.resultCode === 0 ? "M-Pesa B2C result confirmed payout" : input.resultDescription });
  return getSettlementById(settlement.id);
}

export async function markSettlementFailed(id: number, reason: string) {
  const db = await requireDb();
  await db.update(settlements).set({ status: "failed", failureReason: reason }).where(eq(settlements.id, id));
  await db.insert(settlementLedgerEntries).values({ settlementId: id, entryType: "payment_failed", amountKes: 0, narrative: reason });
  return getSettlementById(id);
}

export async function getPayoutForPickupAndUser(pickupId: number, userId: number) {
  const db = await requireDb();
  const result = await db
    .select()
    .from(settlements)
    .where(and(eq(settlements.pickupId, pickupId), eq(settlements.userId, userId), eq(settlements.direction, "payout")))
    .orderBy(desc(settlements.createdAt))
    .limit(1);
  return result[0];
}

export async function markB2cSettlementManualReview(originatorConversationId: string, description: string) {
  const db = await requireDb();
  const result = await db.select().from(settlements).where(eq(settlements.providerOriginatorConversationId, originatorConversationId)).limit(1);
  const settlement = result[0];
  if (!settlement) throw new Error("Payout settlement not found for M-Pesa timeout");
  await db.update(settlements).set({ status: "manual_review", failureReason: description, providerResultDescription: description }).where(eq(settlements.id, settlement.id));
  await db.insert(settlementLedgerEntries).values({ settlementId: settlement.id, entryType: "payout_timeout", amountKes: settlement.amountKes, narrative: description });
  return getSettlementById(settlement.id);
}
