export type WorkspaceMode = "fitting" | "studio";

export function workspaceModeFromPath(pathname: string): WorkspaceMode {
  return pathname === "/studio" || pathname.startsWith("/studio/") ? "studio" : "fitting";
}

export function workspacePath(mode: WorkspaceMode): "/app" | "/studio" {
  return mode === "studio" ? "/studio" : "/app";
}

export const WORKSPACE_TOOLS = ["calendar", "boards", "gaps"] as const;
export type WorkspaceTool = (typeof WORKSPACE_TOOLS)[number];

export function workspaceToolFromParam(value: string | null): WorkspaceTool | null {
  return WORKSPACE_TOOLS.find((tool) => tool === value) ?? null;
}
