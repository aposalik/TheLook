import type { Metadata } from "next";
import LandingPage from "./components/marketing/LandingPage";

export const metadata: Metadata = {
  title: "TheLook · See your clothes on you before you get dressed",
  description: "Add photos of the clothes you own, get outfits that suit the weather, and see them on your own photo.",
};

export default function HomePage() {
  return <LandingPage />;
}
