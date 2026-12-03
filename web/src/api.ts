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

export const api = {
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
