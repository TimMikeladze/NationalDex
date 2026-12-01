import type { Metadata } from "next";
import { CollageEditor } from "./client";

// A collage lives in one browser's storage, so its page is nobody else's.
export const metadata: Metadata = {
  title: "Collage",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CollagePage({ params }: PageProps) {
  const { id } = await params;
  return <CollageEditor collageId={id} />;
}
