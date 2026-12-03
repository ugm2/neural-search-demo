import { AnimatePresence, motion } from "motion/react";
import { Database, FilePlus, House, LoaderCircle, Search } from "lucide-react";
import { PIPELINE_INFO } from "../labels";
import type {
  Page,
  ParamValue,
  Params,
  PipelineSpec,
  SessionInfo,
} from "../types";
import { Logo } from "./Logo";
import { ParamControl } from "./ParamControl";

const NAV = [
  { id: "home", label: "Home", Icon: House },
  { id: "index", label: "Index", Icon: FilePlus },
  { id: "search", label: "Search", Icon: Search },
] as const;

interface Props {
  page: Page;
  setPage: (page: Page) => void;
  pipelines: PipelineSpec[];
  pipelineId: string;
  setPipelineId: (id: string) => void;
  params: Params | undefined;
  setParam: (name: string, value: ParamValue) => void;
  session: SessionInfo | null;
  building: boolean;
  busy: boolean;
}

export function Sidebar(props: Props) {
  const { page, setPage, pipelines, pipelineId, params, session } = props;
  const spec = pipelines.find((p) => p.id === pipelineId);

  return (
    <aside className="sidebar">
      <button className="brand" onClick={() => setPage("home")}>
        <Logo size={42} mode={props.busy ? "active" : "idle"} />
        <span>
          <span className="brand-name">Neural Search</span>
          <span className="brand-sub">Haystack 3 · v3</span>
        </span>
      </button>

      <nav className="nav">
        {NAV.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={`nav-item ${page === id ? "nav-item-on" : ""}`}
            onClick={() => setPage(id)}
          >
            {page === id && (
              <motion.span
                layoutId="nav-pill"
                className="nav-pill"
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
              />
            )}
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <section className="side-section">
        <h3 className="side-title">Pipeline</h3>
        <div className="pipeline-list">
          {pipelines.map((pipeline) => {
            const info = PIPELINE_INFO[pipeline.id];
            const Icon = info?.icon ?? Search;
            const on = pipeline.id === pipelineId;
            return (
              <button
                key={pipeline.id}
                className={`pipeline-card ${on ? "pipeline-card-on" : ""}`}
                onClick={() => props.setPipelineId(pipeline.id)}
              >
                {on && (
                  <motion.span
                    layoutId="pipeline-pill"
                    className="pipeline-pill"
                    transition={{ type: "spring", stiffness: 450, damping: 38 }}
                  />
                )}
                <span className="pipeline-icon">
                  <Icon size={17} />
                </span>
                <span className="pipeline-text">
                  <span className="pipeline-name">{pipeline.name}</span>
                  <span className="pipeline-tagline">{info?.tagline}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="side-section">
        <h3 className="side-title">Parameters</h3>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={pipelineId}
            className="param-list"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 12 }}
            transition={{ duration: 0.25 }}
          >
            {spec &&
              params &&
              spec.params.map((param) => (
                <ParamControl
                  key={param.name}
                  spec={param}
                  value={params[param.name]}
                  max={
                    param.name === "top_k" && params.audio_output
                      ? 5
                      : undefined
                  }
                  onChange={(value) => props.setParam(param.name, value)}
                />
              ))}
          </motion.div>
        </AnimatePresence>
      </section>

      <div className="index-status">
        {props.building ? (
          <>
            <LoaderCircle size={16} className="spin" />
            <span>Building pipeline…</span>
          </>
        ) : (
          <>
            <Database size={16} />
            <span>
              <motion.strong
                key={session?.documents ?? 0}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
              >
                {session?.documents ?? 0}
              </motion.strong>{" "}
              chunks indexed
            </span>
          </>
        )}
      </div>
    </aside>
  );
}
