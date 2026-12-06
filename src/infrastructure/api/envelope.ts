/**
 * The API wraps success bodies as {"data": …, "meta": …} and lists as
 * {"data": [...], "pagination": {count, next, previous}}. The OpenAPI schema describes the
 * inner object and the DRF page shape {count, next, previous, results}. This turns the wire
 * format into the schema's shape so the generated types are exact.
 */
export function unwrapEnvelope(body: unknown): unknown {
  if (!body || typeof body !== "object" || Array.isArray(body) || !("data" in body)) return body;
  const { data, pagination } = body as { data: unknown; pagination?: { count?: number; next?: string | null; previous?: string | null } };
  if (Array.isArray(data) && pagination && typeof pagination === "object") {
    return { count: pagination.count ?? data.length, next: pagination.next ?? null, previous: pagination.previous ?? null, results: data };
  }
  return data;
}

export async function unwrapResponse(response: Response): Promise<Response> {
  if (!response.ok || response.status === 204) return response;
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) return response;
  const text = await response.clone().text();
  if (!text) return response;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  return new Response(JSON.stringify(unwrapEnvelope(parsed)), { status: response.status, statusText: response.statusText, headers });
}
