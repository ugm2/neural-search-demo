import tempfile

import pydub
import whisper

whisper_model = "base"


def load_model():
    print("Loading audio model...")
    return whisper.load_model(whisper_model)


def audio_to_text(model, audio_file):
    audio = pydub.AudioSegment.from_file(audio_file)
    # Whisper reads audio from a path, so convert whatever came in to a WAV file first
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        audio.export(tmp.name, format="wav")
        result = whisper.transcribe(model=model, audio=whisper.load_audio(tmp.name))
    return result["text"]
