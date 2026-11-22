"""Gera os sons originais do Orbitals, sem arquivos de outro aplicativo."""
from pathlib import Path
import math
import struct
import wave

OUTPUT = Path(__file__).resolve().parents[1] / 'renderer' / 'fork' / 'achievements' / 'sounds'
OUTPUT.mkdir(parents=True, exist_ok=True)
RATE = 44100
PACK = {
    'Common': [659.25, 830.61, 987.77],
    'Uncommon': [587.33, 739.99, 880.00, 1174.66],
    'Rare': [523.25, 659.25, 783.99, 1046.50, 1318.51],
    'Ultra-Rare': [440.00, 554.37, 659.25, 880.00, 1108.73, 1318.51],
    'Capstone': [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98, 2093.00]
}

for name, notes in PACK.items():
    duration = 1.45 + len(notes) * .13
    audio = bytearray()
    for frame in range(int(duration * RATE)):
        t = frame / RATE
        left = right = 0.0
        for index, frequency in enumerate(notes):
            age = t - index * .115
            if age < 0:
                continue
            envelope = (1 - math.exp(-age * 100)) * math.exp(-age * 3.7)
            bell = math.sin(math.tau * frequency * age)
            bell += .28 * math.sin(math.tau * frequency * 2.003 * age) * math.exp(-age * 3)
            bell += .08 * math.sin(math.tau * frequency * 3.99 * age) * math.exp(-age * 7)
            value = bell * envelope * .105
            pan = index / max(1, len(notes) - 1)
            left += value * (1 - pan * .3)
            right += value * (.7 + pan * .3)
        audio += struct.pack('<hh', int(max(-1, min(1, left)) * 32767), int(max(-1, min(1, right)) * 32767))
    with wave.open(str(OUTPUT / f'{name}.wav'), 'wb') as target:
        target.setnchannels(2)
        target.setsampwidth(2)
        target.setframerate(RATE)
        target.writeframes(audio)
