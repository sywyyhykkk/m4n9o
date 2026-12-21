"""Install only TextBlob's standalone English sentiment engine for the release."""
import hashlib
import io
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

URL = "https://files.pythonhosted.org/packages/1e/d6/40aa5aead775582ea0cf35870e5a3f16fab4b967f1ad2debe675f673f923/textblob-0.19.0-py3-none-any.whl"
SHA256 = "af6b8827886f1ee839a625f4865e5abb1584eae8db2259627b33a6a0b02ef19d"
target = Path(__file__).parent / "textblob"
with urlopen(URL, timeout=30) as response:
    wheel = response.read(1024 * 1024)
if hashlib.sha256(wheel).hexdigest() != SHA256:
    raise ValueError("Unexpected TextBlob wheel")
with ZipFile(io.BytesIO(wheel)) as archive:
    # The top-level package also imports NLTK, which polarity() doesn't use.
    (target / "en").mkdir(parents=True, exist_ok=True)
    (target / "__init__.py").write_text("")
    for name in ("_text.py", "en/__init__.py", "en/en-sentiment.xml"):
        (target / name).write_bytes(archive.read("textblob/" + name))
    (target / "LICENSE").write_bytes(archive.read("textblob-0.19.0.dist-info/LICENSE"))
