import { z } from "zod"

const errorResponseSchema = z.object({ error: z.string() })

export async function readApiResponse<T extends z.ZodType>(
  response: Response,
  schema: T,
  fallbackError: string,
): Promise<z.infer<T>> {
  let data: unknown
  try {
    data = await response.json()
  } catch {
    throw new Error(fallbackError)
  }

  if (!response.ok) {
    const error = errorResponseSchema.safeParse(data)
    throw new Error(error.success ? error.data.error : fallbackError)
  }

  const parsed = schema.safeParse(data)
  if (!parsed.success) throw new Error(fallbackError)
  return parsed.data
}
