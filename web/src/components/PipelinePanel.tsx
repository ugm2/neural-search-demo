import { AnimatePresence, motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import type { PipelineSpec, SessionInfo } from "../types";
import { PipelineGraph } from "./PipelineGraph";

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith("**"))
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

// The pipeline docstrings are a title, paragraphs and one bullet list
function Doc({ doc }: { doc: string }) {
  const lines = doc.split("\n").slice(1);
  const bullets = lines.filter((l) => l.trim().startsWith("- "));
  const text = lines.filter((l) => l.trim() && !l.trim().startsWith("- "));
  return (
    <div className="doc">
      {text.map((line, i) => (
        <p key={i}>{inline(line.trim())}</p>
      ))}
      {bullets.length > 0 && (
        <ul>
          {bullets.map((line, i) => (
            <li key={i}>{inline(line.trim().slice(2))}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface Props {
  spec: PipelineSpec | undefined;
  session: SessionInfo | null;
  kind: "search" | "index";
  active?: boolean;
}

export function PipelinePanel({ spec, session, kind, active }: Props) {
  const [open, setOpen] = useState(false);
  if (!spec || !session || session.pipeline !== spec.id) {
    return <div className="panel pipeline-panel skeleton" />;
  }
  return (
    <motion.div className="panel pipeline-panel" layout>
      <PipelineGraph
        key={`${spec.id}-${kind}`}
        graph={session.graphs[kind]}
        kind={kind}
        active={active}
      />
      <button
        className="panel-toggle"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <span>How {spec.name} works</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }}>
          <ChevronDown size={16} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: "hidden" }}
          >
            <Doc doc={spec.doc} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
