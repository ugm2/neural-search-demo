import uuid

from haystack import Document
from haystack.components.writers import DocumentWriter


def format_docs(documents):
    """Given a list of documents, format the documents and return the documents and doc ids."""
    db_docs: list = []
    for doc in documents:
        doc_id = doc["id"] if doc["id"] is not None else str(uuid.uuid4())
        db_docs.append(Document(content=doc["text"], meta={"id": doc_id}))
    return db_docs, [doc.meta["id"] for doc in db_docs]


def _feed(pipeline, sockets, value):
    """Pipeline input: `value` for every unconnected input socket with one of these names."""
    data = {}
    for component, inputs in pipeline.inputs().items():
        for name in inputs:
            if name in sockets:
                data.setdefault(component, {})[name] = value
    return data


def _output_documents(result):
    """The documents coming out of the pipeline's last component."""
    for output in result.values():
        if "documents" in output:
            return output["documents"]
    return []


def index(documents, pipeline, clear_index=True):
    documents, doc_ids = format_docs(documents)
    if clear_index:
        for name in pipeline.graph.nodes:
            component = pipeline.get_component(name)
            if isinstance(component, DocumentWriter):
                component.document_store.delete_all_documents()
    pipeline.run(_feed(pipeline, {"documents"}, documents))
    return doc_ids


def search(queries, pipeline):
    results = []
    for query in queries:
        matches = _output_documents(
            pipeline.run(_feed(pipeline, {"query", "text"}, query))
        )
        query_results = []
        for res in matches:
            match = {
                "text": res.content,
                "id": res.meta["id"],
                "fragment_id": res.id,
                "meta": res.meta,
            }
            if res.score is not None:
                match["score"] = res.score
            if "audio_path" in res.meta:
                match["content_audio"] = res.meta["audio_path"]
            query_results.append(match)
        if all("score" in match for match in query_results):
            query_results.sort(key=lambda x: x["score"], reverse=True)
        results.append(query_results)
    return results
