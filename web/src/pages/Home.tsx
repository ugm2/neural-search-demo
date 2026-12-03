import { motion } from "motion/react";
import {
  ArrowRight,
  AudioLines,
  Bot,
  FileUp,
  Layers,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { useState, type MouseEvent } from "react";
import { Logo } from "../components/Logo";
import { PIPELINE_INFO } from "../labels";
import type { Page, PipelineSpec } from "../types";

const FEATURES: [LucideIcon, string, string][] = [
  [
    FileUp,
    "Index anything",
    "Text, web pages, PDFs, CSVs, images through OCR and audio through Whisper.",
  ],
  [
    Sparkles,
    "Search by meaning",
    "Sentence embeddings find what you mean, even when the words differ.",
  ],
  [
    Layers,
    "Compare pipelines",
    "Switch between BM25, dense retrieval and a re-ranker and watch the results change.",
  ],
  [
    Bot,
    "Get an answer",
    "Turn on RAG and a small LLM, running right here on the CPU, answers from the top matches with citations.",
  ],
  [
    AudioLines,
    "Hear the answers",
    "Turn on read-aloud and every match comes with its own voice.",
  ],
];

const rise = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0 },
};

function spotlight(event: MouseEvent<HTMLElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty(
    "--x",
    `${event.clientX - rect.left}px`,
  );
  event.currentTarget.style.setProperty("--y", `${event.clientY - rect.top}px`);
}

interface Props {
  setPage: (page: Page) => void;
  pipelines: PipelineSpec[];
  pipelineId: string;
  setPipelineId: (id: string) => void;
}

export function Home({ setPage, pipelines, pipelineId, setPipelineId }: Props) {
  const [hover, setHover] = useState(false);
  return (
    <motion.div
      className="home"
      initial="hidden"
      animate="show"
      transition={{ staggerChildren: 0.08 }}
    >
      <section className="hero">
        <motion.div
          variants={rise}
          className="hero-logo"
          onHoverStart={() => setHover(true)}
          onHoverEnd={() => setHover(false)}
          whileHover={{ scale: 1.04, rotate: -2 }}
          transition={{ type: "spring", stiffness: 300, damping: 18 }}
        >
          <Logo size={152} mode={hover ? "active" : "idle"} />
        </motion.div>
        <motion.h1 variants={rise} className="hero-title">
          Neural <span className="gradient-text">Search</span>
        </motion.h1>
        <motion.p variants={rise} className="hero-sub">
          Index your text, web pages, documents, images and audio, then ask
          questions in plain language. Built on{" "}
          <a
            href="https://haystack.deepset.ai/"
            target="_blank"
            rel="noreferrer"
          >
            Haystack 3
          </a>
          .
        </motion.p>
        <motion.div variants={rise} className="hero-actions">
          <button
            className="button button-primary"
            onClick={() => setPage("index")}
          >
            Start indexing <ArrowRight size={18} />
          </button>
          <button
            className="button button-ghost"
            onClick={() => setPage("search")}
          >
            Go to search
          </button>
        </motion.div>
      </section>

      <motion.section className="features" variants={rise}>
        {FEATURES.map(([Icon, title, text], i) => (
          <motion.article
            key={title}
            className="feature spotlight"
            onMouseMove={spotlight}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 + i * 0.08, duration: 0.5 }}
            whileHover={{ y: -4 }}
          >
            <span className="feature-icon">
              <Icon size={20} />
            </span>
            <h3>{title}</h3>
            <p>{text}</p>
          </motion.article>
        ))}
      </motion.section>

      <motion.section className="home-pipelines" variants={rise}>
        <h2>Three ways to search</h2>
        <div className="home-pipeline-grid">
          {pipelines.map((pipeline, i) => {
            const info = PIPELINE_INFO[pipeline.id];
            const Icon = info?.icon ?? Sparkles;
            return (
              <motion.button
                key={pipeline.id}
                className={`home-pipeline spotlight ${pipeline.id === pipelineId ? "home-pipeline-on" : ""}`}
                onMouseMove={spotlight}
                onClick={() => {
                  setPipelineId(pipeline.id);
                  setPage("index");
                }}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.55 + i * 0.08 }}
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.98 }}
              >
                <span className="home-pipeline-step">0{i + 1}</span>
                <Icon size={22} className="home-pipeline-icon" />
                <strong>{pipeline.name}</strong>
                <span>{info?.tagline}</span>
              </motion.button>
            );
          })}
        </div>
      </motion.section>

      <footer className="footer">
        <a
          href="https://github.com/ugm2/neural-search-demo"
          target="_blank"
          rel="noreferrer"
        >
          Source on GitHub
        </a>
        <span>·</span>
        <span>
          Made by{" "}
          <a href="https://unaigaray.com" target="_blank" rel="noreferrer">
            Unai Garay
          </a>
        </span>
      </footer>
    </motion.div>
  );
}
