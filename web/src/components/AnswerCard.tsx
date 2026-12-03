import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, LoaderCircle, Sparkles } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import type { Answer } from "../types";
import { AudioPlayer } from "./AudioPlayer";

interface Props {
  answer: Answer;
  onCite: (index: number | null) => void;
  onJump: (index: number) => void;
}

// "...hemocyanin [1]." -> text with a chip for [1] that points at the first match
function withCitations(
  text: string,
  sources: number,
  onCite: Props["onCite"],
  onJump: Props["onJump"],
): ReactNode[] {
  return text.split(/(\[\d+\])/g).map((part, i) => {
    const match = /^\[(\d+)\]$/.exec(part);
    const n = match ? Number(match[1]) : 0;
    if (!match || n < 1 || (sources && n > sources)) {
      return <Fragment key={i}>{part}</Fragment>;
    }
    return (
      <motion.button
        key={i}
        className="cite"
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 20 }}
        onMouseEnter={() => onCite(n - 1)}
        onMouseLeave={() => onCite(null)}
        onFocus={() => onCite(n - 1)}
        onBlur={() => onCite(null)}
        onClick={() => onJump(n - 1)}
        aria-label={`Match ${n}`}
      >
        {n}
      </motion.button>
    );
  });
}

export function AnswerCard({ answer, onCite, onJump }: Props) {
  const model = answer.model?.split("/").pop();
  const busy = answer.status === "reading" || answer.status === "writing";
  return (
    <motion.section
      className={`answer ${busy ? "answer-busy" : ""}`}
      layout
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
    >
      <header className="answer-head">
        <motion.span
          className="answer-icon"
          animate={busy ? { rotate: [0, 12, -8, 0] } : { rotate: 0 }}
          transition={{ repeat: busy ? Infinity : 0, duration: 1.6 }}
        >
          <Sparkles size={16} />
        </motion.span>
        <strong>Answer</strong>
        {model && <span className="chip">{model} · on CPU</span>}
        <span className="muted small answer-status">
          {answer.status === "reading" &&
            (answer.sources
              ? `Reading the top ${answer.sources} matches…`
              : "Starting…")}
          {answer.status === "writing" && "Writing…"}
          {answer.status === "done" &&
            answer.took_ms !== undefined &&
            `From the top ${answer.sources} matches · ${(answer.took_ms / 1000).toFixed(1)} s`}
        </span>
      </header>

      <AnimatePresence mode="wait" initial={false}>
        {answer.status === "reading" ? (
          <motion.div
            key="reading"
            className="answer-skeleton"
            exit={{ opacity: 0 }}
          >
            <span />
            <span />
            <span />
          </motion.div>
        ) : answer.status === "error" ? (
          <motion.p key="error" className="form-error">
            <CircleAlert size={14} /> {answer.error}
          </motion.p>
        ) : (
          <motion.p
            key="text"
            className="answer-text"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            {answer.text
              ? withCitations(answer.text, answer.sources, onCite, onJump)
              : "There are no matches to answer from."}
            {answer.status === "writing" && <span className="caret" />}
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {answer.status === "done" &&
          (answer.audio_url || answer.audio_pending) && (
            <motion.div
              className="answer-audio"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {answer.audio_url ? (
                <AudioPlayer src={answer.audio_url} autoPlay />
              ) : (
                <span className="muted small answer-audio-pending">
                  <LoaderCircle size={14} className="spin" /> Getting the answer
                  ready to read aloud…
                </span>
              )}
            </motion.div>
          )}
      </AnimatePresence>
    </motion.section>
  );
}
