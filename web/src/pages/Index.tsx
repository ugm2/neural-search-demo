import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  FileText,
  FileUp,
  Globe,
  Keyboard,
  LoaderCircle,
  Plus,
  Sparkle,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { ApiError, api } from "../api";
import { PipelinePanel } from "../components/PipelinePanel";
import { sampleDocuments } from "../samples";
import type {
  IndexResponse,
  PipelineSpec,
  QueueItem,
  QueueSource,
  SessionInfo,
} from "../types";

type Tab = "text" | "url" | "file";

const TABS: { id: Tab; label: string; Icon: LucideIcon }[] = [
  { id: "text", label: "Text", Icon: Keyboard },
  { id: "url", label: "Web page", Icon: Globe },
  { id: "file", label: "Files", Icon: FileUp },
];

const SOURCE_ICONS: Record<QueueSource, LucideIcon> = {
  text: Keyboard,
  url: Globe,
  file: FileText,
  sample: Sparkle,
};

const ACCEPT =
  ".txt,.md,.pdf,.csv,.jpg,.jpeg,.png,.webp,.mp3,.wav,.aac,.m4a,.ogg,.flac,.webm";

interface Upload {
  key: string;
  name: string;
  status: "reading" | "done" | "error";
  error?: string;
}

interface Props {
  spec: PipelineSpec | undefined;
  session: SessionInfo | null;
  queue: QueueItem[];
  setQueue: (update: (queue: QueueItem[]) => QueueItem[]) => void;
  onIndex: (
    items: QueueItem[],
    clear: boolean,
  ) => Promise<IndexResponse | null>;
  indexing: boolean;
  building: boolean;
  goSearch: () => void;
}

