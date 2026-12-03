"""
HTTP API of the Neural Search demo, and the server for the React app in web/dist.

Every browser tab gets its own pipelines and in-memory index, kept under the session id it sends in
the X-Session-Id header. Sessions are dropped after an hour without use.
"""

import inspect
import json
import queue
import re
import threading
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from pathlib import Path

import networkx as nx
import nltk
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from haystack import Document, Pipeline
from haystack.components.writers import DocumentWriter
from pydantic import BaseModel, Field

import core.pipelines as pipelines_module
from core.audio import load_model
from core.extract import (
    SUPPORTED_EXTENSIONS,
    extract_text_from_file,
    extract_text_from_url,
)
from core.pipelines import MODEL_CHOICES, audio_path
from core.rag import ANSWER_CONTEXT, ANSWER_MODEL, load_answer_model
from core.search_index import index, search
from core.speech import load_voices, prune_audio, speak

WEB_DIST = Path(__file__).resolve().parent.parent / "web" / "dist"
SESSION_TTL_S = 60 * 60
MAX_SESSIONS = 32
MAX_UPLOAD_BYTES = 25 * 1024 * 1024
# Bounds for the numeric pipeline parameters, so nobody asks for a million results
INT_BOUNDS = {"top_k": (1, 50), "split_word_length": (10, 500)}


@asynccontextmanager
async def lifespan(_app):
    nltk.download("punkt_tab", quiet=True)
    # Load the voices and the answer model in the background, so the first search that reads its
    # results aloud or answers them doesn't wait for them
    threading.Thread(target=_preload_models, daemon=True).start()
    yield


def _preload_models():
    load_voices()
    load_answer_model()


app = FastAPI(title="Neural Search", lifespan=lifespan)


# Pipelines


def _pipeline_functions():
    """The pipelines defined in core.pipelines, in source order: not its private builders, nor what it imports."""
    functions = [
        (name, func)
        for name, func in inspect.getmembers(pipelines_module, inspect.isfunction)
        if not name.startswith("_") and func.__module__ == pipelines_module.__name__
    ]
    return dict(sorted(functions, key=lambda item: item[1].__code__.co_firstlineno))


def _pipeline_spec(name, func):
    params = []
    for param in inspect.signature(func).parameters.values():
        spec = {
            "name": param.name,
            "default": param.default,
            "type": type(param.default).__name__,
        }
        if param.name in MODEL_CHOICES:
            spec["choices"] = MODEL_CHOICES[param.name]
        if param.name in INT_BOUNDS:
            spec["min"], spec["max"] = INT_BOUNDS[param.name]
        params.append(spec)
    return {
        "id": name,
        "name": " ".join(word.capitalize() for word in name.split("_")),
        "doc": inspect.cleandoc(func.__doc__ or ""),
        "params": params,
    }


def _validate_params(func, params):
    """The function's defaults, overridden by the given params once they are checked."""
    values = {p.name: p.default for p in inspect.signature(func).parameters.values()}
    for key, value in params.items():
        if key not in values:
            raise HTTPException(422, f"Unknown parameter {key}")
        default = values[key]
        if key in MODEL_CHOICES:
            if value not in MODEL_CHOICES[key]:
                raise HTTPException(422, f"{key} must be one of {MODEL_CHOICES[key]}")
        elif isinstance(default, bool):
            if not isinstance(value, bool):
                raise HTTPException(422, f"{key} must be true or false")
        elif isinstance(default, int):
            if not isinstance(value, int) or isinstance(value, bool):
                raise HTTPException(422, f"{key} must be an integer")
            low, high = INT_BOUNDS.get(key, (1, 1000))
            if not low <= value <= high:
                raise HTTPException(422, f"{key} must be between {low} and {high}")
        else:
            raise HTTPException(422, f"{key} can't be changed")
        values[key] = value
    return values


def _graph(pipeline: Pipeline):
    """Components in run order, and the connections between them."""
    graph = pipeline.graph
    return {
        "nodes": [
            {"id": node, "type": type(pipeline.get_component(node)).__name__}
            for node in nx.topological_sort(graph)
        ],
        "edges": [
            {"from": sender, "to": receiver, "label": key}
            for sender, receiver, key in graph.edges(keys=True)
        ],
    }


