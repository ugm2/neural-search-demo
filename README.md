---
title: Neural Search Demo
emoji: 🧠🔎
colorFrom: blue
colorTo: purple
sdk: docker
app_port: 8501
pinned: true
---

<p align="center"><img src="web/public/logo.svg" width="112" alt="Neural Search logo"></p>

## 🧠 Neural Search Demo 🔎

Index text, web pages, PDFs, CSVs, images (OCR) and audio (Whisper), then search them with
[Haystack 3](https://haystack.deepset.ai/) pipelines: BM25 keyword search, dense retrieval with
sentence-transformers embeddings, and dense retrieval with a cross-encoder ranker. Any of them can
add RAG: a small LLM, running on the Space's CPU, answers from the top matches with citations.
Results and answers can be read out loud with [Pocket TTS](https://github.com/kyutai-labs/pocket-tts), in English or Spanish.

Try it [here](https://huggingface.co/spaces/ugaray96/neural-search).

### How it's built

- `core/`: the Haystack pipelines, indexing and search, RAG answers, text extraction, speech and transcription
- `api/`: a FastAPI app that keeps a pipeline and an in-memory index per browser tab, and serves the web app
- `web/`: the React app (Vite, TypeScript, Motion)

To add a pipeline, add a function to `core/pipelines.py`: its keyword arguments become the
parameters in the sidebar.

### Running it locally

Needs Python 3.12, Node 24, `ffmpeg` and `tesseract`.

```bash
pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt
uvicorn api.main:app --port 8000
```

```bash
cd web && npm install && npm run dev
```

The dev server runs on http://localhost:5173 and sends `/api` requests to port 8000. Or build it all
with `docker build -t neural-search . && docker run -p 8501:8501 neural-search`.

Speech uses Pocket TTS by Kyutai (CC BY 4.0) with the alba (CC BY 4.0) and lola (CC0) voices.
