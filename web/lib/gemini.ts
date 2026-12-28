import { readFileSync } from "node:fs";
import path from "node:path";

export type InlineImage = { data: string; mimeType: string };

const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const FALLBACK_MODELS = Array.from(
  new Set([
    PRIMARY_MODEL,
    "gemini-2.5-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3-flash-preview",
  ]),
);

/** Someone is watching a spinner, so a stuck model gives way to the next one, and everything ends in time. */
const ATTEMPT_LIMIT_MS = 15_000;
const TOTAL_LIMIT_MS = 30_000;
const COOLDOWN_MS = 120_000;

// Remember models that hung or returned 429 or 404 so consecutive requests skip straight to a healthy model
const modelCooldownUntil = new Map<string, number>();
const unavailableModels = new Set<string>();

function extractJson(text: string): unknown {
  const cleaned = text.replace(/```json\s*|```/gi, "").trim();
  const start = cleaned.indexOf("{");
  if (start < 0) {
    throw new Error(`Gemini returned no JSON object: ${cleaned.slice(0, 180)}`);
  }
  const end = cleaned.lastIndexOf("}");
  if (end > start) {
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      // Fall through to truncated array recovery below
    }
  }
  // If output was truncated mid-array (e.g. {"outfits":[{...},{...},{"formula":...),
  // salvage all complete objects up to the last balanced "}".
  let searchEnd = cleaned.length;
  while (searchEnd > start) {
    const candidateClose = cleaned.lastIndexOf("}", searchEnd - 1);
    if (candidateClose <= start) break;
    const prefix = cleaned.slice(start, candidateClose + 1);
    for (const suffix of ["", "]}", "]}"]) {
      try {
        return JSON.parse(prefix + suffix);
      } catch {
        // try earlier closing brace
      }
    }
    searchEnd = candidateClose;
  }
  throw new Error(`Gemini returned no JSON object: ${cleaned.slice(0, 180)}`);
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function readLocalEnvGeminiKey(): string | undefined {
  try {
    const raw = readFileSync(path.resolve(process.cwd(), ".env.local"), "utf8");
    let theLookKey: string | undefined;
    let geminiKey: string | undefined;
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const name = trimmed.slice(0, eq).trim();
      const val = stripQuotes(trimmed.slice(eq + 1));
      if (!val) continue;
      if (name === "THELOOK_GEMINI_API_KEY") theLookKey = val;
      else if (name === "GEMINI_API_KEY") geminiKey = val;
    }
    return theLookKey || geminiKey || undefined;
  } catch {
    return undefined;
  }
}

export function resolveGeminiApiKey(): string | undefined {
  const explicitKey = process.env.THELOOK_GEMINI_API_KEY?.trim();
  if (explicitKey) return explicitKey;

  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (process.env.NODE_ENV !== "production" || !envKey || envKey.startsWith("oc-")) {
    const localKey = readLocalEnvGeminiKey();
    if (localKey) return localKey;
  }
  return envKey && !envKey.startsWith("oc-") ? envKey : undefined;
}

export function geminiConfigured(): boolean {
  return Boolean(resolveGeminiApiKey());
}

async function callModel(model: string, key: string, payload: unknown, limitMs: number) {
  const signal = AbortSignal.timeout(limitMs);
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        cache: "no-store",
        signal,
        body: JSON.stringify(payload),
      },
    );
    // Read here, so the limit also covers an answer that stops halfway.
    return { ok: response.ok, status: response.status, text: await response.text() };
  } catch (error) {
    if (signal.aborted) throw new Error(`timed out after ${Math.round(limitMs / 1000)} s`);
    throw error;
  }
}

export async function askGeminiJson<T>({
  prompt,
  images = [],
  temperature = 0.15,
  responseSchema,
}: {
  prompt: string;
  images?: InlineImage[];
  temperature?: number;
  responseSchema?: Record<string, unknown>;
}): Promise<T> {
  const key = resolveGeminiApiKey();
  if (!key) throw new Error("GEMINI_API_KEY is not configured");

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  for (const image of images) {
    parts.push({ inline_data: { mime_type: image.mimeType, data: image.data } });
  }

  const now = Date.now();
  const deadline = now + TOTAL_LIMIT_MS;
  const activeModels = FALLBACK_MODELS.filter((m) => !unavailableModels.has(m));
  const orderedModels = [
    ...activeModels.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now),
    ...activeModels.filter((m) => (modelCooldownUntil.get(m) ?? 0) > now),
  ];

  let lastError = "Gemini request failed";
  let lastQuotaError: string | null = null;

  for (const model of orderedModels) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;

    let response: Awaited<ReturnType<typeof callModel>>;
    try {
      response = await callModel(model, key, {
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          ...(responseSchema ? { responseSchema } : {}),
          ...(model.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: 512 } } : {}),
          temperature,
          maxOutputTokens: 8192,
        },
      }, Math.min(ATTEMPT_LIMIT_MS, remaining));
    } catch (error) {
      lastError = `Gemini (${model}) ${error instanceof Error ? error.message : String(error)}`;
      modelCooldownUntil.set(model, Date.now() + COOLDOWN_MS);
      continue;
    }

    if (!response.ok) {
      const formattedError = `Gemini (${model}) ${response.status}: ${response.text.slice(0, 220)}`;
      if (response.status === 404) {
        unavailableModels.add(model);
        lastError = formattedError;
        continue;
      }
      if (response.status === 429 || response.status === 503) {
        lastQuotaError = formattedError;
        lastError = formattedError;
        if (response.status === 429) {
          modelCooldownUntil.set(model, Date.now() + COOLDOWN_MS);
        }
        continue;
      }
      throw new Error(formattedError);
    }

    const body = JSON.parse(response.text);
    const text = (body.candidates?.[0]?.content?.parts ?? [])
      .filter((part: { thought?: boolean }) => !part.thought)
      .map((part: { text?: string }) => part.text ?? "")
      .join("");
    if (!text.trim()) {
      lastError = `Gemini (${model}) returned an empty response`;
      continue;
    }
    return extractJson(text) as T;
  }

  throw new Error(lastQuotaError ?? lastError);
}

export function parseDataImage(value: string): InlineImage | null {
  const match = value.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  return match ? { mimeType: match[1]!, data: match[2]! } : null;
}
