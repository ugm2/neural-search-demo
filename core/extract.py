"""Turn URLs and uploaded files into plain text that can be indexed."""

from io import BytesIO
from pathlib import Path

import pandas as pd
import pytesseract
from newspaper import Article
from PIL import Image
from pypdf import PdfReader

from core.audio import audio_to_text

TEXT_EXTENSIONS = {".txt", ".md"}
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
AUDIO_EXTENSIONS = {".mp3", ".wav", ".aac", ".m4a", ".ogg", ".flac", ".webm"}
SUPPORTED_EXTENSIONS = (
    TEXT_EXTENSIONS | {".pdf", ".csv"} | IMAGE_EXTENSIONS | AUDIO_EXTENSIONS
)


def extract_text_from_url(url: str) -> str:
    article = Article(url)
    article.download()
    article.parse()
    return article.text


def extract_text_from_file(filename: str, data: bytes, load_audio_model) -> str | None:
    """The text in a file, chosen by its extension; None if the type isn't supported."""
    extension = Path(filename).suffix.lower()

    if extension in TEXT_EXTENSIONS:
        return data.decode("utf-8", errors="replace")

    if extension == ".pdf":
        text = ""
        for page in PdfReader(BytesIO(data)).pages:
            try:
                text += page.extract_text()
            except Exception:
                continue
        return text

    if extension == ".csv":
        # The text of every string column, joined together
        table = pd.read_csv(BytesIO(data))
        columns = table.select_dtypes(include=["object", "string"]).columns
        return " ".join(
            value
            for row in table[columns].itertuples(index=False)
            for value in row
            if isinstance(value, str)
        )

    if extension in IMAGE_EXTENSIONS:
        return pytesseract.image_to_string(Image.open(BytesIO(data)))

    if extension in AUDIO_EXTENSIONS:
        return audio_to_text(load_audio_model(), BytesIO(data))

    return None
