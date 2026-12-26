"use client";

import PanelFrame from "../PanelFrame";
import type { SavedLook } from "../Lookbook";

export default function CalendarPanel({ onClose }: { looks: SavedLook[]; initialLookId: string | null; onClose: () => void }) {
  return <PanelFrame title="Outfit calendar" onClose={onClose}>{null}</PanelFrame>;
}
