import createClient from 'openapi-fetch'
import type { components, paths } from './schema'

export type Schemas = components['schemas']

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly field: string | null

  constructor(status: number, code: string, message: string, field: string | null) {
    super(message)
    this.status = status
    this.code = code
    this.field = field
  }
}

export const api = createClient<paths>({ credentials: 'same-origin' })

interface Result<T> {
  data?: T
  error?: unknown
  response: Response
}

function isErrorBody(value: unknown): value is Schemas['ErrorBody'] {
  return typeof value === 'object' && value !== null && 'error' in value
}

export async function unwrap<T>(request: Promise<Result<T>>): Promise<T> {
  let result: Result<T>
  try {
    result = await request
  } catch {
    throw new ApiError(0, 'unreachable', 'Nentora cannot be reached. Check your connection.', null)
  }
  if (result.response.ok) {
    return result.data as T
  }
  const { status } = result.response
  if (isErrorBody(result.error)) {
    const { code, message, field } = result.error.error
    throw new ApiError(status, code, message, field ?? null)
  }
  throw new ApiError(status, 'unexpected', `The server answered with status ${status}.`, null)
}

export function fieldError(error: unknown, field: string): string | undefined {
  return error instanceof ApiError && error.field === field ? error.message : undefined
}

export function generalError(error: unknown, fields: string[]): string | undefined {
  if (!error || (error instanceof ApiError && error.field && fields.includes(error.field))) {
    return undefined
  }
  return error instanceof Error ? error.message : 'Something went wrong. Try again.'
}
