import { boolean, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const now = () => timestamp({ withTimezone: true }).notNull().defaultNow();

// ---------- Better Auth (core + username plugin + our profile fields) ----------
export const user = pgTable("user", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  createdAt: now(),
  updatedAt: now(),
  username: text().unique(),
  displayUsername: text(),
  phone: text(),
  upiId: text(),
});

export const session = pgTable("session", {
  id: text().primaryKey(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  token: text().notNull().unique(),
  createdAt: now(),
  updatedAt: now(),
  ipAddress: text(),
  userAgent: text(),
  userId: text().notNull().references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text().primaryKey(),
  accountId: text().notNull(),
  providerId: text().notNull(),
  userId: text().notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: timestamp({ withTimezone: true }),
  refreshTokenExpiresAt: timestamp({ withTimezone: true }),
  scope: text(),
  password: text(),
  createdAt: now(),
  updatedAt: now(),
});

export const verification = pgTable("verification", {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: now(),
  updatedAt: now(),
});

// ---------- People ----------
export const friendships = pgTable(
  "friendships",
  {
    userId: text().notNull().references(() => user.id, { onDelete: "cascade" }),
    friendId: text().notNull().references(() => user.id, { onDelete: "cascade" }),
    createdAt: now(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.friendId] })],
);

// ---------- Groups ----------
export const groups = pgTable("groups", {
  id: text().primaryKey(),
  name: text().notNull(),
  type: text().notNull().default("other"), // trip | home | office | couple | other
  emoji: text(),
  inviteToken: text().notNull().unique(),
  simplifyDebts: boolean().notNull().default(true),
  createdBy: text().notNull().references(() => user.id),
  createdAt: now(),
});

/** A member is a Go Dutch user, or just a name (a friend who hasn't joined yet). */
export const groupMembers = pgTable(
  "group_members",
  {
    id: text().primaryKey(),
    groupId: text().notNull().references(() => groups.id, { onDelete: "cascade" }),
    userId: text().references(() => user.id, { onDelete: "set null" }),
    name: text().notNull(),
    upiId: text(),
    createdAt: now(),
  },
  (t) => [index("gm_group").on(t.groupId), index("gm_user").on(t.userId)],
);

// ---------- Money ----------
export const expenses = pgTable(
  "expenses",
  {
    id: text().primaryKey(),
    groupId: text().references(() => groups.id, { onDelete: "cascade" }),
    kind: text().notNull().default("expense"), // expense | settlement
    description: text().notNull(),
    amount: integer().notNull(), // paise
    currency: text().notNull().default("INR"),
    category: text().notNull().default("general"),
    splitMode: text().notNull().default("equal"), // equal | exact | percent | shares | bill
    status: text().notNull().default("confirmed"), // settlements: pending | confirmed
    method: text(), // settlements: upi | cash
    billId: text(),
    date: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdBy: text().notNull().references(() => user.id),
    createdAt: now(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("exp_group").on(t.groupId)],
);

/** One row per participant: what they paid and what they owe. Balance = Σ(paid − owed). */
export const expenseShares = pgTable(
  "expense_shares",
  {
    id: text().primaryKey(),
    expenseId: text().notNull().references(() => expenses.id, { onDelete: "cascade" }),
    memberId: text(), // group_members.id when in a group
    userId: text().references(() => user.id, { onDelete: "set null" }),
    name: text().notNull(),
    paid: integer().notNull().default(0),
    owed: integer().notNull().default(0),
  },
  (t) => [index("share_exp").on(t.expenseId), index("share_user").on(t.userId), index("share_member").on(t.memberId)],
);

export const comments = pgTable("comments", {
  id: text().primaryKey(),
  expenseId: text().notNull().references(() => expenses.id, { onDelete: "cascade" }),
  userId: text().notNull().references(() => user.id, { onDelete: "cascade" }),
  body: text().notNull(),
  createdAt: now(),
});

// ---------- Bills (scan + voice split sessions) ----------
export const bills = pgTable("bills", {
  id: text().primaryKey(),
  createdBy: text().references(() => user.id, { onDelete: "set null" }),
  joinToken: text().notNull().unique(),
  status: text().notNull().default("draft"), // draft | claiming | final
  ocrSource: text(), // device | ai | cache | sample | manual
  bill: jsonb().notNull(), // Bill
  participants: jsonb().notNull().default([]), // {id,name,upiId?,userId?,memberId?}[]
  claims: jsonb().notNull().default([]), // Claim[]
  transcripts: jsonb().notNull().default({}), // participantId -> text
  payers: jsonb().notNull().default({}), // participantId -> paise
  tip: jsonb().notNull().default({ amount: 0, mode: "equal" }),
  groupId: text(),
  expenseId: text(),
  imageHash: text(),
  createdAt: now(),
  updatedAt: now(),
});

// ---------- Feed ----------
export const activity = pgTable(
  "activity",
  {
    id: text().primaryKey(),
    actorId: text().references(() => user.id, { onDelete: "set null" }),
    actorName: text().notNull(),
    groupId: text(),
    expenseId: text(),
    kind: text().notNull(), // expense_added | bill_split | settlement | group_created | member_joined | comment
    summary: text().notNull(),
    audience: text().array().notNull(), // user ids who see it
    amounts: jsonb().notNull().default({}), // userId -> signed paise effect for that user
    createdAt: now(),
  },
  (t) => [index("act_created").on(t.createdAt)],
);

// ---------- AI budget ----------
export const aiUsage = pgTable("ai_usage", {
  id: text().primaryKey(),
  kind: text().notNull(), // scan | claims
  userId: text(),
  model: text().notNull(),
  inputTokens: integer().notNull(),
  outputTokens: integer().notNull(),
  costUsd: numeric({ precision: 12, scale: 6 }).notNull(),
  createdAt: now(),
});

export const aiCache = pgTable(
  "ai_cache",
  {
    key: text().primaryKey(),
    kind: text().notNull(),
    result: jsonb().notNull(),
    createdAt: now(),
  },
  (t) => [uniqueIndex("ai_cache_key").on(t.key)],
);

// ---------- Recurring expenses (run by the daily cron) ----------
export const recurringRules = pgTable("recurring_rules", {
  id: text().primaryKey(),
  groupId: text().notNull().references(() => groups.id, { onDelete: "cascade" }),
  createdBy: text().notNull().references(() => user.id),
  frequency: text().notNull(), // weekly | monthly
  template: jsonb().notNull(), // ExpenseInput
  nextRun: timestamp({ withTimezone: true }).notNull(),
  active: boolean().notNull().default(true),
  createdAt: now(),
});
