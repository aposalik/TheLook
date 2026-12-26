import type { Metadata } from "next";
import JoinBoard from "@/app/components/boards/JoinBoard";

// The URL is the invitation, so it must not leak through referrers or search engines.
export const metadata: Metadata = {
  title: "Board invitation | TheLook",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function JoinBoardPage({ params }: { params: Promise<{ token: string }> }) {
  return <JoinBoard token={(await params).token} />;
}
