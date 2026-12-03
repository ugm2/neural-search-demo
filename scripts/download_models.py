"""
Download every model the demo can use, at image build time.

They live in the image instead of the Space's ephemeral disk, so the disk use stays fixed and the
first search doesn't wait for a download.
"""

import nltk
from huggingface_hub import snapshot_download
from piper.download_voices import download_voice

from core.audio import load_model
from core.pipelines import MODEL_CHOICES
from core.rag import ANSWER_MODEL
from core.speech import VOICE, VOICES_DIR

for models in [*MODEL_CHOICES.values(), [ANSWER_MODEL]]:
    for model in models:
        print("Downloading", model)
        snapshot_download(
            model,
            allow_patterns=["*.json", "*.txt", "*.safetensors", "*.model", "*.jinja"],
        )

print("Downloading Piper voice", VOICE)
VOICES_DIR.mkdir(parents=True, exist_ok=True)
download_voice(VOICE, VOICES_DIR)

print("Downloading Whisper")
load_model()

nltk.download("punkt_tab")
