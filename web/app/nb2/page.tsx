import type { Metadata } from "next";
import { NotebookPage } from "@/components/ui/NotebookPage";
import { notebook } from "@/lib/course";

export const metadata: Metadata = { title: `Notebook 2: ${notebook(2)!.title}` };

export default function Page() {
  return <NotebookPage n={2} />;
}
