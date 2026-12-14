import type { Metadata } from "next";
import { PageShell } from "@/components/ui/PageShell";
import Content from "@/content/heads.mdx";

export const metadata: Metadata = {
  title: "What do the heads of the trained model look at?",
  description: "The trained character GPT of Notebook 2, running in the browser: all 48 attention maps, an induction head that copies names, and the reference ablations.",
};

const SCENES = [
  { id: "maps", title: "Do all heads look at the same places?" },
  { id: "copy", title: "How can it repeat a new name?" },
  { id: "ablations", title: "Which part matters most?" },
  { id: "explain", title: "Explain it in your own words" },
];

export default function HeadsPage() {
  return (
    <PageShell scenes={SCENES} predictionPrefix="heads-">
      <Content />
    </PageShell>
  );
}
