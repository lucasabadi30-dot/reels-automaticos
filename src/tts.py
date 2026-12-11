"""Sintetiza una lista de textos con Piper (TTS libre, corre local) y escribe un WAV por texto.

Uso: python src/tts.py pedido.json   (el JSON trae modelo, lengthScale, textos y dir)
Imprime un JSON con la duración de cada WAV.
"""
import json
import sys
import wave
from pathlib import Path

from piper_tts import PiperVoice, SynthesisConfig

pedido = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
voz = PiperVoice.load(pedido["modelo"])
config = SynthesisConfig(length_scale=pedido.get("lengthScale", 1.0))
salida = Path(pedido["dir"])
salida.mkdir(parents=True, exist_ok=True)
duraciones = []
for i, texto in enumerate(pedido["textos"]):
    archivo = salida / f"voz_{i:02d}.wav"
    with wave.open(str(archivo), "wb") as wav:
        voz.synthesize_wav(texto, wav, syn_config=config)
    with wave.open(str(archivo), "rb") as wav:
        duraciones.append(wav.getnframes() / wav.getframerate())
print(json.dumps({"duraciones": duraciones}))
