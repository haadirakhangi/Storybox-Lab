import Link from "next/link";
import { COURSE } from "@/lib/course";

export function SiteFooter() {
  return (
    <footer className="hide-in-lecture mt-16 border-t border-line">
      <div className="mx-auto grid max-w-[1280px] gap-6 px-6 py-8 text-[13.5px] text-ink-2 md:grid-cols-[1fr_auto]">
        <div>
          <div className="font-medium text-ink">StoryBox Lab</div>
          <p className="mt-1 max-w-[62ch]">
            Interactive companion to the lab course {COURSE.name}, {COURSE.university}. The official course page is on StudOn; this site goes alongside
            the notebooks. Your guesses and progress are stored in this browser only.
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 md:flex-col md:items-end" style={{ listStyle: "none", padding: 0 }}>
          <li>
            <a href={COURSE.studon} target="_blank" rel="noreferrer" className="sb-focus rounded hover:text-ink">
              Course on StudOn ↗
            </a>
          </li>
          <li>
            <Link href="/glossary/" className="sb-focus rounded hover:text-ink">
              Glossary
            </Link>
          </li>
          <li>
            <Link href="/instructors/" className="sb-focus rounded hover:text-ink">
              For instructors
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
