export default function OutfitStudioLoading() {
  return (
    <main className="min-h-screen bg-[#efebe4] p-4 max-md:h-dvh max-md:min-h-0 max-md:p-0">
      <div className="flex h-full flex-col md:hidden">
        <div className="h-13 animate-pulse bg-white/70" />
        <div className="grid min-h-0 flex-1 place-items-center p-6"><div className="aspect-[4/5] max-h-full w-full animate-pulse rounded-2xl bg-white/75" /></div>
        <div className="h-[228px] animate-pulse rounded-t-3xl bg-white" />
      </div>
      <div className="mx-auto h-16 max-w-[1600px] animate-pulse max-md:hidden rounded-2xl bg-white/70" />
      <div className="mx-auto mt-4 grid max-w-[1600px] max-md:hidden gap-4 lg:grid-cols-[210px_1fr_230px]">
        <div className="hidden h-[640px] animate-pulse rounded-3xl bg-white/60 lg:block" />
        <div className="mx-auto aspect-[4/5] h-[640px] max-h-[75vh] animate-pulse rounded-3xl bg-white/75" />
        <div className="hidden h-[640px] animate-pulse rounded-3xl bg-white/60 lg:block" />
      </div>
    </main>
  );
}
