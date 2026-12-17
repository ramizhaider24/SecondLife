export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export async function api<T>(path: string, options: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = options
  const response = await fetch(`/api/v1${path}`, {
    ...rest,
    headers: { ...(json === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    body: json === undefined ? rest.body : JSON.stringify(json),
  })
  const text = await response.text()
  const body = text ? safeJson(text) : undefined
  if (!response.ok) {
    const problem = body as { detail?: string; errors?: string[] } | undefined
    const detail = problem?.errors?.join(', ') ?? problem?.detail ?? `Request failed (${response.status})`
    throw new ApiError(response.status, detail)
  }
  return body as T
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** Polls a background job until it finishes. */
export async function waitForJob(id: string, { intervalMs = 400, timeoutMs = 60_000 } = {}): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const job = await api<{ status: string; error: string | null }>(`/jobs/${id}`)
    if (job.status === 'SUCCEEDED') return
    if (job.status === 'FAILED') throw new Error(job.error ?? 'The job failed')
    if (Date.now() > deadline) throw new Error('Still processing. Check the monitoring page.')
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
}
