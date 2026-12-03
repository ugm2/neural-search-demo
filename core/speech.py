"""Read search results out loud with Piper, a fast on-CPU text-to-speech engine."""

import hashlib
import os
import wave
from pathlib import Path

from haystack import Document, component
from piper import PiperVoice
from piper.download_voices import download_voice

# The LJSpeech voice: the same speaker as the ESPnet VITS model this demo used before.
VOICE = "en_US-ljspeech-medium"
VOICES_DIR = Path(os.environ.get("PIPER_VOICES_DIR", Path.home() / ".cache" / "piper"))


@component
class DocumentToSpeech:
    """Synthesizes each document's text to a WAV file and stores its path in `meta["audio_path"]`."""

    def __init__(self, audio_dir: str, voice: str = VOICE):
        self.audio_dir = Path(audio_dir)
        self.voice_name = voice
        self._voice = None

    def warm_up(self):
        if self._voice is not None:
            return
        model = VOICES_DIR / f"{self.voice_name}.onnx"
        if not model.exists():
            VOICES_DIR.mkdir(parents=True, exist_ok=True)
            download_voice(self.voice_name, VOICES_DIR)
        self._voice = PiperVoice.load(model)

    @component.output_types(documents=list[Document])
    def run(self, documents: list[Document]):
        self.warm_up()
        self.audio_dir.mkdir(parents=True, exist_ok=True)
        for doc in documents:
            key = hashlib.sha1(f"{self.voice_name}:{doc.content}".encode()).hexdigest()
            path = self.audio_dir / f"{key}.wav"
            if path.exists():
                path.touch()  # fresh again, so the audio pruning keeps it
            else:
                with wave.open(str(path), "wb") as wav_file:
                    self._voice.synthesize_wav(doc.content, wav_file)
            doc.meta["audio_path"] = str(path)
        return {"documents": documents}
