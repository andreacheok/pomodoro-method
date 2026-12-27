"""Turns the raw render into the web photo: pip install pillow numpy."""
import sys

import numpy as np
from PIL import Image

source, target = sys.argv[1:3]
picture = np.asarray(Image.open(source).convert("RGBA")).astype(np.float32)
height, width = picture.shape[:2]

# The desk shadow is dark and see-through. Lighten it a little, fade it out
# before the edge of the picture, and add a pinch of noise so it never bands.
alpha = picture[..., 3] / 255
y, x = np.mgrid[0:height, 0:width]
far = np.maximum(abs(x / width - 0.5), abs(y / height - 0.5)) * 2
fade = 1 - np.clip((far - 0.62) / 0.36, 0, 1) ** 1.5
shadow = alpha < 0.985
noise = np.random.default_rng(1).uniform(-0.5, 0.5, alpha.shape) / 255 * 1.5
soft = np.clip(alpha * 0.7 * fade + noise * (alpha > 0.004), 0, 1)
# Blend between the two, so the outline of the tomato keeps its smooth edge.
solid = np.clip((alpha - 0.9) / 0.085, 0, 1)
picture[..., 3] = np.where(shadow, soft * (1 - solid) + alpha * solid, alpha) * 255

# Develop the photo: lift the greys a touch and keep black and white where they are.
tone = picture[..., :3] / 255
picture[..., :3] = np.where(shadow[..., None], tone, tone ** 0.8) * 255

Image.fromarray(np.clip(picture + 0.5, 0, 255).astype(np.uint8), "RGBA").save(
    target, "WEBP", quality=90, method=6
)
