import type { ManualLookAnalysis } from "@/lib/studio/analysis";
import type { ManualGeminiCritique } from "@/lib/studio/gemini-critic";

/** Analysis and critique of the current outfit, shown under the desktop canvas and in the phone's Style sheet. */
export default function StudioResults({ analysis, critique, warning }: {
  analysis: ManualLookAnalysis | null;
  critique: ManualGeminiCritique | null;
  warning: string | null;
}) {
  return (
    <>
      {analysis && <section aria-label="Outfit analysis" className="mx-auto mb-3 w-[calc(100%-1.5rem)] max-w-[1600px] rounded-2xl border border-[#ded8cd] bg-white p-4 sm:px-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#8b8174]">Deterministic analysis</p><p className="mt-1 text-sm font-bold">{analysis.hardValid ? "Physically compatible" : "Creative look · compatibility warnings"} <span className="text-[#1f6b55]">{Math.round(analysis.scores.total * 100)}%</span></p></div><div className="flex gap-2">{analysis.tags.map((tag) => <span key={tag} className="rounded-full bg-[#f1ede6] px-2.5 py-1 text-[10px] font-semibold">{tag}</span>)}</div></div><p className="mt-2 text-xs text-[#675f55]">{analysis.explanation}</p>{analysis.issues.length > 0 && <ul className="mt-3 space-y-1 text-xs text-[#8d5145]">{analysis.issues.map((issue) => <li key={issue.code}>• {issue.message}</li>)}</ul>}<div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">{Object.entries(analysis.scores).filter(([key]) => key !== "total").map(([key, value]) => <div key={key} className="rounded-lg bg-[#f8f6f1] px-2 py-1.5 text-center"><p className="text-[8px] uppercase text-[#91877a]">{key}</p><p className="text-xs font-bold">{Math.round(value * 100)}%</p></div>)}</div></section>}
      {critique && <section aria-label="Gemini visual critique" className="mx-auto mb-3 w-[calc(100%-1.5rem)] max-w-[1600px] rounded-2xl border border-[#d9cce7] bg-[#faf7fd] p-4 sm:px-5"><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#725d8a]">Gemini visual critique</p><p className="mt-1 text-sm font-bold">{critique.summary}</p><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{Object.entries(critique.visualScores).map(([key,value]) => <div key={key} className="rounded-lg bg-white px-2 py-1.5 text-center"><p className="text-[8px] uppercase text-[#83738f]">{key}</p><p className="text-xs font-bold">{Math.round(value * 100)}%</p></div>)}</div>{critique.strengths.length > 0 && <p className="mt-3 text-xs text-[#5d4c6d]">{critique.strengths.join(" · ")}</p>}{critique.issues.map((issue) => <p key={issue.code} className="mt-1 text-xs text-[#8d5145]">• {issue.message}</p>)}{critique.suggestions.map((suggestion) => <p key={suggestion.role} className="mt-1 text-xs text-[#5d4c6d]">Try improving the {suggestion.role}: {suggestion.reason}</p>)}</section>}
      {warning && !critique && <p className="mx-auto mb-3 max-w-[1600px] px-4 text-xs text-[#75684d]">{warning}</p>}
    </>
  );
}
