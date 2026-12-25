// The launcher puts the token after the # so it is never sent in a URL or logged.
const token = new URLSearchParams(location.hash.slice(1)).get('token') ?? ''

export const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    const detail = await response.json().then((problem) => problem.detail, () => undefined)
    throw new Error(typeof detail === 'string' ? detail : `Request failed (${response.status})`)
  }
  return response.status === 204 ? (undefined as T) : response.json()
}
