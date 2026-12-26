/** Shown in workspace panels when the server answers 401 (signed out) or 403 (guest). */
export default function AccountPrompt({ message, status }: { message: string; status: 401 | 403 }) {
  const guest = status === 403;
  return (
    <div className="rounded-2xl border border-[#E8E3DB] bg-[#F7F5F0] p-6 text-center">
      <p className="text-sm">{message}</p>
      {/* Not a Link: the workspace reads ?auth only when it mounts, so this needs a full page load. */}
      <a href={guest ? "?auth=create" : "?auth=signin"} className="mt-4 inline-flex h-10 items-center rounded-xl bg-[#1A1A1A] px-4 text-xs font-semibold text-white">{guest ? "Create an account" : "Sign in"}</a>
    </div>
  );
}
