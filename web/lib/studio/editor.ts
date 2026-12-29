import type { Item } from "../recommend";
import type { StudioWearingRole } from "./document";

export const MAX_STUDIO_NODES = 12;
const MAX_HISTORY = 100;

export type NodeTransform = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

export type StudioNode = NodeTransform & {
  id: string;
  item: Item;
  zIndex: number;
  locked: boolean;
  wearingRole?: StudioWearingRole;
};

export type StudioSnapshot = {
  nodes: StudioNode[];
  selectedNodeId: string | null;
};

export type StudioEditorState = {
  past: StudioSnapshot[];
  present: StudioSnapshot;
  future: StudioSnapshot[];
};

function cloneSnapshot(snapshot: StudioSnapshot): StudioSnapshot {
  return {
    selectedNodeId: snapshot.selectedNodeId,
    nodes: snapshot.nodes.map((node) => ({ ...node })),
  };
}

function commit(state: StudioEditorState, present: StudioSnapshot): StudioEditorState {
  return {
    past: [...state.past, cloneSnapshot(state.present)].slice(-MAX_HISTORY),
    present,
    future: [],
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function defaultTransform(item: Item, index: number): NodeTransform {
  const offset = (index % 4) * 0.018;
  if (item.category === "bottom" || item.slot === "bottom") {
    return { x: 0.32 + offset, y: 0.5 + offset, width: 0.36, height: 0.38, rotation: 0 };
  }
  if (item.category === "shoe" || item.slot === "shoe") {
    return { x: 0.33 + offset, y: 0.79 - offset, width: 0.34, height: 0.16, rotation: 0 };
  }
  if (item.category === "accessory" || item.slot === "accessory") {
    return { x: 0.68 - offset, y: 0.2 + offset, width: 0.22, height: 0.22, rotation: 0 };
  }
  if (item.category === "dress" || item.slot === "dress") {
    return { x: 0.28 + offset, y: 0.14 + offset, width: 0.44, height: 0.62, rotation: 0 };
  }
  return { x: 0.3 + offset, y: 0.12 + offset, width: 0.4, height: 0.36, rotation: 0 };
}

export function inferWearingRole(item: Item): StudioWearingRole {
  if (item.category === "bottom" || item.slot === "bottom") return "bottom";
  if (item.category === "shoe" || item.slot === "shoe") return "shoe";
  if (item.category === "accessory" || item.slot === "accessory") return "accessory";
  if (item.layer === "outer" || item.slot === "outerwear") return "outer";
  if (item.layer === "mid") return "mid";
  return "base";
}

function createId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  return `studio-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function normalizeOrder(nodes: StudioNode[]): StudioNode[] {
  return nodes
    .slice()
    .sort((a, b) => a.zIndex - b.zIndex)
    .map((node, zIndex) => ({ ...node, zIndex }));
}

export function createEditorState(nodes: StudioNode[] = []): StudioEditorState {
  return {
    past: [],
    present: { nodes: normalizeOrder(nodes), selectedNodeId: null },
    future: [],
  };
}

export function selectNode(state: StudioEditorState, id: string | null): StudioEditorState {
  if (state.present.selectedNodeId === id) return state;
  return { ...state, present: { ...state.present, selectedNodeId: id } };
}

export function addGarment(
  state: StudioEditorState,
  item: Item,
  position?: Pick<NodeTransform, "x" | "y">,
  wearingRole?: StudioWearingRole,
): StudioEditorState {
  if (state.present.nodes.length >= MAX_STUDIO_NODES) return state;
  const initial = defaultTransform(item, state.present.nodes.length);
  const node: StudioNode = {
    id: createId(),
    item,
    zIndex: state.present.nodes.length,
    locked: false,
    wearingRole,
    ...initial,
    ...(position ? {
      x: clamp(position.x - initial.width / 2, -0.8, 0.95),
      y: clamp(position.y - initial.height / 2, -0.8, 0.95),
    } : {}),
  };
  return commit(state, {
    nodes: [...state.present.nodes, node],
    selectedNodeId: node.id,
  });
}

/** Puts garments that were added while this outfit was still loading on top of it, as one undo step. */
export function addEarlyGarments(state: StudioEditorState, early: StudioSnapshot): StudioEditorState {
  const nodes = [...state.present.nodes, ...normalizeOrder(early.nodes)].slice(0, MAX_STUDIO_NODES);
  if (nodes.length === state.present.nodes.length) return state;
  return commit(state, {
    nodes: nodes.map((node, zIndex) => ({ ...node, zIndex })),
    selectedNodeId: early.selectedNodeId,
  });
}

/** Swap the garment on a node in place. Allowed on locked nodes: a lock protects the layout, which does not change. */
export function replaceGarment(state: StudioEditorState, id: string, item: Item): StudioEditorState {
  const target = state.present.nodes.find((node) => node.id === id);
  if (!target || state.present.nodes.some((node) => node.item.id === item.id)) return state;
  // Pin the role before the item changes, or a node that relied on inference would take the new item's role.
  const wearingRole = target.wearingRole ?? inferWearingRole(target.item);
  return commit(state, {
    nodes: state.present.nodes.map((node) => node.id === id ? { ...node, item, wearingRole } : node),
    selectedNodeId: id,
  });
}

export function transformNode(
  state: StudioEditorState,
  id: string,
  patch: Partial<NodeTransform>,
): StudioEditorState {
  let changed = false;
  const nodes = state.present.nodes.map((node) => {
    if (node.id !== id || node.locked) return node;
    const next: StudioNode = {
      ...node,
      x: patch.x === undefined ? node.x : clamp(patch.x, -0.8, 0.95),
      y: patch.y === undefined ? node.y : clamp(patch.y, -0.8, 0.95),
      width: patch.width === undefined ? node.width : clamp(patch.width, 0.05, 1.5),
      height: patch.height === undefined ? node.height : clamp(patch.height, 0.05, 1.5),
      rotation: patch.rotation === undefined ? node.rotation : clamp(patch.rotation, -180, 180),
    };
    changed = next.x !== node.x || next.y !== node.y || next.width !== node.width
      || next.height !== node.height || next.rotation !== node.rotation;
    return next;
  });
  if (!changed) return state;
  return commit(state, { ...state.present, nodes, selectedNodeId: id });
}

function moveOrder(state: StudioEditorState, id: string, direction: -1 | 1): StudioEditorState {
  const nodes = normalizeOrder(state.present.nodes);
  const index = nodes.findIndex((node) => node.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= nodes.length) return state;
  [nodes[index], nodes[target]] = [nodes[target]!, nodes[index]!];
  return commit(state, {
    selectedNodeId: id,
    nodes: normalizeOrder(nodes.map((node, zIndex) => ({ ...node, zIndex }))),
  });
}

export function bringForward(state: StudioEditorState, id: string): StudioEditorState {
  return moveOrder(state, id, 1);
}

export function sendBackward(state: StudioEditorState, id: string): StudioEditorState {
  return moveOrder(state, id, -1);
}

/** Move a node straight to a stacking position, where 0 is the back. One undo step, however far it moves. */
export function moveNodeToIndex(state: StudioEditorState, id: string, index: number): StudioEditorState {
  const nodes = normalizeOrder(state.present.nodes);
  const from = nodes.findIndex((node) => node.id === id);
  const target = clamp(index, 0, nodes.length - 1);
  if (from < 0 || from === target) return state;
  nodes.splice(target, 0, nodes.splice(from, 1)[0]!);
  return commit(state, { selectedNodeId: id, nodes: nodes.map((node, zIndex) => ({ ...node, zIndex })) });
}

export function toggleNodeLock(state: StudioEditorState, id: string): StudioEditorState {
  const nodes = state.present.nodes.map((node) => node.id === id ? { ...node, locked: !node.locked } : node);
  if (nodes.every((node, index) => node === state.present.nodes[index])) return state;
  return commit(state, { ...state.present, nodes, selectedNodeId: id });
}

export function deleteSelected(state: StudioEditorState): StudioEditorState {
  const id = state.present.selectedNodeId;
  if (!id) return state;
  const nodes = state.present.nodes.filter((node) => node.id !== id);
  if (nodes.length === state.present.nodes.length) return state;
  return commit(state, { nodes: normalizeOrder(nodes), selectedNodeId: null });
}

export function clearCanvas(state: StudioEditorState): StudioEditorState {
  if (!state.present.nodes.length) return state;
  return commit(state, { nodes: [], selectedNodeId: null });
}

export function undo(state: StudioEditorState): StudioEditorState {
  const previous = state.past.at(-1);
  if (!previous) return state;
  return {
    past: state.past.slice(0, -1),
    present: cloneSnapshot(previous),
    future: [cloneSnapshot(state.present), ...state.future].slice(0, MAX_HISTORY),
  };
}

export function redo(state: StudioEditorState): StudioEditorState {
  const next = state.future[0];
  if (!next) return state;
  return {
    past: [...state.past, cloneSnapshot(state.present)].slice(-MAX_HISTORY),
    present: cloneSnapshot(next),
    future: state.future.slice(1),
  };
}
