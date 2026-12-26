"use client";

import PanelFrame from "../PanelFrame";
import type { SavedLook } from "../Lookbook";

export default function BoardsPanel({ onClose }: { looks: SavedLook[]; initialLookId: string | null; initialBoardId: string | null; onClose: () => void }) {
  return <PanelFrame title="Boards" onClose={onClose}>{null}</PanelFrame>;
}
