"""
Retrieval-augmented generation: a small LLM, running on the CPU, answers the query from the documents
a search pipeline found.
"""

import threading
from collections.abc import Callable

import torch
from haystack import Pipeline, component
from haystack.components.builders import ChatPromptBuilder
from haystack.dataclasses import ChatMessage, StreamingChunk
from transformers import AutoModelForCausalLM, AutoTokenizer, TextIteratorStreamer

# Picked by answering the same questions over the sample documents on 2 CPU threads (December 2026):
# Gemma 4 E2B gave the shortest correct cited answers and said so when the documents didn't have the
# answer, where LFM3-1.7B rambled, Qwen3.5-0.8B made up an answer and Qwen3.5-2B was 3x slower.
ANSWER_MODEL = "google/gemma-4-E2B-it"
MAX_NEW_TOKENS = 220
# How many of the top matches the model reads
ANSWER_CONTEXT = 4

ANSWER_PROMPT = [
    ChatMessage.from_system(
        "You answer questions using only the documents you are given. "
        "Be concise: one to three sentences. "
        "Cite the documents you use with their number in brackets, like [1]. "
        "If the documents don't contain the answer, say that they don't."
    ),
    ChatMessage.from_user(
        "Documents:\n"
        "{% for document in documents %}"
        "[{{ loop.index }}] {{ document.content }}\n\n"
        "{% endfor %}"
        "Question: {{ query }}"
    ),
]

# One copy of the model for every pipeline and session; generating is one at a time on a small CPU
_model = None
_model_lock = threading.Lock()
_generate_lock = threading.Lock()


def load_answer_model():
    global _model
    with _model_lock:
        if _model is None:
            tokenizer = AutoTokenizer.from_pretrained(ANSWER_MODEL)
            # bfloat16 halves the memory (~5 GB) and gave the same answers as float32
            model = AutoModelForCausalLM.from_pretrained(
                ANSWER_MODEL, dtype=torch.bfloat16
            )
            model.eval()
            _model = tokenizer, model
    return _model


@component
class LocalChatGenerator:
    """Generates a reply with the local answer model, streaming it piece by piece."""

    def __init__(self, max_new_tokens: int = MAX_NEW_TOKENS):
        self.max_new_tokens = max_new_tokens

    def warm_up(self):
        load_answer_model()

    @component.output_types(replies=list[ChatMessage])
    def run(
        self,
        messages: list[ChatMessage],
        streaming_callback: Callable[[StreamingChunk], None] | None = None,
    ):
        tokenizer, model = load_answer_model()
        chat = [{"role": m.role.value, "content": m.text or ""} for m in messages]
        inputs = tokenizer.apply_chat_template(
            chat,
            add_generation_prompt=True,
            return_tensors="pt",
            return_dict=True,
            enable_thinking=False,
        )
        streamer = TextIteratorStreamer(
            tokenizer, skip_prompt=True, skip_special_tokens=True
        )
        text = ""
        with _generate_lock:
            thread = threading.Thread(
                target=model.generate,
                kwargs={
                    **inputs,
                    "max_new_tokens": self.max_new_tokens,
                    "do_sample": False,
                    "streamer": streamer,
                },
            )
            thread.start()
            for piece in streamer:
                text += piece
                if streaming_callback and piece:
                    streaming_callback(StreamingChunk(content=piece))
            thread.join()
        return {"replies": [ChatMessage.from_assistant(text.strip())]}


def answer_pipeline() -> Pipeline:
    """PromptBuilder puts the query and the top documents in the prompt; Generator writes the answer."""
    pipeline = Pipeline()
    pipeline.add_component(
        "PromptBuilder",
        ChatPromptBuilder(
            template=ANSWER_PROMPT, required_variables=["query", "documents"]
        ),
    )
    pipeline.add_component("Generator", LocalChatGenerator())
    pipeline.connect("PromptBuilder.prompt", "Generator.messages")
    return pipeline
