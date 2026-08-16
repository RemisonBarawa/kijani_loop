import { boolean, double, int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

export const userRoles = ["user", "admin", "citizen", "collector", "recycler", "county_officer"] as const;
export const pickupStatuses = ["requested", "assigned", "en_route", "collected", "cancelled"] as const;
export const settlementStatuses = ["pending", "initiated", "confirmed", "failed", "manual_review", "reversed"] as const;
export const routePlanStatuses = ["active", "completed", "superseded"] as const;

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  phone: varchar("phone", { length: 32 }).unique(),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", userRoles).default("citizen").notNull(),
  onboardingComplete: boolean("onboardingComplete").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const phoneVerificationCodes = mysqlTable("phone_verification_codes", {
  id: int("id").autoincrement().primaryKey(),
  phone: varchar("phone", { length: 32 }).notNull(),
  codeHash: varchar("codeHash", { length: 128 }).notNull(),
  purpose: varchar("purpose", { length: 32 }).default("sign_in").notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  consumedAt: timestamp("consumedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const addresses = mysqlTable("addresses", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  label: varchar("label", { length: 96 }).notNull(),
  formattedAddress: varchar("formattedAddress", { length: 255 }).notNull(),
  latitude: double("latitude").notNull(),
  longitude: double("longitude").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const pickupRequests = mysqlTable("pickup_requests", {
  id: int("id").autoincrement().primaryKey(),
  citizenUserId: int("citizenUserId").notNull(),
  addressId: int("addressId").notNull(),
  collectorUserId: int("collectorUserId"),
  materialType: varchar("materialType", { length: 64 }).notNull(),
  estimatedWeightKg: double("estimatedWeightKg").notNull(),
  estimatedValueKes: double("estimatedValueKes").notNull(),
  verifiedWeightKg: double("verifiedWeightKg"),
  verifiedValueKes: double("verifiedValueKes"),
  verifiedAt: timestamp("verifiedAt"),
  payoutEligible: boolean("payoutEligible").default(false).notNull(),
  rewardPoints: int("rewardPoints").notNull(),
  pickupWindow: varchar("pickupWindow", { length: 128 }).notNull(),
  status: mysqlEnum("status", pickupStatuses).default("requested").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const collectionProofs = mysqlTable("collection_proofs", {
  id: int("id").autoincrement().primaryKey(),
  pickupId: int("pickupId").notNull(),
  uploadedByUserId: int("uploadedByUserId").notNull(),
  storageKey: varchar("storageKey", { length: 255 }).notNull(),
  proofUrl: varchar("proofUrl", { length: 512 }).notNull(),
  contentType: varchar("contentType", { length: 128 }).notNull(),
  capturedAt: timestamp("capturedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const weightRecords = mysqlTable("weight_records", {
  id: int("id").autoincrement().primaryKey(),
  pickupId: int("pickupId").notNull(),
  verifiedByUserId: int("verifiedByUserId").notNull(),
  measuredWeightKg: double("measuredWeightKg").notNull(),
  verifiedValueKes: double("verifiedValueKes").notNull(),
  rewardPoints: int("rewardPoints").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const collectorAssignments = mysqlTable("collector_assignments", {
  id: int("id").autoincrement().primaryKey(),
  pickupId: int("pickupId").notNull(),
  collectorUserId: int("collectorUserId").notNull(),
  assignedByUserId: int("assignedByUserId").notNull(),
  routeOrder: int("routeOrder"),
  status: varchar("status", { length: 32 }).default("active").notNull(),
  assignedAt: timestamp("assignedAt").defaultNow().notNull(),
});

export const collectorCapacityProfiles = mysqlTable("collector_capacity_profiles", {
  collectorUserId: int("collectorUserId").primaryKey(),
  capacityKg: double("capacityKg").notNull().default(100),
  routeTimeBudgetMinutes: int("routeTimeBudgetMinutes").notNull().default(480),
  currentLatitude: double("currentLatitude"),
  currentLongitude: double("currentLongitude"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const routePlans = mysqlTable("route_plans", {
  id: int("id").autoincrement().primaryKey(),
  collectorUserId: int("collectorUserId").notNull(),
  capacityKg: double("capacityKg").notNull(),
  plannedLoadKg: double("plannedLoadKg").notNull(),
  totalTravelMinutes: int("totalTravelMinutes").notNull(),
  timeBudgetMinutes: int("timeBudgetMinutes").notNull(),
  status: mysqlEnum("status", routePlanStatuses).default("active").notNull(),
  generatedAt: timestamp("generatedAt").defaultNow().notNull(),
});

export const routePlanStops = mysqlTable("route_plan_stops", {
  id: int("id").autoincrement().primaryKey(),
  routePlanId: int("routePlanId").notNull(),
  pickupId: int("pickupId").notNull(),
  routeOrder: int("routeOrder"),
  plannedWeightKg: double("plannedWeightKg").notNull(),
  legTravelMinutes: int("legTravelMinutes").notNull(),
  status: varchar("status", { length: 32 }).default("planned").notNull(),
});

export const pickupEvents = mysqlTable("pickup_events", {
  id: int("id").autoincrement().primaryKey(),
  pickupId: int("pickupId").notNull(),
  actorUserId: int("actorUserId"),
  eventType: varchar("eventType", { length: 64 }).notNull(),
  message: varchar("message", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const settlements = mysqlTable("settlements", {
  id: int("id").autoincrement().primaryKey(),
  pickupId: int("pickupId"),
  userId: int("userId").notNull(),
  phone: varchar("phone", { length: 32 }).notNull(),
  direction: mysqlEnum("direction", ["collection", "payout"]).notNull(),
  amountKes: double("amountKes").notNull(),
  currency: varchar("currency", { length: 3 }).default("KES").notNull(),
  provider: varchar("provider", { length: 32 }).default("mpesa").notNull(),
  status: mysqlEnum("status", settlementStatuses).default("pending").notNull(),
  providerMerchantRequestId: varchar("providerMerchantRequestId", { length: 128 }),
  providerCheckoutRequestId: varchar("providerCheckoutRequestId", { length: 128 }),
  providerConversationId: varchar("providerConversationId", { length: 128 }),
  providerOriginatorConversationId: varchar("providerOriginatorConversationId", { length: 128 }),
  providerResultCode: int("providerResultCode"),
  providerResultDescription: varchar("providerResultDescription", { length: 255 }),
  providerReceipt: varchar("providerReceipt", { length: 128 }),
  failureReason: varchar("failureReason", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const settlementLedgerEntries = mysqlTable("settlement_ledger_entries", {
  id: int("id").autoincrement().primaryKey(),
  settlementId: int("settlementId").notNull(),
  entryType: varchar("entryType", { length: 48 }).notNull(),
  amountKes: double("amountKes").notNull(),
  narrative: varchar("narrative", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type UserRole = (typeof userRoles)[number];
export type PickupStatus = (typeof pickupStatuses)[number];
export type SettlementStatus = (typeof settlementStatuses)[number];
export type RoutePlanStatus = (typeof routePlanStatuses)[number];