function words(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function newKey() {
  return crypto.randomUUID();
}

function message(error: unknown) {
  return error instanceof ApiError ? error.message : "Something went wrong";
}

export function Index(props: Props) {
  const { queue, setQueue, session } = props;
  const [tab, setTab] = useState<Tab>("text");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [fetching, setFetching] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [dragging, setDragging] = useState(false);
  const [clear, setClear] = useState(true);
  const [done, setDone] = useState<IndexResponse | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const add = (item: Omit<QueueItem, "key">) => {
    setDone(null);
    setQueue((q) => [...q, { ...item, key: newKey() }]);
  };

  const addText = (event?: FormEvent) => {
    event?.preventDefault();
    const value = text.trim();
    if (!value) return;
    const label = value.split(/\s+/).slice(0, 7).join(" ");
    add({
      source: "text",
      label: words(value) > 7 ? `${label}…` : label,
      text: value,
    });
    setText("");
  };

  const fetchUrl = async (event: FormEvent) => {
    event.preventDefault();
    let address = url.trim();
    if (!address) return;
    if (!/^https?:\/\//i.test(address)) address = `https://${address}`;
    setFetching(true);
    setUrlError(null);
    try {
      const { text: pageText } = await api.extractUrl(address);
      const { hostname, pathname } = new URL(address);
      add({
        source: "url",
        label: `${hostname}${pathname === "/" ? "" : pathname}`,
        text: pageText,
      });
      setUrl("");
    } catch (error) {
      setUrlError(message(error));
    } finally {
      setFetching(false);
    }
  };

  const readFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    const entries = list.map((file) => ({
      key: newKey(),
      name: file.name,
      status: "reading" as const,
    }));
    setUploads((u) => [...entries, ...u]);
    // One at a time: audio and OCR are heavy on a small CPU
    for (const [i, file] of list.entries()) {
      const key = entries[i].key;
      try {
        const { text: fileText } = await api.extractFile(file);
        add({ source: "file", label: file.name, text: fileText });
        setUploads((u) =>
          u.map((x) => (x.key === key ? { ...x, status: "done" } : x)),
        );
      } catch (error) {
        setUploads((u) =>
          u.map((x) =>
            x.key === key
              ? { ...x, status: "error", error: message(error) }
              : x,
          ),
        );
      }
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length)
      void readFiles(event.dataTransfer.files);
  };

  const runIndex = async () => {
    const result = await props.onIndex(queue, clear || !session?.documents);
    if (result) {
      setDone(result);
      setQueue(() => []);
    }
  };

  const totalWords = queue.reduce((sum, item) => sum + words(item.text), 0);

  return (
    <div className="page">
      <header className="page-head">
        <h1>Index</h1>
        <p>Add documents, then index them with the selected pipeline.</p>
      </header>

      <PipelinePanel
        spec={props.spec}
        session={session}
        kind="index"
        active={props.indexing}
      />

      <div className="panel sources">
        <div className="tabs" role="tablist">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={`tab ${tab === id ? "tab-on" : ""}`}
              onClick={() => setTab(id)}
            >
              <Icon size={16} />
              {label}
              {tab === id && (
                <motion.span
                  layoutId="tab-underline"
                  className="tab-underline"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
            </button>
          ))}
          <button
            className="tab tab-sample"
            onClick={() => {
              setDone(null);
              setQueue((q) => [...q, ...sampleDocuments()]);
            }}
          >
            <Sparkle size={16} /> Add sample documents
          </button>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            className="tab-body"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            {tab === "text" && (
              <form onSubmit={addText} className="text-form">
                <textarea
                  className="input textarea"
                  placeholder="Paste or write a document…"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      (event.metaKey || event.ctrlKey)
                    )
                      addText();
                  }}
                  rows={5}
                />
                <div className="form-row">
                  <span className="muted small">
                    {text.trim() ? `${words(text)} words · ` : ""}⌘/Ctrl + Enter
                    to add
                  </span>
                  <button
                    className="button button-soft"
                    disabled={!text.trim()}
                  >
                    <Plus size={16} /> Add document
                  </button>
                </div>
              </form>
            )}

            {tab === "url" && (
              <form onSubmit={fetchUrl} className="url-form">
                <div className="input-icon">
                  <Globe size={18} />
                  <input
                    className="input"
                    placeholder="https://en.wikipedia.org/wiki/Honey_bee"
                    value={url}
                    onChange={(event) => setUrl(event.target.value)}
                    inputMode="url"
                  />
                </div>
                <button
                  className="button button-soft"
                  disabled={!url.trim() || fetching}
                >
                  {fetching ? (
                    <LoaderCircle size={16} className="spin" />
                  ) : (
                    <Plus size={16} />
                  )}
                  {fetching ? "Reading…" : "Add page"}
                </button>
                <AnimatePresence>
                  {urlError && (
                    <motion.p
                      className="form-error"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                    >
                      <CircleAlert size={14} /> {urlError}
                    </motion.p>
                  )}
                </AnimatePresence>
              </form>
            )}

            {tab === "file" && (
              <div>
                <motion.div
                  className={`dropzone ${dragging ? "dropzone-on" : ""}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  onClick={() => fileInput.current?.click()}
                  animate={{ scale: dragging ? 1.015 : 1 }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ")
                      fileInput.current?.click();
                  }}
                >
                  <motion.span
                    className="dropzone-icon"
                    animate={{ y: dragging ? -6 : 0 }}
                  >
                    <FileUp size={28} />
                  </motion.span>
                  <strong>Drop files here or click to choose</strong>
                  <span className="muted small">
                    Text, PDF, CSV, images (OCR) and audio (Whisper) · up to 25
                    MB
                  </span>
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    accept={ACCEPT}
                    hidden
                    onChange={(event) => {
                      if (event.target.files)
                        void readFiles(event.target.files);
                      event.target.value = "";
                    }}
                  />
                </motion.div>
                <AnimatePresence initial={false}>
                  {uploads.map((upload) => (
                    <motion.div
                      key={upload.key}
                      className={`upload upload-${upload.status}`}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                    >
                      {upload.status === "reading" && (
                        <LoaderCircle size={15} className="spin" />
                      )}
                      {upload.status === "done" && <CircleCheck size={15} />}
                      {upload.status === "error" && <CircleAlert size={15} />}
                      <span className="upload-name">{upload.name}</span>
                      <span className="muted small">
                        {upload.status === "reading"
                          ? "Reading…"
                          : upload.status === "done"
                            ? "Added"
                            : upload.error}
                      </span>
                      {upload.status !== "reading" && (
                        <button
                          className="icon-button"
                          aria-label="Hide"
                          onClick={() =>
                            setUploads((u) =>
                              u.filter((x) => x.key !== upload.key),
                            )
                          }
                        >
                          <X size={14} />
                        </button>
                      )}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {done && queue.length === 0 && (
          <motion.div
            className="panel success"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 300, damping: 24 }}
          >
            <motion.span
              className="success-icon"
              initial={{ scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{
                delay: 0.1,
                type: "spring",
                stiffness: 400,
                damping: 14,
              }}
            >
              <CircleCheck size={26} />
            </motion.span>
            <div>
              <strong>
                {done.indexed} document{done.indexed === 1 ? "" : "s"} indexed
              </strong>
              <span className="muted">
                {done.documents} chunks in the index ·{" "}
                {(done.took_ms / 1000).toFixed(1)} s
              </span>
            </div>
            <button className="button button-primary" onClick={props.goSearch}>
              Search them <ArrowRight size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {queue.length > 0 && (
          <motion.section
            className="queue"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
          >
            <div className="queue-head">
              <h2>
                Ready to index <span className="count">{queue.length}</span>
              </h2>
              <button
                className="button button-text"
                onClick={() => setQueue(() => [])}
              >
                <Trash2 size={15} /> Remove all
              </button>
            </div>
            <motion.ul className="queue-list" layout>
              <AnimatePresence initial={false}>
                {queue.map((item, i) => {
                  const Icon = SOURCE_ICONS[item.source];
                  return (
                    <motion.li
                      key={item.key}
                      layout
                      className="queue-item"
                      initial={{ opacity: 0, x: -16 }}
                      animate={{
                        opacity: 1,
                        x: 0,
                        transition: { delay: Math.min(i, 8) * 0.03 },
                      }}
                      exit={{
                        opacity: 0,
                        x: 16,
                        transition: { duration: 0.15 },
                      }}
                    >
                      <span className={`queue-icon queue-icon-${item.source}`}>
                        <Icon size={15} />
                      </span>
                      <div className="queue-text">
                        <strong>{item.label}</strong>
                        <span>{item.text.slice(0, 180)}</span>
                      </div>
                      <span className="muted small nowrap">
                        {words(item.text)} words
                      </span>
                      <button
                        className="icon-button"
                        aria-label="Remove"
                        onClick={() =>
                          setQueue((q) => q.filter((x) => x.key !== item.key))
                        }
                      >
                        <X size={15} />
                      </button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </motion.ul>

            <div className="index-bar">
              {!!session?.documents && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={clear}
                    onChange={(event) => setClear(event.target.checked)}
                  />
                  <span>Replace the current index</span>
                </label>
              )}
              <span className="muted small">
                {totalWords.toLocaleString()} words
              </span>
              <button
                className={`button button-primary button-big ${props.indexing ? "button-busy" : ""}`}
                onClick={runIndex}
                disabled={props.indexing || props.building}
              >
                {props.indexing ? (
                  <>
                    <LoaderCircle size={18} className="spin" /> Indexing…
                  </>
                ) : (
                  <>
                    Index {queue.length} document{queue.length === 1 ? "" : "s"}
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
