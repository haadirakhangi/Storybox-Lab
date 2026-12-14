import type { Metadata } from "next";
import { PageShell } from "@/components/ui/PageShell";
import Content from "@/content/minhash.mdx";

export const metadata: Metadata = {
  title: "Which documents does MinHash flag as near-duplicates?",
  description: "Exact hashes, shingles, MinHash signatures and LSH bands, computed with the notebook's own functions, on real near duplicates of the Notebook 3 crawl.",
};

const SCENES = [
  { id: "exact", title: "When are two stories “the same”?" },
  { id: "shingles", title: "How much do two texts overlap?" },
  { id: "minhash", title: "Why 128 numbers are enough" },
  { id: "lsh", title: "Which pairs are compared at all?" },
  { id: "real", title: "Does it work on the real crawl?" },
  { id: "explain", title: "Explain it in your own words" },
];

export default function MinHashPage() {
  return (
    <PageShell scenes={SCENES} predictionPrefix="dedup-">
      <Content />
    </PageShell>
  );
}
