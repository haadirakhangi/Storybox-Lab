import type { Metadata } from "next";
import { PageShell } from "@/components/ui/PageShell";
import Content from "@/content/attention.mdx";

export const metadata: Metadata = {
  title: "How does an attention head decide where to look?",
  description: "Causal averaging, scores and weights, the √d_h scaling, the weighted sum of the values and multi-head attention, step by step on a six-word sentence.",
};

const SCENES = [
  { id: "average", title: "How can a word sum up the past?" },
  { id: "scores", title: "Which earlier word matters most?" },
  { id: "scale", title: "Why divide by √d_h?" },
  { id: "values", title: "What does a word take?" },
  { id: "heads", title: "Why several heads?" },
  { id: "explain", title: "Explain it in your own words" },
];

export default function AttentionPage() {
  return (
    <PageShell scenes={SCENES} predictionPrefix="att-">
      <Content />
    </PageShell>
  );
}
