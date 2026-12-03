"""Read text out loud with Pocket TTS, Kyutai's small text-to-speech model that runs on the CPU."""

import hashlib
import os
import re
import threading
import time
import wave
from pathlib import Path

import numpy as np
import torch
from haystack import Document, component

_threads = torch.get_num_threads()
from pocket_tts import TTSModel  # noqa: E402

# Importing Pocket TTS sets torch to one thread for the whole process, which made the answer model
# several times slower: put it back
torch.set_num_threads(_threads)

# Picked by reading the same English and Spanish passages on a small CPU (December 2026): Pocket TTS
# on one thread was faster than Supertonic 3 on two, and Whisper understood it better, names included.
# Language: (Pocket TTS model, voice). alba is CC BY 4.0; lola comes from Common Voice (CC0).
VOICES = {"en": ("english", "alba"), "es": ("spanish", "lola")}

# Generated speech is kept long enough to play it back, then deleted, so it can't pile up on disk.
AUDIO_MAX_AGE_S = 60 * 60
AUDIO_MAX_BYTES = 500 * 1024 * 1024

_STOP_WORDS = {
    "en": set(
        "the and of to is in that it was for on are with as be at this have from by or an".split()
    ),
    "es": set(
        "el la los las de que y en un una es por con para del se su al lo como más pero".split()
    ),
}

_voices: dict[str, tuple] = {}
_load_lock = threading.Lock()
# A model can't generate two audios at once
_speak_locks = {language: threading.Lock() for language in VOICES}


def detect_language(text: str) -> str:
    """English or Spanish, whichever has more of its common words in the text."""
    words = re.findall(r"\w+", text.lower())
    counts = {
        language: sum(word in stop_words for word in words)
        for language, stop_words in _STOP_WORDS.items()
    }
    return max(counts, key=counts.get)


def load_voice(language: str):
    with _load_lock:
        if language not in _voices:
            model_name, voice = VOICES[language]
            model = TTSModel.load_model(language=model_name)
            _voices[language] = model, model.get_state_for_audio_prompt(voice)
    return _voices[language]


def load_voices():
    for language in VOICES:
        load_voice(language)


def speak(text: str, audio_dir: str | Path) -> Path:
    """Synthesizes the text to a WAV file in audio_dir, reusing it if it was already said."""
    language = detect_language(text)
    key = hashlib.sha1(f"pocket:{VOICES[language]}:{text}".encode()).hexdigest()
    path = Path(audio_dir) / f"{key}.wav"
    if path.exists():
        path.touch()  # fresh again, so the audio pruning keeps it
        return path
    model, state = load_voice(language)
    with _speak_locks[language]:
        audio = model.generate_audio(state, text)
    samples = (audio.clamp(-1, 1).numpy().squeeze() * 32767).astype(np.int16)
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_suffix(".partial")
    with wave.open(str(partial), "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(model.sample_rate)
        wav_file.writeframes(samples.tobytes())
    partial.replace(path)  # never serve a half-written file
    return path


@component
class DocumentToSpeech:
    """Synthesizes each document's text to a WAV file and stores its path in `meta["audio_path"]`."""

    def __init__(self, audio_dir: str):
        self.audio_dir = audio_dir

    def warm_up(self):
        load_voices()

    @component.output_types(documents=list[Document])
    def run(self, documents: list[Document]):
        for doc in documents:
            doc.meta["audio_path"] = str(speak(doc.content, self.audio_dir))
        return {"documents": documents}


def prune_audio(audio_dir):
    """Delete audio files older than AUDIO_MAX_AGE_S, then the oldest ones until under AUDIO_MAX_BYTES."""
    if not os.path.isdir(audio_dir):
        return
    now = time.time()
    files = []
    for entry in os.scandir(audio_dir):
        if not entry.is_file():
            continue
        stat = entry.stat()
        if now - stat.st_mtime > AUDIO_MAX_AGE_S:
            os.remove(entry.path)
        else:
            files.append((stat.st_mtime, stat.st_size, entry.path))
    total = sum(size for _, size, _ in files)
    for _, size, path in sorted(files):
        if total <= AUDIO_MAX_BYTES:
            break
        os.remove(path)
        total -= size
