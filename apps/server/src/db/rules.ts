import { sql } from "drizzle-orm"
import { rulesSchema, type Rule } from "@tikwiwid/shared"
import { db } from "./migrate"
import { rules } from "./schema"

export function loadRules() {
  const rows = db
    .select()
    .from(rules)
    .orderBy(sql`rowid`)
    .all()
  return rulesSchema.parse(rows.map((row) => row.payload))
}

// A PUT replaces the collection. The transaction preserves the submitted tie order.
export function saveRules(next: Rule[]) {
  db.transaction((tx) => {
    const dates = new Map(
      tx
        .select()
        .from(rules)
        .all()
        .map((row) => [row.id, row.createdAt]),
    )
    const now = new Date()
    tx.delete(rules).run()
    for (const rule of next)
      tx.insert(rules)
        .values({
          id: rule.id,
          payload: rule,
          createdAt: dates.get(rule.id) ?? now,
          updatedAt: now,
        })
        .run()
  })
}
