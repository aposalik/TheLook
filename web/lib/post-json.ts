/**
 * For requests someone is waiting for. A connection that goes quiet reports no error and a browser can
 * wait minutes for it, so the wait ends after `limitMs`. The thrown message is ready to show.
 */
export async function postJson<T>(path: string, body: unknown, limitMs: number): Promise<T> {
  let ok = false;
  let data: (T & { error?: string }) | null = null;
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(limitMs),
    });
    ok = response.ok;
    data = await response.json();
  } catch (error) {
    // Our routes always answer with JSON. Anything else is an error page from the host.
    if ((error as Error).name !== "SyntaxError") {
      throw new Error("TheLook did not answer. Check your connection and try again.");
    }
  }
  if (!ok || !data || data.error) throw new Error(data?.error ?? "Something went wrong. Please try again.");
  return data;
}
