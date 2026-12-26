import type { StudioEditorState, StudioNode } from "./editor";
import type { StudioAspectRatio, StudioTemplateId, StudioWearingRole } from "./document";

export type StudioTemplate = {
  id: Exclude<StudioTemplateId, "blank">;
  name: string;
  description: string;
  aspectRatio: StudioAspectRatio;
  background: { type: "solid" | "gradient"; value: string };
};

export const STUDIO_TEMPLATES: readonly StudioTemplate[] = [
  {
    id: "flat-lay",
    name: "Flat lay",
    description: "A clean top-to-bottom outfit layout.",
    aspectRatio: "4:5",
    background: { type: "solid", value: "#f4f0e8" },
  },
  {
    id: "editorial",
    name: "Editorial",
    description: "An offset composition with stronger scale contrast.",
    aspectRatio: "3:4",
    background: { type: "gradient", value: "linear-gradient(145deg, #f5efe6 0%, #ddd2c3 100%)" },
  },
  {
    id: "packing-board",
    name: "Packing board",
    description: "A compact grid for comparing travel pieces.",
    aspectRatio: "1:1",
    background: { type: "solid", value: "#eef0ea" },
  },
] as const;

type Transform = Pick<StudioNode, "x" | "y" | "width" | "height" | "rotation">;

const FLAT_LAY: Record<StudioWearingRole, Transform> = {
  base: { x: 0.3, y: 0.08, width: 0.4, height: 0.32, rotation: 0 },
  mid: { x: 0.08, y: 0.1, width: 0.34, height: 0.32, rotation: -5 },
  outer: { x: 0.56, y: 0.09, width: 0.38, height: 0.38, rotation: 5 },
  bottom: { x: 0.31, y: 0.42, width: 0.38, height: 0.4, rotation: 0 },
  shoe: { x: 0.32, y: 0.78, width: 0.36, height: 0.16, rotation: 0 },
  accessory: { x: 0.7, y: 0.62, width: 0.2, height: 0.2, rotation: 8 },
};

function role(node: StudioNode): StudioWearingRole {
  const item = node.item;
  if (item.category === "bottom" || item.slot === "bottom") return "bottom";
  if (item.category === "shoe" || item.slot === "shoe") return "shoe";
  if (item.category === "accessory" || item.slot === "accessory") return "accessory";
  if (item.layer === "outer" || item.slot === "outerwear") return "outer";
  if (item.layer === "mid") return "mid";
  return "base";
}

function packingTransform(index: number): Transform {
  const column = index % 3;
  const row = Math.floor(index / 3);
  return { x: 0.055 + column * 0.315, y: 0.055 + row * 0.235, width: 0.26, height: 0.19, rotation: 0 };
}

function editorialTransform(node: StudioNode, index: number): Transform {
  const wearingRole = role(node);
  if (wearingRole === "accessory") return { x: 0.68, y: 0.12 + (index % 2) * 0.24, width: 0.22, height: 0.22, rotation: 10 };
  if (wearingRole === "shoe") return { x: 0.55, y: 0.72, width: 0.36, height: 0.18, rotation: -7 };
  if (wearingRole === "bottom") return { x: 0.42, y: 0.4, width: 0.43, height: 0.46, rotation: 4 };
  return { x: 0.08 + (index % 2) * 0.08, y: 0.08 + (index % 3) * 0.04, width: 0.5, height: 0.46, rotation: -5 + (index % 2) * 8 };
}

export function applyStudioTemplate(state: StudioEditorState, templateId: StudioTemplate["id"]): StudioEditorState {
  const nodes = state.present.nodes.map((node, index) => ({
    ...node,
    ...(templateId === "packing-board"
      ? packingTransform(index)
      : templateId === "editorial"
        ? editorialTransform(node, index)
        : FLAT_LAY[role(node)]),
  }));
  return {
    past: [...state.past, state.present].slice(-100),
    present: { nodes, selectedNodeId: state.present.selectedNodeId },
    future: [],
  };
}

export function getStudioTemplate(templateId: StudioTemplate["id"]): StudioTemplate {
  const template = STUDIO_TEMPLATES.find((candidate) => candidate.id === templateId);
  if (!template) throw new Error("Unknown Studio template.");
  return template;
}
