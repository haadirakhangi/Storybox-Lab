import type { Metadata } from "next";
import { PageShell } from "@/components/ui/PageShell";
import Content from "@/content/descent.mdx";

export const metadata: Metadata = {
  title: "How does gradient descent find the counted answer?",
  description: "The learning rate on a parabola, softmax and cross-entropy, and the neural bigram trained in the browser until it matches the counting model.",
};

const SCENES = [
  { id: "lr", title: "How big should a step be?" },
  { id: "softmax", title: "From logits to a loss" },
  { id: "train", title: "Can gradient descent find the counts?" },
  { id: "explain", title: "Explain it in your own words" },
];

export default function DescentPage() {
  return (
    <PageShell scenes={SCENES} predictionPrefix="gd-">
      <Content />
    </PageShell>
  );
}
