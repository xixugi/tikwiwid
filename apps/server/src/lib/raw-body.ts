import type { FastifyInstance } from "fastify"

// Install only in the donation routes' Fastify scope. Never recreate signed
// bytes from a parsed object, including for legacy relay signatures.
export function useRawJson(routes: FastifyInstance) {
  routes.removeContentTypeParser("application/json")
  routes.addContentTypeParser(
    "application/json",
    { parseAs: "buffer" },
    (_request, body, done) => done(null, body)
  )
}
