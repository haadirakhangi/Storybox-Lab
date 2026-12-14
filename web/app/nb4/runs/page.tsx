import type { Metadata } from "next";
import { PageShell } from "@/components/ui/PageShell";
import { RunsDataProvider } from "@/components/viz/runs/RunsData";
import Content from "@/content/runs.mdx";

export const metadata: Metadata = {
  title: "What changes if we change one setting?",
  description: "Predict, then compare real StoryBox training runs that differ in one setting each.",
};

const SCENES = [
  { id: "read", title: "How to read a training curve" },
  { id: "noise", title: "Two identical runs" },
  { id: "data", title: "What did cleaning buy?" },
  { id: "optim", title: "Learning rate, warmup, decay" },
  { id: "systems", title: "Precision and micro-batches" },
  { id: "explain", title: "Explain it in your own words" },
];

export default function RunsPage() {
  return (
    <RunsDataProvider>
      <PageShell scenes={SCENES} predictionPrefix="runs-">
        <Content />
      </PageShell>
    </RunsDataProvider>
  );
}
