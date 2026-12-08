import fastifyCors from "@fastify/cors"
import Fastify from "fastify"
import { z } from "zod"

const envSchema = z.object({
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().positive().default(3000),
})

const env = envSchema.parse({
  HOST: process.env.HOST,
  PORT: process.env.PORT,
})

const app = Fastify({ logger: true })

await app.register(fastifyCors, {
  origin: ["http://127.0.0.1:5173", "http://127.0.0.1:5174"],
})

app.get("/health", async () => ({
  ok: true,
  service: "stream-toolkit",
}))

const address = await app.listen({
  host: env.HOST,
  port: env.PORT,
})

console.log(`Server ready at ${address}`)
