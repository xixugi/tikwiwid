import {
  integer,
  sqliteTable,
  text,
  index,
  uniqueIndex,
  real,
} from "drizzle-orm/sqlite-core"

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at"),
  createdAt: integer("created_at"),
})

export const eventsLog = sqliteTable(
  "events_log",
  {
    id: text("id").primaryKey(),
    source: text("source").notNull(),
    type: text("type").notNull(),
    payload: text("payload").notNull(),
    timestamp: integer("timestamp", { mode: "timestamp_ms" }).notNull(),
    serviceTransactionId: text("service_transaction_id"),
    processed: integer("processed").default(0),
    createdAt: integer("created_at"),
  },
  (t) => [
    index("idx_events_log_timestamp").on(t.timestamp),
    index("idx_events_log_source").on(t.source),
    uniqueIndex("idx_events_log_unique_donation").on(
      t.source,
      t.serviceTransactionId,
    ),
  ],
)

// ===== NEW: Scene and Source Tables =====

export const scenes = sqliteTable(
  "scenes",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    resolution: text("resolution").notNull(), // "1920x1080", "1280x720", etc.
    backgroundColor: text("background_color").notNull(),
    tags: text("tags"), // JSON array
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("idx_scenes_updated_at").on(t.updatedAt)],
)

export const sources = sqliteTable(
  "sources",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    kind: text("kind").notNull(), // "camera", "screen", "widget", etc.
    enabled: integer("enabled").default(1), // 0 or 1
    tags: text("tags"), // JSON array
    config: text("config"), // JSON object
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("idx_sources_updated_at").on(t.updatedAt)],
)

export const sceneItems = sqliteTable(
  "scene_items",
  {
    id: text("id").primaryKey(),
    sceneId: text("scene_id").notNull(),
    sourceId: text("source_id").notNull(),
    layerIndex: integer("layer_index").notNull(),
    sizingMode: text("sizing_mode").notNull(), // "fixed", "fitContent", etc.
    // Transform geometry as JSON
    transformJson: text("transform"), // { x, y, width, height, rotation, scaleX, scaleY, opacity, visible, locked }
    cropJson: text("crop"), // { left, top, right, bottom }
    filters: text("filters"), // JSON array
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    index("idx_scene_items_scene_id").on(t.sceneId),
    index("idx_scene_items_source_id").on(t.sourceId),
    index("idx_scene_items_updated_at").on(t.updatedAt),
  ],
)

export const sceneCollections = sqliteTable(
  "scene_collections",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description"),
    sceneIds: text("scene_ids").notNull(), // JSON array
    activeSceneId: text("active_scene_id").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("idx_scene_collections_updated_at").on(t.updatedAt)],
)

export const migrations = sqliteTable("drizzle_migrations", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  hash: text("hash").notNull(),
  executedAt: integer("executed_at"),
})

function documentTable<Name extends string>(name: Name) {
  return sqliteTable(
    name,
    {
      id: text("id").primaryKey(),
      payload: text("payload", { mode: "json" }).notNull(),
      createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
      updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    },
    (t) => [index("idx_" + name + "_updated_at").on(t.updatedAt)],
  )
}

export const connections = documentTable("connections")
export const rules = documentTable("rules")
export const widgets = documentTable("widgets")
export const sounds = documentTable("sounds")
export const statsSession = documentTable("stats_session")
export const goals = documentTable("goals")
export const tables = [
  settings,
  eventsLog,
  migrations,
  scenes,
  sources,
  sceneItems,
  sceneCollections,
  connections,
  rules,
  widgets,
  sounds,
  statsSession,
  goals,
]
export type Settings = typeof settings.$inferSelect
export type EventsLog = typeof eventsLog.$inferSelect
