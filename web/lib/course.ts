/**
 * The course in one place. Everything that changes from semester to semester lives here: the landing page, the
 * notebook menu, the breadcrumbs and the progress indicators are all generated from this file.
 *
 * New semester: update the semester, the notebook titles and `released`. A notebook appears on the site as soon as
 * it is marked `released`.
 * New exploration: add its page under app/nbX/<slug>/ and an entry to PAGES.
 */

export const COURSE = {
  name: "Machine Learning and Systems",
  university: "FAU Erlangen-Nürnberg",
  semester: "Winter semester 2026/27",
  studon: "https://www.studon.fau.de/studon/ilias.php?baseClass=ilrepositorygui&ref_id=7114794",
};

export type Notebook = {
  n: number;
  title: string;
  /** a 1–3 word label for the course timeline */
  short: string;
  summary: string;
  released: boolean;
};

export const NOTEBOOKS: Notebook[] = [
  {
    n: 1,
    title: "Python, PyTorch and a bigram model",
    short: "Python & bigrams",
    summary: "Python for data, tensors and autograd, and a first language model that counts pairs of characters.",
    released: true,
  },
  {
    n: 2,
    title: "From an MLP to a character GPT",
    short: "Character GPT",
    summary: "Datasets and training loops, an MLP language model, attention, and a GPT that writes character by character.",
    released: true,
  },
  {
    n: 3,
    title: "Cleaning a web crawl",
    short: "Web data",
    summary: "Extraction, quality filters, deduplication and decontamination, and a BPE tokenizer for the clean corpus.",
    released: true,
  },
  {
    n: 4,
    title: "A Llama-style model and pretraining",
    short: "Pretraining",
    summary: "RMSNorm, RoPE and SwiGLU, training on tokens, sampling, and an experiment on what clean data buys.",
    released: true,
  },
  { n: 5, title: "To be confirmed", short: "TBC", summary: "", released: false },
  { n: 6, title: "To be confirmed", short: "TBC", summary: "", released: false },
  { n: 7, title: "To be confirmed", short: "TBC", summary: "", released: false },
];

export type LabPage = {
  notebook: number;
  /** the route, e.g. /nb4/rope/ (or a full URL for an external page) */
  href: string;
  /** the question the page answers: its title */
  title: string;
  /** a short name, for breadcrumbs */
  short: string;
  /** the topic in a few words, under the title */
  topic: string;
  /** the notebook sections it accompanies */
  sections: string;
  minutes: number;
  status: "available" | "planned" | "external";
  /** the ids of the guided steps of its scenes (for the progress on the landing page) */
  guides?: string[];
};

export const PAGES: LabPage[] = [
  {
    notebook: 1,
    href: "/nb1/bigram/",
    title: "What can a model with one character of memory do?",
    short: "The bigram model",
    topic: "The long tail of words, the count table, sampling, bits per character and smoothing, on the real stories",
    sections: "Sections 1.5, 3 and 4.4",
    minutes: 20,
    status: "available",
    guides: ["bg-tail", "bg-counts", "bg-sample", "bg-bits", "bg-alpha"],
  },
  {
    notebook: 1,
    href: "/nb1/descent/",
    title: "How does gradient descent find the counted answer?",
    short: "Gradient descent",
    topic: "The learning rate, softmax and cross-entropy, and the neural bigram trained live in the browser",
    sections: "Sections 5 and 6",
    minutes: 15,
    status: "available",
    guides: ["gd-lr", "gd-softmax", "gd-train"],
  },
  {
    notebook: 2,
    href: "/nb2/attention/",
    title: "How does an attention head decide where to look?",
    short: "One attention head",
    topic: "Causal averaging, scores and weights, the √d_h scaling, the values and multi-head attention",
    sections: "Sections 3.1–3.4",
    minutes: 20,
    status: "available",
    guides: ["att-average", "att-scores", "att-scale", "att-values", "att-heads"],
  },
  {
    notebook: 2,
    href: "/nb2/heads/",
    title: "What do the heads of the trained model look at?",
    short: "The trained model's heads",
    topic: "All 48 attention maps of the trained character GPT, live in the browser; an induction head; the ablations",
    sections: "Section 5.3",
    minutes: 20,
    status: "available",
    guides: ["heads-explore", "heads-copy", "heads-ablate"],
  },
  {
    notebook: 2,
    href: "https://poloclub.github.io/transformer-explainer/",
    title: "Attention, step by step",
    short: "Transformer Explainer",
    topic: "Transformer Explainer (Georgia Tech): GPT-2 running in the browser, every step of attention shown",
    sections: "Section 3",
    minutes: 15,
    status: "external",
  },
  {
    notebook: 3,
    href: "/nb3/minhash/",
    title: "Which documents does MinHash flag as near-duplicates?",
    short: "MinHash and LSH",
    topic: "Exact hashes, shingles, MinHash and LSH bands, tried on real near duplicates of the crawl",
    sections: "Section 6",
    minutes: 20,
    status: "available",
    guides: ["dedup-exact", "dedup-shingles", "dedup-minhash", "dedup-lsh", "dedup-real"],
  },
  {
    notebook: 4,
    href: "/nb4/rope/",
    title: "How does a transformer know where a word stands?",
    short: "Rotary position embeddings",
    topic: "Rotary position embeddings (RoPE): turn queries and keys yourself",
    sections: "Sections 1.2–1.3",
    minutes: 20,
    status: "available",
    guides: ["rope-order", "rope-clock", "rope-speeds", "rope-values", "rope-code"],
  },
  {
    notebook: 4,
    href: "/nb4/sampling/",
    title: "How does a model turn probabilities into a story?",
    short: "Sampling",
    topic: "Temperature, top-k, top-p, and the trained model running in your browser",
    sections: "Section 3",
    minutes: 20,
    status: "available",
    guides: ["samp-temp", "samp-topk", "samp-compound", "samp-live"],
  },
  {
    notebook: 4,
    href: "/nb4/runs/",
    title: "What changes if we change one setting?",
    short: "Training runs compared",
    topic: "Real training runs: data, learning rate, warmup, clipping, precision, micro-batches",
    sections: "Sections 2.4, 4 and 5",
    minutes: 25,
    status: "available",
    guides: ["runs-read", "runs-v1", "runs-v2", "runs-v3", "runs-v4"],
  },
];

/** The notebooks shown on the site: only released ones. */
export const RELEASED = NOTEBOOKS.filter((n) => n.released);

/** The explorations of a notebook, in order. */
export function notebookPages(n: number): LabPage[] {
  return PAGES.filter((p) => p.notebook === n);
}

/** "4.2": the number of an exploration within its notebook. */
export function pageNumber(p: LabPage): string {
  return `${p.notebook}.${notebookPages(p.notebook).indexOf(p) + 1}`;
}

/** The previous and next explorations (available ones) of the same notebook. */
export function neighbours(p: LabPage): { prev?: LabPage; next?: LabPage } {
  const list = notebookPages(p.notebook).filter((x) => x.status === "available");
  const i = list.indexOf(p);
  return { prev: i > 0 ? list[i - 1] : undefined, next: i >= 0 && i < list.length - 1 ? list[i + 1] : undefined };
}

export function pageFor(pathname: string | null): LabPage | undefined {
  if (!pathname) return undefined;
  const p = pathname.endsWith("/") ? pathname : `${pathname}/`;
  return PAGES.find((x) => x.href === p);
}

export function notebook(n: number): Notebook | undefined {
  return NOTEBOOKS.find((x) => x.n === n);
}
