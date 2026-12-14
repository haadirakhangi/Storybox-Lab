import type { Metadata } from "next";
import { NotebookPage } from "@/components/ui/NotebookPage";
import { notebook } from "@/lib/course";

export const metadata: Metadata = { title: `Notebook 1: ${notebook(1)!.title}` };

export default function Page() {
  return <NotebookPage n={1} />;
}
