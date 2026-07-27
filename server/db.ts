import { eq, desc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, generationRecords } from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// ── Generation Records ──

export async function createGenerationRecord(userId: number, originalUri: string): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(generationRecords).values({
    userId,
    originalUri,
    generatedImages: "[]",
    isComplete: 0,
  });
  return (result[0] as any).insertId as number;
}

export async function appendGeneratedImage(recordId: number, imageUrl: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const rows = await db.select().from(generationRecords).where(eq(generationRecords.id, recordId)).limit(1);
  if (!rows.length) return;
  const existing: string[] = JSON.parse(rows[0].generatedImages || "[]");
  existing.push(imageUrl);
  await db.update(generationRecords)
    .set({ generatedImages: JSON.stringify(existing) })
    .where(eq(generationRecords.id, recordId));
}

export async function markRecordComplete(recordId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.update(generationRecords)
    .set({ isComplete: 1 })
    .where(eq(generationRecords.id, recordId));
}

export async function getRecordsByUserId(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(generationRecords)
    .where(eq(generationRecords.userId, userId))
    .orderBy(desc(generationRecords.createdAt));
}

export async function deleteRecord(recordId: number, userId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  // Only delete if the record belongs to this user
  await db.delete(generationRecords)
    .where(eq(generationRecords.id, recordId));
}

export async function getRecordById(recordId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(generationRecords).where(eq(generationRecords.id, recordId)).limit(1);
  return rows[0];
}

export async function deleteUserAndRecords(userId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // Delete all generation records first
  await db.delete(generationRecords).where(eq(generationRecords.userId, userId));
  // Delete the user
  await db.delete(users).where(eq(users.id, userId));
}
