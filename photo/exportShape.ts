/** Writes the tomato's shape to a file that photo/tomato.py can read. */
import { writeFileSync } from 'node:fs'
import type { BufferGeometry } from 'three'
import {
  createArrowGeometry,
  createBottomGeometry,
  createLeafGeometries,
  createStemGeometry,
  createTopGeometry,
} from './tomatoShape.ts'

const flat = (geometry: BufferGeometry) => ({
  points: [...geometry.getAttribute('position').array].map((n) => +n.toFixed(5)),
  faces: [...geometry.index!.array],
})

writeFileSync(
  process.argv[2],
  JSON.stringify({
    top: flat(createTopGeometry()),
    bottom: flat(createBottomGeometry()),
    leaves: createLeafGeometries().map(flat),
    stem: flat(createStemGeometry()),
    arrow: flat(createArrowGeometry()),
  }),
)
