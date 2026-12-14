import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "For instructors",
  description: "Using StoryBox Lab in lectures, linking to exact settings, and keeping it up to date.",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-[1.25rem] font-semibold text-ink">{title}</h2>
      <div className="prose-sb text-[16px]">{children}</div>
    </section>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return <code>{children}</code>;
}

export default function InstructorsPage() {
  return (
    <main className="mx-auto max-w-[820px] px-5 pt-12 pb-8">
      <div className="mb-3 text-[13px] font-medium tracking-wide text-ink-3">For instructors and tutors</div>
      <h1 className="text-[2.2rem] font-bold tracking-tight text-ink">Using StoryBox Lab in the course</h1>
      <p className="mt-2 max-w-[62ch] text-[1.05rem] text-ink-2">
        Each exploration accompanies sections of a notebook. Students work through it on their own, and it can also be shown in a session.
      </p>

      <Section title="In a lecture or tutorial">
        <ul>
          <li>
            Press <Code>P</Code> on an exploration (or click <b>Lecture mode</b>) to show one scene at a time, in large type, without the reading text.
            Use ←/→ or a presenter remote to move between scenes, and <Code>Esc</Code> to leave.
          </li>
          <li>
            Each scene starts with a question. Asking the room for a show of hands before clicking an answer works well: the guided steps then
            reveal who was right.
          </li>
          <li>
            “Skip the steps: show all controls” unlocks a widget completely, for free demonstrations.
          </li>
        </ul>
      </Section>

      <Section title="Linking to an exact setting">
        <p>
          Every slider and toggle is stored in the address bar. Set a widget up as you want it, copy the URL, and put it on a slide or into a notebook
          cell. Add <Code>#scene-id</Code> to jump to a scene, and <Code>?present</Code> to open it directly in lecture mode, for example{" "}
          <Code>/nb4/rope/?m=40&amp;n=37#clock</Code>.
        </p>
      </Section>

      <Section title="Data behind the explorations">
        <ul>
          <li>
            <b>Attention</b> (2.1) and <b>rotary position embeddings</b> (4.1) need no data: everything is computed in the browser with the
            formulas of the <Code>storybox</Code> package.
          </li>
          <li>
            The <b>Notebook 1</b> pages use the pair counts of the Notebook 1 corpus, <b>MinHash</b> (3.1) uses real pairs from the Notebook 3
            dev split, and <b>the trained heads</b> (2.2) run the character GPT of Notebook 2 in the browser. These exports run on a CPU.
          </li>
          <li>
            <b>Sampling</b> (4.2) runs the trained Notebook 4 model in the browser, and <b>What changes if…?</b> (4.3) shows 14 real training
            runs. Both come from a Colab notebook, about 1.5 hours on one GPU.
          </li>
          <li>
            Automated tests check that the numbers on the pages match the Python code of the course. The source code and the export tools are in the
            StoryBox Lab repository.
          </li>
        </ul>
      </Section>

      <Section title="Next semester">
        <ul>
          <li>
            <Code>web/lib/course.ts</Code> holds the semester, the notebook titles and the list of explorations. The landing page, the menus and the
            breadcrumbs are generated from it. A notebook appears on the site once it is marked <Code>released</Code>.
          </li>
          <li>
            The text of each exploration is in <Code>web/content/*.mdx</Code> and can be edited like Markdown. The glossary is in{" "}
            <Code>web/lib/glossary.ts</Code>.
          </li>
          <li>
            A new exploration is a page under <Code>web/app/nbX/&lt;name&gt;/</Code>, its text in <Code>web/content/</Code>, and one entry in{" "}
            <Code>course.ts</Code>. The README of the source folder describes the data, the build, the checks and the deploy.
          </li>
        </ul>
      </Section>

      <p className="mt-10 text-[15px] text-ink-2">
        <Link href="/" className="sb-focus rounded text-accent hover:underline">
          ← Back to the explorations
        </Link>
      </p>
    </main>
  );
}
