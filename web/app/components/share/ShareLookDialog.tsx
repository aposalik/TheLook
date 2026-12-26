"use client";

import PanelFrame from "../PanelFrame";
import type { SavedLook } from "../Lookbook";

export default function ShareLookDialog({ onClose }: { look: SavedLook; onClose: () => void }) {
  return <PanelFrame title="Share outfit" onClose={onClose}>{null}</PanelFrame>;
}
