"use client";

import { useState } from "react";
import PanelFrame from "../PanelFrame";
import type { SavedLook } from "../Lookbook";
import BoardList from "./BoardList";
import BoardView from "./BoardView";

export default function BoardsPanel({ looks, initialLookId, initialBoardId, onClose }: { looks: SavedLook[]; initialLookId: string | null; initialBoardId: string | null; onClose: () => void }) {
  const [boardId, setBoardId] = useState(initialBoardId);
  const [lookId, setLookId] = useState(initialLookId);
  const manualOutfits = looks.filter((look) => look.origin === "manual");
  const lookToAdd = manualOutfits.find((look) => look.id === lookId) ?? null;

  return (
    <PanelFrame title="Boards" description="Private boards you share with people you invite. Refresh to see their latest changes." onClose={onClose}>
      {boardId
        ? <BoardView key={boardId} boardId={boardId} manualOutfits={manualOutfits} onBack={() => setBoardId(null)} />
        : <BoardList lookToAdd={lookToAdd} onCancelAdd={() => setLookId(null)} onOpen={(id) => { setLookId(null); setBoardId(id); }} />}
    </PanelFrame>
  );
}
