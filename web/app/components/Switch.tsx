/** On/off switch. The track is 44×24, inside a 44px-tall hit area that takes no extra room in its row. */
export default function Switch({ checked, label, disabled, onChange }: {
  checked: boolean;
  label: string;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className="group -my-2.5 flex h-11 w-11 shrink-0 items-center rounded-full outline-none disabled:opacity-60"
    >
      <span className={`flex h-6 w-full items-center rounded-full px-0.5 transition-colors duration-200 group-focus-visible:ring-2 group-focus-visible:ring-[#1A1A1A] group-focus-visible:ring-offset-2 ${checked ? "bg-[#1A1A1A]" : "bg-[#CFC7BA]"}`}>
        <span className={`h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 motion-reduce:transition-none ${checked ? "translate-x-5" : ""}`} />
      </span>
    </button>
  );
}
