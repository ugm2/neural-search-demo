import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "./api";
import { Background } from "./components/Background";
import { Notices } from "./components/Notices";
import { Sidebar } from "./components/Sidebar";
import { Home } from "./pages/Home";
import { Index } from "./pages/Index";
import { Search } from "./pages/Search";
import { sampleDocuments } from "./samples";
import type {
  Answer,
  IndexResponse,
  Notice,
  Page,
  ParamValue,
  Params,
  PipelineSpec,
  QueueItem,
  SearchResponse,
  SessionInfo,
} from "./types";

const DEFAULT_PIPELINE = "keyword_search";

function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : "Something went wrong";
}

export function App() {
  const [page, setPage] = useState<Page>("home");
  const [pipelines, setPipelines] = useState<PipelineSpec[]>([]);
  const [pipelineId, setPipelineId] = useState(DEFAULT_PIPELINE);
  const [params, setParams] = useState<Record<string, Params>>({});
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [building, setBuilding] = useState(false);
  const [indexing, setIndexing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [results, setResults] = useState<{
    query: string;
    response: SearchResponse;
  } | null>(null);
  const [usingSamples, setUsingSamples] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const answerAbort = useRef<AbortController | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);

  // What's in the index and the last query, to redo both when the pipeline changes
  const indexed = useRef<QueueItem[]>([]);
  const lastQuery = useRef<string | null>(null);

  const notify = useCallback((kind: Notice["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setNotices((list) => [...list.slice(-2), { id, kind, text }]);
    setTimeout(
      () => setNotices((list) => list.filter((n) => n.id !== id)),
      kind === "error" ? 8000 : 5000,
    );
  }, []);

  // Streams the RAG answer for a query; a newer search cancels the one in progress
  const startAnswer = useCallback((query: string | null, withAudio = false) => {
    answerAbort.current?.abort();
    if (!query) {
      setAnswer(null);
      return;
    }
    const controller = new AbortController();
    answerAbort.current = controller;
    const update = (change: (a: Answer) => Answer) => {
      if (!controller.signal.aborted) setAnswer((a) => (a ? change(a) : a));
    };
    setAnswer({
      query,
      status: "reading",
      text: "",
      sources: 0,
      audio_pending: withAudio,
    });
    api
      .answer(
        query,
        {
          onStart: ({ sources, model }) =>
            update((a) => ({ ...a, sources, model })),
          onToken: (token) =>
            update((a) => ({ ...a, status: "writing", text: a.text + token })),
          onDone: ({ answer: text, sources, took_ms }) =>
            update((a) => ({
              ...a,
              status: "done",
              text: text || a.text,
              sources,
              took_ms,
            })),
          onError: (error) => update((a) => ({ ...a, status: "error", error })),
          onAudio: (audio_url) =>
            update((a) => ({ ...a, audio_url, audio_pending: false })),
        },
        controller.signal,
      )
      .then(() => update((a) => ({ ...a, audio_pending: false })))
      .catch((error) => {
        update((a) => ({ ...a, status: "error", error: errorText(error) }));
      });
  }, []);

  useEffect(() => {
    api
      .pipelines()
      .then((list) => {
        setPipelines(list);
        setParams(
          Object.fromEntries(
            list.map((p) => [
              p.id,
              Object.fromEntries(p.params.map((x) => [x.name, x.default])),
            ]),
          ),
        );
      })
      .catch((error) =>
        notify("error", `Couldn't load the pipelines: ${errorText(error)}`),
      );
  }, [notify]);

  const spec = pipelines.find((p) => p.id === pipelineId);
  const currentParams = params[pipelineId];
  const buildKey = currentParams
    ? JSON.stringify([pipelineId, currentParams])
    : null;

  // Build the pipeline whenever it or its parameters change; re-index and re-search with it
  useEffect(() => {
    if (!buildKey || !currentParams) return;
    let cancelled = false;
    setBuilding(true);
    startAnswer(null);
    const timer = setTimeout(async () => {
      try {
        let info = await api.createSession(pipelineId, currentParams);
        if (cancelled) return;
        setSession(info);
        const docs = indexed.current;
        if (docs.length) {
          setIndexing(true);
          const result = await api.index(docs, true);
          if (cancelled) return;
          info = { ...info, documents: result.documents };
          setSession(info);
          const query = lastQuery.current;
          if (query) {
            setSearching(true);
            const response = await api.search(query);
            if (cancelled) return;
            setResults({ query, response });
            startAnswer(
              info.answer_model ? query : null,
              Boolean(currentParams.audio_output),
            );
          }
          notify(
            "success",
            `Re-indexed ${docs.length} document${docs.length === 1 ? "" : "s"}${query ? " and searched again" : ""} with ${spec?.name ?? "the new pipeline"}`,
          );
        }
      } catch (error) {
        if (!cancelled) notify("error", errorText(error));
      } finally {
        if (!cancelled) {
          setBuilding(false);
          setIndexing(false);
          setSearching(false);
        }
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // Rebuild only when the pipeline or its parameters actually change
  }, [buildKey]);

  const setParam = (name: string, value: ParamValue) => {
    setParams((all) => {
      const next = { ...all[pipelineId], [name]: value };
      // Reading aloud takes a moment per result, so keep the list short
      if (name === "audio_output" && value && Number(next.top_k) > 3) {
        next.top_k = 3;
      }
      return { ...all, [pipelineId]: next };
    });
  };

  // The server forgets sessions after a restart or an hour idle: build it again
  const recover = async () => {
    if (!currentParams) return;
    const info = await api.createSession(pipelineId, currentParams);
    setSession(info);
    if (indexed.current.length) {
      const result = await api.index(indexed.current, true);
      setSession({ ...info, documents: result.documents });
    }
  };

  const onIndex = async (
    items: QueueItem[],
    clear: boolean,
  ): Promise<IndexResponse | null> => {
    setIndexing(true);
    try {
      let result: IndexResponse;
      try {
        result = await api.index(items, clear);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 409)) throw error;
        await recover();
        result = await api.index(items, false);
      }
      indexed.current = clear ? items : [...indexed.current, ...items];
      lastQuery.current = null;
      setResults(null);
      startAnswer(null);
      setUsingSamples(
        indexed.current.every((item) => item.source === "sample"),
      );
      setSession((s) => s && { ...s, documents: result.documents });
      return result;
    } catch (error) {
      notify("error", `Indexing failed: ${errorText(error)}`);
      return null;
    } finally {
      setIndexing(false);
    }
  };

  const onSearch = async (query: string) => {
    setSearching(true);
    try {
      let response: SearchResponse;
      try {
        response = await api.search(query);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 409)) throw error;
        await recover();
        response = await api.search(query);
      }
      lastQuery.current = query;
      setResults({ query, response });
      startAnswer(
        session?.answer_model ? query : null,
        Boolean(currentParams?.audio_output),
      );
    } catch (error) {
      notify("error", `Search failed: ${errorText(error)}`);
    } finally {
      setSearching(false);
    }
  };

  const onUseSamples = async () => {
    const result = await onIndex(sampleDocuments(), true);
    if (result) notify("success", `Indexed ${result.indexed} sample documents`);
  };

  return (
    <MotionConfig reducedMotion="user">
      <Background />
      <div className="shell">
        <Sidebar
          page={page}
          setPage={setPage}
          pipelines={pipelines}
          pipelineId={pipelineId}
          setPipelineId={setPipelineId}
          params={currentParams}
          setParam={setParam}
          session={session}
          building={building}
          busy={
            building ||
            indexing ||
            searching ||
            answer?.status === "reading" ||
            answer?.status === "writing"
          }
        />
        <main className="main">
          <AnimatePresence mode="wait">
            <motion.div
              key={page}
              initial={{ opacity: 0, y: 18, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -12, filter: "blur(6px)" }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              {page === "home" && (
                <Home
                  setPage={setPage}
                  pipelines={pipelines}
                  pipelineId={pipelineId}
                  setPipelineId={setPipelineId}
                />
              )}
              {page === "index" && (
                <Index
                  spec={spec}
                  session={session}
                  queue={queue}
                  setQueue={setQueue}
                  onIndex={onIndex}
                  indexing={indexing}
                  building={building}
                  goSearch={() => setPage("search")}
                />
              )}
              {page === "search" && (
                <Search
                  spec={spec}
                  session={session}
                  results={results}
                  onSearch={onSearch}
                  searching={searching}
                  answer={answer}
                  indexing={indexing}
                  usingSamples={usingSamples}
                  onUseSamples={onUseSamples}
                  goIndex={() => setPage("index")}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <Notices
        notices={notices}
        dismiss={(id) => setNotices((list) => list.filter((n) => n.id !== id))}
      />
    </MotionConfig>
  );
}
