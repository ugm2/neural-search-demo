"""
Download every model the demo can use, at image build time.

They live in the image instead of the Space's ephemeral disk, so the disk use stays fixed and the
first search doesn't wait for a download.
"""

import nltk
from huggingface_hub import snapshot_download

from core.audio import load_model
from core.pipelines import MODEL_CHOICES
from core.rag import ANSWER_MODEL
from core.speech import VOICES, load_voice

for models in [*MODEL_CHOICES.values(), [ANSWER_MODEL]]:
    for model in models:
        print("Downloading", model)
        snapshot_download(
            model,
            allow_patterns=["*.json", "*.txt", "*.safetensors", "*.model", "*.jinja"],
        )

for language in VOICES:
    print("Downloading the Pocket TTS voice for", language)
    load_voice(language)

print("Downloading Whisper")
load_model()

nltk.download("punkt_tab")