def _search_graph(search_pipeline: Pipeline, answer_pipeline: Pipeline | None):
    """The search pipeline, followed by the answer pipeline that reads its documents."""
    graph = _graph(search_pipeline)
    if answer_pipeline is None:
        return graph
    answer = _graph(answer_pipeline)
    link = {
        "from": graph["nodes"][-1]["id"],
        "to": answer["nodes"][0]["id"],
        "label": "documents/documents",
    }
    return {
        "nodes": graph["nodes"] + answer["nodes"],
        "edges": graph["edges"] + [link] + answer["edges"],
    }


def _document_count(pipeline: Pipeline):
    for name in pipeline.graph.nodes:
        component = pipeline.get_component(name)
        if isinstance(component, DocumentWriter):
            return component.document_store.count_documents()
    return 0


# Sessions


@dataclass
class Session:
    pipeline: str
    params: dict
    search: Pipeline
    index: Pipeline
    answer: Pipeline | None
    # The last search, which is what the answer is written from
    last_query: str | None = None
    last_results: list = field(default_factory=list)
    lock: threading.Lock = field(default_factory=threading.Lock)
    last_used: float = field(default_factory=time.time)


_sessions: dict[str, Session] = {}
_sessions_lock = threading.Lock()


def _evict_sessions():
    now = time.time()
    with _sessions_lock:
        for sid, session in list(_sessions.items()):
            if now - session.last_used > SESSION_TTL_S:
                del _sessions[sid]
        while len(_sessions) > MAX_SESSIONS:
            oldest = min(_sessions, key=lambda sid: _sessions[sid].last_used)
            del _sessions[oldest]


def _session(session_id: str | None) -> Session:
    session = _sessions.get(session_id or "")
    if session is None:
        # The client builds a new one and tells the user the index is empty
        raise HTTPException(409, "no_session")
    session.last_used = time.time()
    return session


SESSION_ID = re.compile(r"^[A-Za-z0-9-]{8,64}$")


def _session_id(value: str | None) -> str:
    if value is None or not SESSION_ID.match(value):
        raise HTTPException(400, "Missing or invalid X-Session-Id header")
    return value


# Whisper is only loaded the first time someone uploads audio
_audio_model = None
_audio_model_lock = threading.Lock()


def _load_audio_model():
    global _audio_model
    with _audio_model_lock:
        if _audio_model is None:
            _audio_model = load_model()
    return _audio_model


# Routes


class PipelineRequest(BaseModel):
    pipeline: str
    params: dict = Field(default_factory=dict)


class IndexDocument(BaseModel):
    id: str | None = None
    text: str = Field(min_length=1, max_length=2_000_000)


class IndexRequest(BaseModel):
    documents: list[IndexDocument] = Field(min_length=1, max_length=200)
    clear: bool = True


class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)


class UrlRequest(BaseModel):
    url: str = Field(pattern=r"^https?://", max_length=2000)


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/pipelines")
def list_pipelines():
    return [_pipeline_spec(name, func) for name, func in _pipeline_functions().items()]


@app.post("/api/session")
def create_session(
    request: PipelineRequest, x_session_id: str | None = Header(default=None)
):
    """Build the chosen pipeline with these parameters. It starts with an empty index."""
    sid = _session_id(x_session_id)
    func = _pipeline_functions().get(request.pipeline)
    if func is None:
        raise HTTPException(404, f"Unknown pipeline {request.pipeline}")
    params = _validate_params(func, request.params)
    _evict_sessions()
    search_pipeline, index_pipeline, answer_pipeline = func(**params)
    session = Session(
        request.pipeline, params, search_pipeline, index_pipeline, answer_pipeline
    )
    _sessions[sid] = session
    return {
        "pipeline": request.pipeline,
        "params": params,
        "graphs": {
            "search": _search_graph(search_pipeline, answer_pipeline),
            "index": _graph(index_pipeline),
        },
        "documents": 0,
        "answer_model": ANSWER_MODEL if answer_pipeline else None,
    }


@app.post("/api/index")
def index_documents(
    request: IndexRequest, x_session_id: str | None = Header(default=None)
):
    session = _session(_session_id(x_session_id))
    started = time.perf_counter()
    with session.lock:
        doc_ids = index(
            [doc.model_dump() for doc in request.documents],
            session.index,
            clear_index=request.clear,
        )
        count = _document_count(session.index)
    return {
        "indexed": len(doc_ids),
        "documents": count,
        "took_ms": round((time.perf_counter() - started) * 1000),
    }


