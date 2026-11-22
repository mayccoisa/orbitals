"""Converte a logo existente para ICO do Windows, sem depender do conversor WASM."""
from pathlib import Path
from PIL import Image

BRAND = Path(__file__).resolve().parents[1] / "renderer" / "fork" / "brand"
with Image.open(BRAND / "constelacao-aurora.png") as logo:
    logo.convert("RGBA").save(
        BRAND / "constelacao-aurora.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
