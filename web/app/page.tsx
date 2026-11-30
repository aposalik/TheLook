import { getCatalog } from "@/lib/recommend";
import WorkspaceShell from "./components/WorkspaceShell";

export default function Home() {
  return <WorkspaceShell catalog={getCatalog()} initialMode="fitting" />;
}
