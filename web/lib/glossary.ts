/**
 * Every term a page uses, defined once, in plain words. Shown by <Term id="…"> as a popover.
 * `where` points to the place in the course where the term is introduced.
 */
export type Entry = { term: string; def: string; where?: string };

export const GLOSSARY: Record<string, Entry> = {
  token: {
    term: "token",
    def: "A piece of text the model reads as one unit: a word, part of a word, or a punctuation mark. A text is a sequence of tokens.",
    where: "Notebook 3 (BPE)",
  },
  position: {
    term: "position",
    def: "Where a token stands in the text: 0 for the first token, 1 for the second, and so on.",
  },
  attention: {
    term: "attention",
    def: "The step in which every token looks back at the earlier tokens and collects information from the ones that matter to it.",
    where: "Notebook 2, Section 3",
  },
  query: {
    term: "query (q)",
    def: "A vector each token computes, meaning “what am I looking for?”. It is compared with the keys of the other tokens.",
    where: "Notebook 2, Section 3.2",
  },
  key: {
    term: "key (k)",
    def: "A vector each token computes, meaning “this is what I offer”. Query compared with key gives a score.",
    where: "Notebook 2, Section 3.2",
  },
  value: {
    term: "value (v)",
    def: "A vector each token computes with the information it passes on to any token that attends to it.",
    where: "Notebook 2, Section 3.2",
  },
  score: {
    term: "attention score",
    def: "One number per query–key pair: their dot product q·k. High when the query “matches” the key.",
    where: "Notebook 2, Section 3.2",
  },
  weight: {
    term: "attention weight",
    def: "The share of attention a query gives to each key: the softmax of the scores. The weights of one query add up to 100%.",
    where: "Notebook 2, Section 3.2",
  },
  softmax: {
    term: "softmax",
    def: "Turns a list of numbers into percentages that add up to 100%. Larger numbers get larger shares.",
    where: "Notebook 1",
  },
  dot: {
    term: "dot product",
    def: "a·b = a₁b₁ + a₂b₂ + …  For two arrows: length × length × cos(angle between them). Large when they point the same way, 0 at a right angle, negative when they point apart.",
  },
  headvec: {
    term: "head vector",
    def: "The query or key of one attention head: a list of head_dim numbers (64 in StoryBox).",
    where: "Notebook 4, Section 1.4",
  },
  pair: {
    term: "pair",
    def: "RoPE groups the numbers of a head vector two by two. Each pair is a point in a plane, and RoPE turns it like a clock hand.",
    where: "Notebook 4, Section 1.2",
  },
  angle: {
    term: "angle (radians)",
    def: "How far something is turned. A full turn is 2π ≈ 6.28 radians; 1 radian ≈ 57°.",
  },
  speed: {
    term: "speed of a pair",
    def: "How far a pair turns per position. Pair 0 turns 1 radian per position; each further pair turns more slowly.",
    where: "Notebook 4, Section 1.2",
  },
  theta: {
    term: "θ (rope_theta)",
    def: "A setting of RoPE (10,000 in StoryBox) that decides how slowly the last pairs turn. Pair i turns θ^(−2i/d) radians per position.",
    where: "storybox/model.py, rope_cos_sin",
  },
  distance: {
    term: "distance",
    def: "How far apart two tokens stand: m − n, for a query at position m and a key at position n.",
  },
  absolute: {
    term: "absolute position",
    def: "The position counted from the start of the text, as opposed to the distance between two tokens.",
  },
  bag: {
    term: "bag of words",
    def: "A view of a text that knows which words occur, but not in which order.",
  },
  rotatehalf: {
    term: "rotate_half",
    def: "A helper in storybox/model.py: [x1, x2] → [−x2, x1] (x1, x2 = the two halves of the vector). It lets one line of code turn all pairs at once.",
    where: "storybox/model.py",
  },
  costable: {
    term: "cos / sin tables",
    def: "rope_cos_sin computes the cosine and sine of every angle, for every position, once. apply_rope only looks them up.",
    where: "storybox/model.py",
  },
  // --- sampling ------------------------------------------------------------------------------------------------------
  logits: {
    term: "logits",
    def: "The raw numbers the model outputs, one per token of the vocabulary. A softmax turns them into probabilities.",
    where: "Notebook 1, Section 6",
  },
  distribution: {
    term: "next-token distribution",
    def: "For the text so far, one probability for every token of the vocabulary (8,192 in StoryBox), adding up to 100%.",
    where: "Notebook 4, Section 3.1",
  },
  sampling: {
    term: "sampling",
    def: "Writing by drawing the next token at random, with the model’s probabilities, again and again.",
    where: "Notebook 4, Section 3.2",
  },
  temperature: {
    term: "temperature (τ)",
    def: "A dial on the distribution: below 1 the likely tokens get likelier, above 1 the bars flatten, 0 always takes the most likely token.",
    where: "Notebook 1 and Notebook 4, Section 3.2",
  },
  greedy: {
    term: "greedy decoding",
    def: "Always taking the most likely token (temperature 0). The same beginning then always gives the same story.",
  },
  entropy: {
    term: "entropy",
    def: "How spread out a distribution is, in bits. 0 bits: the model is certain. 5 bits: like choosing among 2⁵ = 32 equally likely tokens.",
  },
  topk: {
    term: "top-k",
    def: "Before drawing, keep only the k most likely tokens and throw the rest away.",
    where: "Notebook 4, Section 3.2",
  },
  topp: {
    term: "top-p (nucleus)",
    def: "Before drawing, keep the most likely tokens until together they reach probability p (e.g. 90%), and throw the rest away.",
    where: "storybox/generate.py, top_p_filter",
  },
  tail: {
    term: "tail",
    def: "All the unlikely tokens outside the top k. Each is improbable, but together they can carry a noticeable share of the probability.",
  },
  kvcache: {
    term: "KV cache",
    def: "Stores the keys and values of the tokens written so far, so that each new step only processes the new token instead of the whole text.",
    where: "storybox/model.py, KVCache",
  },
  // --- training runs ---------------------------------------------------------------------------------------------------
  bpb: {
    term: "bits per byte",
    def: "How many bits the model needs, on average, to encode one byte of new text. Lower means better predictions. It is comparable across tokenizers.",
    where: "Notebook 4, Section 2.1",
  },
  validation: {
    term: "validation set",
    def: "Stories the model never trains on. Measuring on them shows how well the model handles new text.",
  },
  trainloss: {
    term: "training loss",
    def: "The loss on the batches the model is training on, in nats per token. It is measured on the run’s own training data.",
  },
  run: {
    term: "training run",
    def: "One complete training of a model with fixed settings, from random weights to the end, here with python -m storybox.train.",
    where: "Notebook 4, Section 2.4",
  },
  seed: {
    term: "random seed",
    def: "The number that fixes all randomness of a run: the initial weights and the order of the training windows.",
  },
  lr: {
    term: "learning rate",
    def: "How big a step the optimiser takes on each update. Too small: slow learning. Too large: unstable.",
    where: "Notebook 1, Section 5.2",
  },
  warmup: {
    term: "warmup",
    def: "The learning rate starts near 0 and rises over the first steps, to protect the fragile beginning of training.",
    where: "storybox/train.py, lr_factor",
  },
  cosine: {
    term: "cosine decay",
    def: "After the warmup, the learning rate falls along a cosine curve to 10% of its peak by the end of the run.",
    where: "storybox/train.py, lr_factor",
  },
  clipping: {
    term: "gradient clipping",
    def: "If the gradient is longer than a limit (1.0 in StoryBox), it is shrunk to that length before the update. It stops single bad batches from throwing training off.",
    where: "Notebook 2, Section 4.2",
  },
  gradnorm: {
    term: "gradient norm",
    def: "The length of the gradient vector: how strongly one update wants to change the weights.",
  },
  microbatch: {
    term: "micro-batch / accumulation",
    def: "The 32,768 tokens of one update don’t fit into the GPU at once, so they are processed in smaller micro-batches whose gradients are added up.",
    where: "Notebook 4, Section 2.2",
  },
  fp16: {
    term: "fp16 / fp32",
    def: "Numbers with 16 or 32 bits. fp16 needs half the memory and is faster on GPUs, but less precise; autocast uses it where it is safe.",
    where: "Notebook 2, Section 5.1",
  },
  throughput: {
    term: "throughput",
    def: "How many tokens the training processes per second.",
  },
  duplicate: {
    term: "duplicate",
    def: "A document whose text is already in the corpus. An exact duplicate has the same canonical form; a near-duplicate differs a little (a sentence added, a name changed).",
    where: "Notebook 3, Section 6",
  },
  canonical: {
    term: "canonical form",
    def: "The text in lower case, with every character that is not a letter, digit or space replaced by a space, and single spaces. Two texts that differ only in case or punctuation have the same canonical form.",
    where: "Notebook 3, Section 6.1",
  },
  hash: {
    term: "hash",
    def: "A function that turns any text (or number) into a number that looks random, but is always the same for the same input. Two different inputs almost never get the same hash.",
    where: "Notebook 3, Section 6.1",
  },
  shingle: {
    term: "shingle",
    def: "Five consecutive words of the canonical text. A document is compared as the set of all its shingles.",
    where: "Notebook 3, Section 6",
  },
  jaccard: {
    term: "Jaccard similarity",
    def: "How much two sets overlap: the number of shingles both texts have, divided by the number of shingles that either text has. 1 for the same set, 0 for no overlap.",
    where: "Notebook 3, Section 6.3",
  },
  minhash: {
    term: "MinHash",
    def: "For one random hash function, the smallest hash over all shingles of a document. Two documents have the same minimum with probability equal to their Jaccard similarity.",
    where: "Notebook 3, Section 6.2",
  },
  signature: {
    term: "signature",
    def: "The MinHash values of a document for k = 128 different hash functions: 128 numbers that stand in for all its shingles.",
    where: "Notebook 3, Section 6.2",
  },
  lsh: {
    term: "LSH (bands and rows)",
    def: "Locality-sensitive hashing: cut each signature into b bands of r numbers. Two documents that agree on all numbers of at least one band become a candidate pair.",
    where: "Notebook 3, Section 6.4",
  },
  candidate: {
    term: "candidate pair",
    def: "Two documents that LSH puts into the same bucket in at least one band. Only candidate pairs are checked further; all other pairs are never compared.",
    where: "Notebook 3, Section 6.4",
  },
  extraction: {
    term: "extraction",
    def: "The first cleaning step: HTML turned into text, broken characters repaired, and boilerplate lines (menus, footers) removed.",
    where: "Notebook 3, Section 2",
  },
  mask: {
    term: "causal mask",
    def: "Hides the later words: their scores are set to −∞ before the softmax, so their weights are exactly 0. A word can only look at itself and the words before it.",
    where: "Notebook 2, Section 3.1",
  },
  head: {
    term: "attention head",
    def: "One complete attention computation with its own query, key and value matrices: one way of deciding where to look. A layer runs several heads side by side.",
    where: "Notebook 2, Section 3.2",
  },
  headsize: {
    term: "head size (d_h)",
    def: "The length of one head’s query, key and value vectors. With H heads and C channels, d_h = C / H (32 in the character GPT: 256 / 8).",
    where: "Notebook 2, Section 3.3",
  },
  bpc: {
    term: "bits per character",
    def: "How many bits the model needs for a character: −log₂ of the probability it gave to the character that came. 0 means certain, about 6.4 means a blind guess among the 83 characters.",
    where: "Notebook 2, Section 2",
  },
  induction: {
    term: "induction head",
    def: "A head that finds an earlier occurrence of the current text and looks at what came after it, so the model can copy: “Zo” was followed by “r” before, so “r” again.",
    where: "Notebook 2, Section 5.3",
  },
  ablation: {
    term: "ablation",
    def: "An experiment that removes or changes one part of a model and trains again with the same budget, to see how much that part matters.",
    where: "Notebook 2, Section 5.3",
  },
  channels: {
    term: "channels (C)",
    def: "The length of the vector that represents one position inside the model: x has shape (B, T, C). 256 in the character GPT.",
    where: "Notebook 2, Section 3",
  },
  residual: {
    term: "next layer",
    def: "A transformer stacks layers: the output of one attention layer is the input of the next. What attention passes on is what the rest of the model sees.",
    where: "Notebook 2, Section 3.5",
  },
  bigram: {
    term: "bigram model",
    def: "A language model that predicts the next character from the previous character only: p(next | current), one row of probabilities per character.",
    where: "Notebook 1, Section 3",
  },
  unigram: {
    term: "unigram model",
    def: "Predicts every character from its overall frequency, without looking at any context.",
    where: "Notebook 1, Section 3.3",
  },
  surprise: {
    term: "surprise",
    def: "−log₂ p of the character that actually came: 0 bits if the model was certain, 1 bit for p = 1/2, more for less expected characters. Its average is the bits per character.",
    where: "Notebook 1, Section 3.3",
  },
  smoothing: {
    term: "add-α smoothing",
    def: "Pretend every pair occurred α extra times, so that no pair gets probability 0: p(b | a) = (count(a→b) + α) / (count(a) + αV).",
    where: "Notebook 1, Section 3.3",
  },
  zipf: {
    term: "Zipf's law",
    def: "In natural language the word of rank r occurs about 1/r as often as the most frequent word: a few words are everywhere, most are rare (the long tail).",
    where: "Notebook 1, Section 1.5",
  },
  vocab: {
    term: "vocabulary",
    def: "The set of symbols a model can read and write. For the character models: the 82 distinct characters of the stories, each with an integer id.",
    where: "Notebook 1, Section 2",
  },
  gradient: {
    term: "gradient",
    def: "The slope of the loss with respect to each parameter: which direction, and how steeply, the loss goes up. Autograd computes it with backward().",
    where: "Notebook 1, Section 5",
  },
  gd: {
    term: "gradient descent",
    def: "Repeatedly move every parameter a small step against its gradient: w ← w − η · gradient. η is the learning rate.",
    where: "Notebook 1, Section 5.2",
  },
  crossentropy: {
    term: "cross-entropy",
    def: "The average surprise of the model at the characters that actually came, −ln p in nats (divide by ln 2 for bits). The loss every model of the course minimises.",
    where: "Notebook 1, Section 6.1",
  },
  minibatch: {
    term: "mini-batch",
    def: "A random handful of training examples used for one step. Its gradient is a noisy but unbiased estimate of the gradient over all the data, at a fraction of the cost.",
    where: "Notebook 1, Section 6.2",
  },
  adam: {
    term: "Adam",
    def: "The optimiser used throughout the course: gradient descent that keeps a running average of each parameter's gradients and scales every step by their typical size.",
    where: "Notebook 1, Section 6.2",
  },
};
