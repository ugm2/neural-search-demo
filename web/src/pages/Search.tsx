import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  FilePlus,
  Hash,
  Inbox,
  LoaderCircle,
  Search as SearchIcon,
  Sparkle,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { AnswerCard } from "../components/AnswerCard";
import { AudioPlayer } from "../components/AudioPlayer";
import { PipelinePanel } from "../components/PipelinePanel";
import { SAMPLE_QUERIES } from "../samples";
import type {
  Answer,
  PipelineSpec,
  SearchResponse,
  SearchResult,
  SessionInfo,
} from "../types";

const STOP_WORDS = new Set(
  "the and for are was were who what when where which why how does did each other with from that this have has into about".split(
    " ",
  ),
);

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Marks the query's words in the text, matching word starts so "bee" also marks "bees"
function highlight(text: string, query: string): ReactNode {
  const terms = [
    ...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []),
  ].filter((term) => !STOP_WORDS.has(term));
  if (!terms.length) return text;
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(${terms.map(escape).join("|")})`,
    "giu",
  );
  return text
    .split(pattern)
    .map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : part));
}

function ResultCard({
  result,
  rank,
  query,
  best,
  cited,
}: {
  result: SearchResult;
  rank: number;
  query: string;
  best: number;
  cited: boolean;
}) {
  const score = result.score ?? 0;
  // BM25 scores aren't between 0 and 1, so the bar is relative to the best match
  const relative = best > 0 ? score / best : 0;
  const chunk = result.meta.split_id;
  return (
    <motion.li
      id={`result-${rank}`}
      className={`result ${cited ? "result-cited" : ""}`}
      layout
      initial={{ opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{
        delay: rank * 0.06,
        type: "spring",
        stiffness: 260,
        damping: 26,
      }}
    >
      <div className="result-rank">{rank + 1}</div>
      <div className="result-body">
        <p className="result-text">{highlight(result.text, query)}</p>
        <div className="result-meta">
          {result.score !== undefined && (
            <span className="score" title={`Score ${score.toFixed(4)}`}>
              <span className="score-bar">
                <motion.span
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(relative, 0.02) * 100}%` }}
                  transition={{ delay: 0.2 + rank * 0.06, duration: 0.7 }}
                />
              </span>
              {score.toFixed(2)}
            </span>
          )}
          <span className="chip" title={result.id}>
            <Hash size={12} /> Doc {result.id.slice(0, 8)}
          </span>
          {typeof chunk === "number" && (
            <span className="chip">Chunk {chunk + 1}</span>
          )}
          {result.audio_url && <AudioPlayer src={result.audio_url} />}
        </div>
      </div>
    </motion.li>
  );
}

interface Props {
  spec: PipelineSpec | undefined;
  session: SessionInfo | null;
  results: { query: string; response: SearchResponse } | null;
  onSearch: (query: string) => Promise<void>;
  searching: boolean;
  answer: Answer | null;
  indexing: boolean;
  usingSamples: boolean;
  onUseSamples: () => Promise<void>;
  goIndex: () => void;
}

export function Search(props: Props) {
  const { results, session } = props;
  const [query, setQuery] = useState(results?.query ?? "");
  const [cited, setCited] = useState<number | null>(null);
  const answer =
    props.answer && props.answer.query === results?.query ? props.answer : null;
  const generating =
    answer?.status === "reading" || answer?.status === "writing";
  const empty = !session?.documents;

  const submit = (event?: FormEvent, value = query) => {
    event?.preventDefault();
    if (value.trim() && !props.searching) void props.onSearch(value.trim());
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>Search</h1>
        <p>Ask a question or type keywords.</p>
      </header>

      <form
        className={`searchbar ${props.searching ? "searchbar-busy" : ""}`}
        onSubmit={submit}
      >
        <SearchIcon size={22} className="searchbar-icon" />
        <input
          className="searchbar-input"
          placeholder={
            empty ? "Index some documents first…" : "What are you looking for?"
          }
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoFocus
        />
        <button
          className="button button-primary"
          disabled={!query.trim() || props.searching || empty}
        >
          {props.searching ? (
            <LoaderCircle size={18} className="spin" />
          ) : (
            <ArrowRight size={18} />
          )}
          <span className="hide-small">Search</span>
        </button>
      </form>

      <AnimatePresence>
        {props.usingSamples && !empty && (
          <motion.div
            className="suggestions"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
          >
            <span className="suggestions-hint">
              Try these with each pipeline: they don't all find the same thing
            </span>
            {SAMPLE_QUERIES.map((suggestion, i) => (
              <motion.button
                key={suggestion}
                className="suggestion"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 * i }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  setQuery(suggestion);
                  submit(undefined, suggestion);
                }}
              >
                {suggestion}
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <PipelinePanel
        spec={props.spec}
        session={session}
        kind="search"
        active={props.searching || generating}
      />

      <AnimatePresence mode="wait">
        {empty && !props.indexing ? (
          <motion.div
            key="empty"
            className="panel empty"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <motion.span
              className="empty-icon"
              animate={{ y: [0, -6, 0] }}
              transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
            >
              <Inbox size={30} />
            </motion.span>
            <h2>Nothing indexed yet</h2>
            <p className="muted">
              Index your own documents, or try it right away with a few samples.
            </p>
            <div className="empty-actions">
              <button
                className="button button-primary"
                onClick={() => void props.onUseSamples()}
              >
                <Sparkle size={16} /> Use sample documents
              </button>
              <button className="button button-ghost" onClick={props.goIndex}>
                <FilePlus size={16} /> Index my own
              </button>
            </div>
          </motion.div>
        ) : empty && props.indexing ? (
          <motion.div
            key="indexing"
            className="panel empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <LoaderCircle size={28} className="spin" />
            <p className="muted">Indexing the sample documents…</p>
          </motion.div>
        ) : results ? (
          <motion.section
            key={`results-${results.query}-${results.response.took_ms}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <AnimatePresence>
              {answer && (
                <AnswerCard
                  answer={answer}
                  onCite={setCited}
                  onJump={(i) =>
                    document
                      .getElementById(`result-${i}`)
                      ?.scrollIntoView({ behavior: "smooth", block: "center" })
                  }
                />
              )}
            </AnimatePresence>
            <div className="results-head">
              <h2>
                {results.response.results.length} match
                {results.response.results.length === 1 ? "" : "es"}
              </h2>
              <span className="muted small">
                for “{results.query}” · {results.response.took_ms} ms
              </span>
            </div>
            {results.response.results.length === 0 ? (
              <p className="panel muted no-results">
                No matches. Try other words, or a dense retrieval pipeline.
              </p>
            ) : (
              <ul className="results">
                {results.response.results.map((result, i) => (
                  <ResultCard
                    key={result.fragment_id}
                    result={result}
                    rank={i}
                    query={results.query}
                    cited={cited === i}
                    best={Math.max(
                      ...results.response.results.map((r) => r.score ?? 0),
                    )}
                  />
                ))}
              </ul>
            )}
          </motion.section>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
