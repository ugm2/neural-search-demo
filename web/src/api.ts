import type {
  IndexResponse,
  Params,
  PipelineSpec,
  SearchResponse,
  SessionInfo,
} from "./types";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Each browser tab has its own pipelines and index on the server
const SESSION_KEY = "neural-search-session";

function sessionId(): string {
  let id = sessionStorage.getItem(SESSION_KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("X-Session-Id", sessionId());
  if (typeof init.body === "string") {
    headers.set("Content-Type", "application/json");
  }
  let response: Response;
  try {
    response = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError(0, "Couldn't reach the server");
  }
  if (!response.ok) {
    let message = response.statusText || `Error ${response.status}`;
    try {
      const body: unknown = await response.json();
      const detail = (body as { detail?: unknown }).detail;
      if (typeof detail === "string") {
        message = detail;
      } else if (Array.isArray(detail) && detail[0]?.msg) {
        message = String(detail[0].msg);
      }
    } catch {
      // Not JSON: keep the status text
    }
    throw new ApiError(response.status, message);
  }
  return (await response.json()) as T;
}

function post<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export interface AnswerHandlers {
  onStart: (info: { sources: number; model: string }) => void;
  onToken: (text: string) => void;
  onDone: (info: { answer: string; sources: number; took_ms: number }) => void;
  onError: (message: string) => void;
  onAudio: (url: string) => void;
}

// The answer streams as server-sent events; EventSource can't POST, so read the stream by hand
async function answer(
  query: string,
  handlers: AnswerHandlers,
  signal: AbortSignal,
): Promise<void> {
  const headers = new Headers({
    "X-Session-Id": sessionId(),
    "Content-Type": "application/json",
  });
  const response = await fetch("/api/answer", {
    method: "POST",
    headers,
    body: JSON.stringify({ query }),
    signal,
  });
  if (!response.ok || !response.body) {
    let message = `Error ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: unknown };
      if (typeof body.detail === "string") message = body.detail;
    } catch {
      // Keep the status
    }
    throw new ApiError(response.status, message);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let end: number;
    while ((end = buffer.indexOf("\n\n")) >= 0) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const event = /^event: (.*)$/m.exec(block)?.[1];
      const data = /^data: (.*)$/m.exec(block)?.[1];
      if (!event || data === undefined) continue;
      const payload: unknown = JSON.parse(data);
      if (event === "start")
        handlers.onStart(payload as { sources: number; model: string });
      if (event === "token") handlers.onToken(payload as string);
      if (event === "done")
        handlers.onDone(
          payload as { answer: string; sources: number; took_ms: number },
        );
      if (event === "error") handlers.onError(payload as string);
      if (event === "audio") handlers.onAudio(payload as string);
    }
  }
}

export const api = {
  answer,
  pipelines: () => request<PipelineSpec[]>("/api/pipelines"),
  createSession: (pipeline: string, params: Params) =>
    post<SessionInfo>("/api/session", { pipeline, params }),
  index: (documents: { text: string }[], clear: boolean) =>
    post<IndexResponse>("/api/index", {
      documents: documents.map(({ text }) => ({ text })),
      clear,
    }),
  search: (query: string) => post<SearchResponse>("/api/search", { query }),
  extractUrl: (url: string) =>
    post<{ text: string }>("/api/extract/url", { url }),
  extractFile: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ text: string }>("/api/extract/file", {
      method: "POST",
      body: form,
    });
  },
};
