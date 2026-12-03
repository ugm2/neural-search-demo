"""
Haystack Pipelines

Every function defined in this module is offered as a pipeline in the sidebar, and its keyword
arguments become the pipeline parameters. Each returns (search_pipeline, index_pipeline,
answer_pipeline): the first two share one in-memory document store, and the answer pipeline (RAG)
is None unless generate_answer is on.
"""

import os

from haystack import Pipeline
from haystack.components.preprocessors import DocumentCleaner, DocumentSplitter
from haystack.components.retrievers.in_memory import (
    InMemoryBM25Retriever,
    InMemoryEmbeddingRetriever,
)
from haystack.components.writers import DocumentWriter
from haystack.document_stores.in_memory import InMemoryDocumentStore
from haystack.document_stores.types import DuplicatePolicy
from haystack_integrations.components.embedders.sentence_transformers import (
    SentenceTransformersDocumentEmbedder,
    SentenceTransformersTextEmbedder,
)
from haystack_integrations.components.rankers.sentence_transformers import (
    SentenceTransformersSimilarityRanker,
)

from core.rag import answer_pipeline
from core.speech import DocumentToSpeech

data_path = "data/"
audio_path = os.path.join(data_path, "audio")
os.makedirs(audio_path, exist_ok=True)

# Models the sidebar offers for each model parameter. They are picked, never typed: any Hugging Face
# id typed there was downloaded onto the Space's disk and kept, which filled it past its 50 GB limit.
MODEL_CHOICES = {
    "embedding_model": [
        "sentence-transformers/multi-qa-MiniLM-L6-cos-v1",
        "sentence-transformers/multi-qa-mpnet-base-cos-v1",
    ],
    "ranker_model": [
        "cross-encoder/ms-marco-MiniLM-L6-v2",
        "cross-encoder/ms-marco-MiniLM-L12-v2",
    ],
}


def keyword_search(
    split_word_length=100, top_k=10, audio_output=False, generate_answer=False
):
    """
    **Keyword Search Pipeline**

    It looks for words in the documents that match the query by using BM25.

    BM25 is the classic baseline for information retrieval and the successor of TF-IDF:

      - Documents that have more lexical overlap with the query are more likely to be relevant
      - Words that occur in fewer documents are more significant than words that occur in many documents
      - Long documents don't win just by repeating words: term frequency saturates and is normalised by length
    """
    document_store = InMemoryDocumentStore()

    search_pipeline = Pipeline()
    search_pipeline.add_component(
        "BM25Retriever", InMemoryBM25Retriever(document_store, top_k=top_k)
    )
    last = "BM25Retriever"
    if audio_output:
        search_pipeline.add_component("DocumentToSpeech", _speech())
        search_pipeline.connect(last, "DocumentToSpeech")

    index_pipeline = _index_pipeline(document_store, split_word_length)
    return search_pipeline, index_pipeline, _answer(generate_answer)


def dense_retrieval(
    split_word_length=100,
    embedding_model="sentence-transformers/multi-qa-MiniLM-L6-cos-v1",
    top_k=10,
    audio_output=False,
    generate_answer=False,
):
    """
    **Dense Retrieval Pipeline**

    Dense retrieval finds documents by meaning rather than by shared words. Key features:

      - A sentence-transformers model, trained on question-answer pairs, encodes documents and queries
      - Documents and queries live in the same vector space
      - Ranking of documents done by cosine similarity between query and document embeddings
    """
    search_pipeline, index_pipeline, last = _dense(
        split_word_length, embedding_model, top_k
    )
    if audio_output:
        search_pipeline.add_component("DocumentToSpeech", _speech())
        search_pipeline.connect(last, "DocumentToSpeech")
    return search_pipeline, index_pipeline, _answer(generate_answer)


def dense_retrieval_ranker(
    split_word_length=100,
    embedding_model="sentence-transformers/multi-qa-MiniLM-L6-cos-v1",
    ranker_model="cross-encoder/ms-marco-MiniLM-L6-v2",
    top_k=10,
    audio_output=False,
    generate_answer=False,
):
    """
    **Dense Retrieval Ranker Pipeline**

    It adds a Ranker to the `Dense Retrieval Pipeline`.

      - A Ranker reorders a set of Documents based on their relevance to the Query.
      - It is a cross-encoder: it reads the query and each document together, which is more precise than comparing embeddings.
      - It is particularly useful when your Retriever has high recall but poor relevance scoring.
      - The improvement that the Ranker brings comes at the cost of some additional computation time.
    """
    search_pipeline, index_pipeline, last = _dense(
        split_word_length, embedding_model, top_k
    )
    search_pipeline.add_component(
        "Ranker",
        SentenceTransformersSimilarityRanker(model=ranker_model, top_k=top_k),
    )
    search_pipeline.connect(last, "Ranker")
    last = "Ranker"
    if audio_output:
        search_pipeline.add_component("DocumentToSpeech", _speech())
        search_pipeline.connect(last, "DocumentToSpeech")
    return search_pipeline, index_pipeline, _answer(generate_answer)


# Builders shared by the pipelines above. Their names start with "_" so the sidebar doesn't list them.


def _speech():
    return DocumentToSpeech(audio_dir=audio_path)


def _answer(generate_answer):
    return answer_pipeline() if generate_answer else None


def _index_pipeline(document_store, split_word_length, embedder=None):
    index_pipeline = Pipeline()
    index_pipeline.add_component("Cleaner", DocumentCleaner())
    index_pipeline.add_component(
        "Splitter",
        DocumentSplitter(
            split_by="word",
            split_length=split_word_length,
            split_overlap=0,
            respect_sentence_boundary=True,
        ),
    )
    index_pipeline.add_component(
        "DocumentWriter",
        DocumentWriter(document_store, policy=DuplicatePolicy.OVERWRITE),
    )
    index_pipeline.connect("Cleaner", "Splitter")
    if embedder is None:
        index_pipeline.connect("Splitter", "DocumentWriter")
    else:
        index_pipeline.add_component("DocumentEmbedder", embedder)
        index_pipeline.connect("Splitter", "DocumentEmbedder")
        index_pipeline.connect("DocumentEmbedder", "DocumentWriter")
    return index_pipeline


def _dense(split_word_length, embedding_model, top_k):
    document_store = InMemoryDocumentStore(embedding_similarity_function="cosine")

    search_pipeline = Pipeline()
    search_pipeline.add_component(
        "TextEmbedder",
        SentenceTransformersTextEmbedder(model=embedding_model, progress_bar=False),
    )
    search_pipeline.add_component(
        "EmbeddingRetriever", InMemoryEmbeddingRetriever(document_store, top_k=top_k)
    )
    search_pipeline.connect(
        "TextEmbedder.embedding", "EmbeddingRetriever.query_embedding"
    )

    index_pipeline = _index_pipeline(
        document_store,
        split_word_length,
        embedder=SentenceTransformersDocumentEmbedder(
            model=embedding_model, progress_bar=False
        ),
    )
    return search_pipeline, index_pipeline, "EmbeddingRetriever"