@app.post("/api/search")
def search_documents(
    request: SearchRequest, x_session_id: str | None = Header(default=None)
):
    session = _session(_session_id(x_session_id))
    prune_audio(audio_path)
    started = time.perf_counter()
    with session.lock:
        results = search([request.query], session.search)[0]
        session.last_query, session.last_results = request.query, results
    for result in results:
        if "content_audio" in result:
            result["audio_url"] = f"/api/audio/{Path(result.pop('content_audio')).name}"
        result["meta"].pop("audio_path", None)
    return {
        "results": results,
        "took_ms": round((time.perf_counter() - started) * 1000),
    }


# The [1] marks that cite the documents, which aren't read out loud
CITATION = re.compile(r"\s*\[\d+(?:,\s*\d+)*\]")


def _sse(event: str, data) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


@app.post("/api/answer")
def answer(request: SearchRequest, x_session_id: str | None = Header(default=None)):
    """Write an answer from the top matches of the last search, streamed as server-sent events."""
    session = _session(_session_id(x_session_id))
    if session.answer is None:
        raise HTTPException(400, "This pipeline doesn't generate answers")
    with session.lock:
        if session.last_query != request.query:
            session.last_results = search([request.query], session.search)[0]
            session.last_query = request.query
        documents = [
            Document(content=result["text"])
            for result in session.last_results[:ANSWER_CONTEXT]
        ]

    events: queue.Queue = queue.Queue()

    def generate():
        started = time.perf_counter()
        try:
            if not documents:
                events.put(_sse("done", {"answer": "", "sources": 0, "took_ms": 0}))
                events.put(None)
                return
            result = session.answer.run(
                {
                    "PromptBuilder": {"query": request.query, "documents": documents},
                    "Generator": {
                        "streaming_callback": lambda chunk: events.put(
                            _sse("token", chunk.content)
                        )
                    },
                }
            )
            text = result["Generator"]["replies"][0].text
            events.put(
                _sse(
                    "done",
                    {
                        "answer": text,
                        "sources": len(documents),
                        "took_ms": round((time.perf_counter() - started) * 1000),
                    },
                )
            )
        except Exception as error:
            events.put(_sse("error", f"Couldn't write an answer: {error}"))
            events.put(None)
            return
        # With "Read results aloud" on, the answer is read too, once it's written
        try:
            if text and session.params.get("audio_output"):
                path = speak(CITATION.sub("", text), audio_path)
                events.put(_sse("audio", f"/api/audio/{path.name}"))
        except Exception as error:
            print(f"Couldn't read the answer out loud: {error}")
        finally:
            events.put(None)

    threading.Thread(target=generate, daemon=True).start()

    def stream():
        # Says right away how many documents the answer is written from
        yield _sse("start", {"sources": len(documents), "model": ANSWER_MODEL})
        while (event := events.get()) is not None:
            yield event

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


AUDIO_FILE = re.compile(r"^[0-9a-f]{40}\.wav$")


@app.get("/api/audio/{name}")
def get_audio(name: str):
    path = Path(audio_path) / name
    if not AUDIO_FILE.match(name) or not path.is_file():
        raise HTTPException(404, "Audio not found")
    return FileResponse(path, media_type="audio/wav")


@app.post("/api/extract/url")
def extract_url(request: UrlRequest):
    try:
        text = extract_text_from_url(request.url)
    except Exception as error:
        raise HTTPException(422, f"Couldn't read that page: {error}") from error
    if not text.strip():
        raise HTTPException(422, "No article text found on that page")
    return {"text": text}


@app.post("/api/extract/file")
def extract_file(file: UploadFile = File(...)):
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Files can be up to 25 MB")
    try:
        text = extract_text_from_file(file.filename or "", data, _load_audio_model)
    except Exception as error:
        raise HTTPException(422, f"Couldn't read that file: {error}") from error
    if text is None:
        supported = ", ".join(sorted(SUPPORTED_EXTENSIONS))
        raise HTTPException(415, f"Unsupported file type. Supported: {supported}")
    if not text.strip():
        raise HTTPException(422, "No text found in that file")
    return {"text": text}


if WEB_DIST.is_dir():
    app.mount("/", StaticFiles(directory=WEB_DIST, html=True), name="web")
