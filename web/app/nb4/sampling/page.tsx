import type { Metadata } from "next";
import { PageShell } from "@/components/ui/PageShell";
import { SamplingDataProvider } from "@/components/viz/sampling/SamplingData";
import Content from "@/content/sampling.mdx";

export const metadata: Metadata = {
  title: "How does a model turn probabilities into a story?",
  description: "Temperature, top-k and top-p on the real next-token distributions of a trained StoryBox model.",
};

const SCENES = [
  { id: "temperature", title: "What does the temperature do?" },
  { id: "topk", title: "Top-k or top-p?" },
  { id: "compound", title: "Why long stories go off the rails" },
  { id: "live", title: "Write with the real model" },
  { id: "explain", title: "Explain it in your own words" },
];

export default function SamplingPage() {
  return (
    <SamplingDataProvider>
      <PageShell scenes={SCENES} predictionPrefix="samp-">
        <Content />
      </PageShell>
    </SamplingDataProvider>
  );
}
