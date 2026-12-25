import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { connectionSchemas, type Service } from "@tikwiwid/shared"
import { db } from "./migrate"
import { connections } from "./schema"
import type { AppConfig } from "../lib/config"

const stored = z.strictObject({
  username: z.string().optional(),
  host: z.string().optional(),
  port: z.number().optional(),
  encrypted: z.string().optional(),
  useEnvironment: z.boolean().optional(),
})
type Settings = z.infer<typeof stored>

export class ConnectionStore {
  private key?: Buffer
  constructor(private config: AppConfig) {}

  private getKey(create: boolean) {
    if (this.key) return this.key
    const file = this.config.databasePath + ".connections.key"
    if (this.config.ENCRYPTION_KEY) {
      this.key = scryptSync(
        this.config.ENCRYPTION_KEY,
        "tikwiwid/connections/v1",
        32,
      )
    } else {
      if (create && !existsSync(file))
        writeFileSync(file, randomBytes(32), { flag: "wx", mode: 0o600 })
      const key = readFileSync(file)
      if (key.length !== 32) throw new Error("Invalid connection key")
      this.key = key
    }
    return this.key
  }

  private context(id: Service, data: Settings) {
    return Buffer.from(JSON.stringify([id, data.host, data.port]))
  }

  private encrypt(id: Service, data: Settings, value: string) {
    const iv = randomBytes(12)
    const cipher = createCipheriv("aes-256-gcm", this.getKey(true), iv)
    cipher.setAAD(this.context(id, data))
    const bytes = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
    return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString("base64")
  }

  private environment(id: Service) {
    const cfg = this.config
    return {
      tiktok: undefined,
      obs: cfg.OBS_WS_PASSWORD,
      saweria: cfg.SAWERIA_SECRET,
      trakteer: cfg.TRAKTEER_SECRET,
      sociabuzz: cfg.SOCIABUZZ_SECRET,
      generic: cfg.GENERIC_WEBHOOK_TOKEN,
    }[id]
  }

  read(id: Service): Settings {
    const row = db
      .select()
      .from(connections)
      .where(eq(connections.id, id))
      .get()
    if (row) return stored.parse(row.payload)
    if (id === "tiktok")
      return { username: this.config.TIKTOK_USERNAME?.replace(/^@/, "") ?? "" }
    if (id === "obs")
      return {
        host: this.config.OBS_WS_HOST,
        port: this.config.OBS_WS_PORT,
        useEnvironment: true,
      }
    return { useEnvironment: true }
  }

  secret(id: Service, data = this.read(id)) {
    if (data.encrypted) {
      const bytes = Buffer.from(data.encrypted, "base64")
      const cipher = createDecipheriv(
        "aes-256-gcm",
        this.getKey(false),
        bytes.subarray(0, 12),
      )
      cipher.setAAD(this.context(id, data))
      cipher.setAuthTag(bytes.subarray(12, 28))
      return Buffer.concat([
        cipher.update(bytes.subarray(28)),
        cipher.final(),
      ]).toString("utf8")
    }
    if (
      data.useEnvironment &&
      (id !== "obs" ||
        (data.host === this.config.OBS_WS_HOST &&
          data.port === this.config.OBS_WS_PORT))
    )
      return this.environment(id)
  }

  save(id: Service, body: unknown) {
    const parsed = connectionSchemas[id].safeParse(body)
    if (!parsed.success) return false
    const value = parsed.data
    let payload: Settings
    if ("username" in value) payload = { username: value.username }
    else {
      const old = this.read(id)
      const obs = id === "obs" ? connectionSchemas.obs.parse(value) : undefined
      payload = obs ? { host: obs.host, port: obs.port } : {}
      if (value.secret)
        payload.encrypted = this.encrypt(id, payload, value.secret)
      else if (
        value.secret === undefined &&
        old.host === payload.host &&
        old.port === payload.port
      ) {
        payload.encrypted = old.encrypted
        payload.useEnvironment = old.useEnvironment
      }
    }
    const now = new Date()
    db.insert(connections)
      .values({ id, payload, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: connections.id,
        set: { payload, updatedAt: now },
      })
      .run()
    return true
  }
}
