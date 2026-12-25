"""Offline Chinese dictation for the desktop. Audio stays in memory."""
from functools import lru_cache
import io
import json
import os
from pathlib import Path
import re
import sys
import threading
import wave

from fastapi import HTTPException

_lock = threading.Lock()


@lru_cache(maxsize=1)
def _model():
    import vosk

    root = Path(os.environ.get("OCTOP_PORTABLE_DIR") or sys.prefix)
    path = root / "speech" / "vosk-model-small-cn-0.22"
    if not (path / "am/final.mdl").is_file():
        raise HTTPException(503, "本机中文语音模型未安装")
    return vosk.Model(str(path))


def transcribe_wav(data: bytes) -> str:
    import vosk

    try:
        with wave.open(io.BytesIO(data), "rb") as audio:
            if (audio.getnchannels(), audio.getsampwidth(), audio.getframerate()) != (1, 2, 16000):
                raise HTTPException(422, "需要单声道 16 kHz PCM 录音")
            if audio.getnframes() > 16000 * 180:
                raise HTTPException(413, "单段语音不能超过 3 分钟")
            pcm = audio.readframes(audio.getnframes())
    except (wave.Error, EOFError) as exc:
        raise HTTPException(422, "录音格式无效") from exc
    with _lock:
        recognizer = vosk.KaldiRecognizer(_model(), 16000)
        lines = []
        for i in range(0, len(pcm), 8000):
            if recognizer.AcceptWaveform(pcm[i:i+8000]):
                lines.append(json.loads(recognizer.Result())["text"])
        lines.append(json.loads(recognizer.FinalResult())["text"])
    text = "，".join(line.strip() for line in lines if line.strip())
    text = re.sub(r"(?<=[\u3400-\u9fff]) +(?=[\u3400-\u9fff])", "", text)
    return re.sub(r"^(你好[，, ]*)小住", r"\1小筑", text)
