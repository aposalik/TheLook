import { useId } from "react";

export const PRIMARY = "inline-flex items-center justify-center gap-2 rounded-xl bg-[#1A1A1A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-50";
export const SECONDARY = "inline-flex items-center justify-center gap-2 rounded-xl border border-[#D9D2C7] bg-white px-4 py-2.5 text-sm font-semibold text-[#3F3932] transition hover:bg-[#F7F5F0] disabled:opacity-50";

/** A radio group drawn as one row of equal buttons. */
export function Segmented<Value extends string>({ legend, options, value, onChange, disabled }: {
  legend: string;
  options: ReadonlyArray<{ value: Value; label: string; hint?: string }>;
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset disabled={disabled}>
      <legend className="text-xs font-semibold text-[#5F4C34]">{legend}</legend>
      <div className="mt-2 grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] p-1">
        {options.map((option) => (
          <label key={option.value} className={`cursor-pointer rounded-lg px-2 py-2 text-center text-xs font-semibold transition focus-within:ring-2 focus-within:ring-[#C4A882] ${value === option.value ? "bg-white text-[#1A1A1A] shadow-sm" : "text-[#81786d]"}`}>
            <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="sr-only" />
            {option.label}
            {option.hint && <span className="block text-[11px] font-normal text-[#6F6861]">{option.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
