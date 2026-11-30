import type { Metadata } from "next";
import WorkspaceShell from "@/app/components/WorkspaceShell";
import { getCatalog } from "@/lib/recommend";

export const metadata: Metadata = {
  title: "Outfit Studio · TheLook",
  description: "Build a manual outfit from your own wardrobe.",
};

export default function OutfitStudioPage() {
  return <WorkspaceShell catalog={getCatalog()} initialMode="studio" />;
}
