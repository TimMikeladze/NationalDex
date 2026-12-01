import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Card Collage Maker — Pokémon TCG Wallpapers",
  description:
    "Arrange Pokémon cards into a masonry collage on an endless canvas, style it, and export it as an image or a wallpaper for your phone, tablet or desktop.",
  alternates: {
    canonical: "/collages",
  },
  openGraph: {
    title: "Pokémon Card Collage Maker",
    description:
      "Build a masonry wall of Pokémon cards and save it as a wallpaper.",
  },
};

export default function CollagesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
