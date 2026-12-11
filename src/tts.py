"""Synthesizes each scene's narration with Kokoro (free TTS, Apache-2.0, runs on the CPU).

Usage: python src/tts.py request.json
The JSON holds modelo (path to the .onnx file), voces (path to voices .bin), voz, velocidad,
idioma, textos and dir. Writes voz_NN.wav for each text and prints the durations as JSON.
"""
import json
import sys
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

pedido = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
kokoro = Kokoro(pedido["modelo"], pedido["voces"])
salida = Path(pedido["dir"])
salida.mkdir(parents=True, exist_ok=True)
duraciones = []
for i, texto in enumerate(pedido["textos"]):
    muestras, sr = kokoro.create(
        texto, voice=pedido["voz"], speed=pedido.get("velocidad", 1.0), lang=pedido.get("idioma", "en-us")
    )
    sf.write(str(salida / f"voz_{i:02d}.wav"), muestras, sr)
    duraciones.append(len(muestras) / sr)
print(json.dumps({"duraciones": duraciones}))
