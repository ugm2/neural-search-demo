import { motion } from "motion/react";
import {
  FileInput,
  ListChecks,
  MessageSquareText,
  Database,
} from "lucide-react";
import type { CSSProperties } from "react";
import { componentIcon, componentLabel } from "../labels";
import type { Graph } from "../types";

interface Props {
  graph: Graph;
  kind: "search" | "index";
  active?: boolean;
}

export function PipelineGraph({ graph, kind, active = false }: Props) {
  // Pipelines here are chains, so run order is enough to lay them out
  const steps = [
    kind === "search"
      ? { id: "Query", type: "input", Icon: MessageSquareText }
      : { id: "Documents", type: "input", Icon: FileInput },
    ...graph.nodes.map((node) => ({
      id: componentLabel(node.id),
      type: node.type,
      Icon: componentIcon(node.type),
    })),
    kind === "search"
      ? { id: "Results", type: "output", Icon: ListChecks }
      : { id: "Index", type: "output", Icon: Database },
  ];

  return (
    <div className={`graph ${active ? "graph-active" : ""}`}>
      {steps.map((step, i) => (
        <motion.div
          key={`${step.id}-${i}`}
          className="graph-step"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.06, duration: 0.35 }}
        >
          {i > 0 && (
            <div
              className="graph-link"
              style={{ "--i": i } as CSSProperties}
              aria-hidden="true"
            />
          )}
          <div
            className={`graph-node graph-node-${step.type === "input" || step.type === "output" ? step.type : "component"}`}
            style={{ "--i": i } as CSSProperties}
          >
            <span className="graph-icon">
              <step.Icon size={16} />
            </span>
            <span className="graph-text">
              <span className="graph-name">{step.id}</span>
              {step.type !== "input" && step.type !== "output" && (
                <span className="graph-type">{step.type}</span>
              )}
            </span>
          </div>
        </motion.div>
      ))}
    </div>
  );
}
