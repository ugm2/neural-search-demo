import {
  ArrowDownToLine,
  AudioLines,
  Binary,
  Bot,
  ScrollText,
  Database,
  Eraser,
  ListOrdered,
  Scissors,
  Sparkles,
  TextSearch,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export const PARAM_LABELS: Record<string, { label: string; hint: string }> = {
  split_word_length: { label: "Chunk size", hint: "Words per indexed chunk" },
  top_k: { label: "Results", hint: "How many matches come back" },
  embedding_model: {
    label: "Embedding model",
    hint: "Turns text into vectors",
  },
  ranker_model: { label: "Ranker model", hint: "Re-scores the best matches" },
  audio_output: {
    label: "Read results aloud",
    hint: "Pocket TTS, in English or Spanish",
  },
  generate_answer: {
    label: "Answer with AI (RAG)",
    hint: "A small LLM writes an answer from the top matches",
  },
};

export const PIPELINE_INFO: Record<
  string,
  { tagline: string; icon: LucideIcon }
> = {
  keyword_search: {
    tagline: "BM25: the classic, matches the words you type",
    icon: TextSearch,
  },
  dense_retrieval: {
    tagline: "Embeddings: matches meaning, not just words",
    icon: Sparkles,
  },
  dense_retrieval_ranker: {
    tagline: "Embeddings, then a cross-encoder re-ranks them",
    icon: ListOrdered,
  },
};

// "sentence-transformers/multi-qa-MiniLM-L6-cos-v1" -> "MiniLM-L6"
export function modelLabel(model: string): string {
  return (model.split("/").pop() ?? model)
    .replace(/^multi-qa-/, "")
    .replace(/-cos-v\d+$/, "")
    .replace(/^ms-marco-/, "");
}

// "BM25Retriever" -> "BM25 Retriever"
export function componentLabel(name: string): string {
  return name
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/(\d)([A-Z])/g, "$1 $2");
}

export function componentIcon(type: string): LucideIcon {
  if (type.includes("Generator")) return Bot;
  if (type.includes("PromptBuilder")) return ScrollText;
  if (type.includes("Ranker")) return ListOrdered;
  if (type.includes("Embedder")) return Binary;
  if (type.includes("Retriever")) return Database;
  if (type.includes("Speech")) return AudioLines;
  if (type.includes("Cleaner")) return Eraser;
  if (type.includes("Splitter")) return Scissors;
  if (type.includes("Writer")) return ArrowDownToLine;
  return Workflow;
}
