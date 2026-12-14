import type { Metadata } from "next";
import { PageShell } from "@/components/ui/PageShell";
import Content from "@/content/bigram.mdx";

export const metadata: Metadata = {
  title: "What can a model with one character of memory do?",
  description: "The long tail of words, the bigram count table, sampling, bits per character and add-α smoothing, on the real stories of Notebook 1.",
};

const SCENES = [
  { id: "words", title: "Why characters, not words?" },
  { id: "counts", title: "What follows a character?" },
  { id: "sample", title: "How does the model write?" },
  { id: "bits", title: "How surprised is the model?" },
  { id: "alpha", title: "What about unseen pairs?" },
  { id: "explain", title: "Explain it in your own words" },
];

export default function BigramPage() {
  return (
    <PageShell scenes={SCENES} predictionPrefix="bg-">
      <Content />
    </PageShell>
  );
}
