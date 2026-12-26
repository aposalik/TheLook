import type { Metadata } from "next";
import WorkspaceShell from "@/app/components/WorkspaceShell";
import { getCatalog } from "@/lib/recommend";

export const metadata: Metadata = {
  title: "Fitting Room · TheLook",
  description: "Generate weather-aware outfits from your wardrobe and preview them on your avatar.",
};

export default function FittingRoomAppPage() {
  return <WorkspaceShell catalog={getCatalog()} initialMode="fitting" />;
}
