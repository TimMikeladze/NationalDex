import Link from "@/components/link";
import { breadcrumbJsonLd, JsonLd } from "@/lib/seo";
import { CanvasPageClient } from "./client-page";

export default function CardsCanvasPage() {
  const jsonLd = [
    breadcrumbJsonLd([
      { name: "Cards", path: "/cards" },
      { name: "Canvas", path: "/cards/canvas" },
    ]),
  ];

  return (
    <>
      <JsonLd data={jsonLd} />

      {/* The wall is fetched in the browser, so this is the crawlable
          description of what the route is and the way back into the grid. */}
      <h1 className="sr-only">An endless canvas of Pokémon cards</h1>
      <noscript>
        <p className="px-4 py-6 text-sm">
          The canvas needs JavaScript.{" "}
          <Link href="/cards" className="underline underline-offset-4">
            Browse the card grid
          </Link>{" "}
          instead.
        </p>
      </noscript>

      <CanvasPageClient />
    </>
  );
}
