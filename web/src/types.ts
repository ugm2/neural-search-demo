export type Page = "home" | "search" | "index";

export type ParamValue = string | number | boolean;
export type Params = Record<string, ParamValue>;

export interface ParamSpec {
  name: string;
  default: ParamValue;
  type: "int" | "float" | "str" | "bool";
  choices?: string[];
  min?: number;
  max?: number;
}

export interface PipelineSpec {
  id: string;
  name: string;
  doc: string;
  params: ParamSpec[];
}

export interface GraphNode {
  id: string;
  type: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  label: string;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface SessionInfo {
  pipeline: string;
  params: Params;
  graphs: { search: Graph; index: Graph };
  documents: number;
  answer_model: string | null;
}

export interface Answer {
  query: string;
  status: "reading" | "writing" | "done" | "error";
  text: string;
  sources: number;
  model?: string;
  took_ms?: number;
  error?: string;
  // The answer read out loud, when "Read results aloud" is on
  audio_url?: string;
  audio_pending?: boolean;
}

export interface SearchResult {
  text: string;
  id: string;
  fragment_id: string;
  meta: Record<string, unknown>;
  score?: number;
  audio_url?: string;
}

export interface SearchResponse {
  results: SearchResult[];
  took_ms: number;
}

export interface IndexResponse {
  indexed: number;
  documents: number;
  took_ms: number;
}

export type QueueSource = "text" | "url" | "file" | "sample";

export interface QueueItem {
  key: string;
  source: QueueSource;
  label: string;
  text: string;
}

export interface Notice {
  id: number;
  kind: "info" | "success" | "error";
  text: string;
}
