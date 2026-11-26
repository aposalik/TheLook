import { askGeminiJson, geminiConfigured, parseDataImage, type InlineImage } from "../gemini";
import type { OutfitStudioDocument } from "./document";
import type { ManualLookAnalysis } from "./analysis";

export const MANUAL_GEMINI_CRITIC_VERSION = "gemini-manual-v1" as const;
export type ManualGeminiCritique = {
  engineVersion: typeof MANUAL_GEMINI_CRITIC_VERSION;
  summary: string;
  visualScores: { color: number; silhouette: number; composition: number; occasion: number };
  strengths: string[];
  issues: Array<{ code: string; itemIds: string[]; message: string }>;
  suggestions: Array<{ role: "base" | "mid" | "outer" | "bottom" | "shoe" | "accessory"; reason: string }>;
  styleTags: string[];
  confidence: number;
};
const roles = new Set(["base", "mid", "outer", "bottom", "shoe", "accessory"]);
const text = (value: unknown, min: number, max: number, label: string): string => { if (typeof value !== "string") throw new Error(`${label} invalid`); const trimmed = value.trim(); if (trimmed.length < min || trimmed.length > max) throw new Error(`${label} invalid`); return trimmed; };
const score = (v: unknown, label: string) => { if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) throw new Error(`${label} invalid`); return v; };
export function parseManualGeminiCritique(raw: unknown, validItemIds: string[]): ManualGeminiCritique {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Critique must be an object"); const r = raw as Record<string, unknown>; const ids = new Set(validItemIds);
  const list = (key: string, max: number): unknown[] => { const value = r[key]; if (!Array.isArray(value) || value.length > max) throw new Error(`${key} invalid`); return value; };
  const vs = r.visualScores as Record<string, unknown>; if (!vs || typeof vs !== "object") throw new Error("visualScores invalid");
  return { engineVersion: MANUAL_GEMINI_CRITIC_VERSION, summary: text(r.summary, 10, 500, "summary"), visualScores: { color: score(vs.color,"color"), silhouette: score(vs.silhouette,"silhouette"), composition: score(vs.composition,"composition"), occasion: score(vs.occasion,"occasion") }, strengths: list("strengths",5).map((x,i)=>text(x,1,180,`strengths.${i}`)), issues: list("issues",5).map((x,i)=>{ if(!x||typeof x!=="object")throw new Error("issue invalid"); const q=x as Record<string,unknown>; const itemIds=listFrom(q.itemIds,5,`issues.${i}.itemIds`); if(itemIds.some(id=>!ids.has(id)))throw new Error("unknown item"); return {code:text(q.code,1,60,"code"),itemIds,message:text(q.message,1,240,"message")}; }), suggestions: list("suggestions",4).map(x=>{if(!x||typeof x!=="object")throw new Error("suggestion invalid");const q=x as Record<string,unknown>;if(typeof q.role!=="string"||!roles.has(q.role))throw new Error("role invalid");return {role:q.role as ManualGeminiCritique["suggestions"][number]["role"],reason:text(q.reason,1,240,"reason")};}), styleTags:list("styleTags",8).map((x,i)=>text(x,1,40,`tag.${i}`)),confidence:score(r.confidence,"confidence") };
}
function listFrom(v: unknown,max:number,label:string){if(!Array.isArray(v)||v.length>max||v.some(x=>typeof x!=="string"))throw new Error(`${label} invalid`);return v as string[];}
export async function critiqueManualLook(document: OutfitStudioDocument, deterministic: ManualLookAnalysis, previewDataUrl?: string): Promise<ManualGeminiCritique | null> { if(!geminiConfigured()) return null; const itemIds=document.nodes.map(n=>n.itemId); const image=parseDataImage(previewDataUrl??""); const raw=await askGeminiJson<unknown>({prompt:`Critique this manual outfit. Never invent/mutate garments. Item IDs: ${itemIds.join(", ")}. Roles: ${document.nodes.map(n=>`${n.itemId}:${n.wearingRole}`).join(", ")}. Deterministic: ${JSON.stringify(deterministic)}. Return summary, visualScores(color,silhouette,composition,occasion), strengths, issues(code,itemIds,message), suggestions(role,reason), styleTags, confidence.`,images:image?[image]:[],temperature:.15}); return parseManualGeminiCritique(raw,itemIds); }
