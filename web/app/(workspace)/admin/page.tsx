import type { Metadata } from "next";
import AdminControlCenter from "@/app/components/admin/AdminControlCenter";

export const metadata: Metadata = {
  title: "Control Room · TheLook",
  description: "TheLook operations and administration control center.",
};

export default function AdminPage() {
  return <AdminControlCenter />;
}
