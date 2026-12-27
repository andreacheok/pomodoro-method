# The tomato photo

The tomato on the site is a picture, `src/assets/tomato.webp`, taken in a virtual
photo studio with Blender. Only the dial numbers are drawn live on top of it.
You only need this folder to change how the tomato looks.

```
pip install bpy pillow numpy
node --experimental-strip-types photo/exportShape.ts shape.json
python photo/tomato.py shape.json raw.png        # about 6 minutes
python photo/finish.py raw.png src/assets/tomato.webp
```

- `tomatoShape.ts`: body, leaves, stem and arrow.
- `tomato.py`: metal, lights, desk and camera. Add `400 40` after `raw.png` for a quick small test.
- `finish.py`: brightness, and how strong the desk shadow is.

If you move the camera or turn the tomato, change `src/scene/DialScene.ts` to match.
