import type { Metadata } from "next";
import { PageShell } from "@/components/ui/PageShell";
import Content from "@/content/rope.mdx";

export const metadata: Metadata = {
  title: "How does a transformer know where a word stands?",
  description: "Turn queries and keys yourself: why RoPE makes attention scores depend only on the distance.",
};

const SCENES = [
  { id: "order", title: "Does attention notice word order?" },
  { id: "clock", title: "Turning arrows" },
  { id: "speeds", title: "Many clocks, many speeds" },
  { id: "values", title: "Why only queries and keys?" },
  { id: "code", title: "From picture to code" },
  { id: "explain", title: "Explain it in your own words" },
];

export default function RopePage() {
  return (
    <PageShell scenes={SCENES} predictionPrefix="rope-">
      <Content />
    </PageShell>
  );
}
