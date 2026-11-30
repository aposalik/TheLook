export type WorkspaceMode = "fitting" | "studio";

export function workspaceModeFromPath(pathname: string): WorkspaceMode {
  return pathname === "/studio" || pathname.startsWith("/studio/") ? "studio" : "fitting";
}

export function workspacePath(mode: WorkspaceMode): "/" | "/studio" {
  return mode === "studio" ? "/studio" : "/";
}
