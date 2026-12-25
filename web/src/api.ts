// The launcher puts the token after the # so it is never sent in a URL or logged.
const token = new URLSearchParams(location.hash.slice(1)).get('token') ?? ''

export const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': body instanceof Blob ? body.type : 'application/json',
    },
    body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
  })
  if (!response.ok) {
    const detail = await response.json().then(
      (problem) => problem.detail,
      () => undefined,
    )
    throw new Error(typeof detail === 'string' ? detail : `Request failed (${response.status})`)
  }
  if (response.status === 204) return undefined as T
  const isJson = response.headers.get('Content-Type')?.startsWith('application/json')
  return isJson ? response.json() : (response.blob() as Promise<T>)
}
