import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pokémon card canvas",
  description:
    "Explore Pokemon TCG and TCG Pocket cards on an endless canvas — drag in any direction and new cards keep appearing, pinch to zoom, tap one to look closer.",
  alternates: {
    canonical: "/cards/canvas",
  },
  openGraph: {
    title: "Pokémon card canvas",
    description:
      "An endless wall of Pokémon cards — drag anywhere and new cards appear.",
  },
};

export default function CardsCanvasLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
