"""Photographs the tomato in a virtual studio. See README.md for how to run it.

Usage: python tomato.py shape.json raw.png [size] [samples]
"""

import json
import math
import sys
from pathlib import Path

import bpy  # first: it makes the next few available
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SHAPE = json.loads(Path(sys.argv[1]).read_text())
OUTPUT = str(Path(sys.argv[2]).resolve())
SIZE = int(sys.argv[3]) if len(sys.argv) > 3 else 1240
SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 110

# These have to match src/scene/DialScene.ts.
CAMERA_ELEVATION = math.radians(34)
CAMERA_DISTANCE = 9
CAMERA_FOV = math.radians(27.54)
TOMATO_TURN = math.radians(-24)

DESK = -0.7405
LEAF_COLUMNS = 73  # points across one leaf in tomatoShape.ts
RING = {"top": 360, "stem": 80}  # points around the open rim of each part

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------------------------------------------------------------- shape
def points(part):
    p = part["points"]
    return [(p[i], -p[i + 2], p[i + 1]) for i in range(0, len(p), 3)]


def faces(part):
    f = part["faces"]
    return [tuple(f[i : i + 3]) for i in range(0, len(f), 3)]


def smooth(mesh):
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))


def add_mesh(name, verts, polys, weld=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], polys)
    mesh.validate()
    if weld:
        b = bmesh.new()
        b.from_mesh(mesh)
        bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-4)
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        b.to_mesh(mesh)
        b.free()
    smooth(mesh)
    item = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(item)
    return item


def closed_leaf(part):
    """Adds an underside and two ends, so the leaf is solid."""
    verts, polys, row = points(part), faces(part), LEAF_COLUMNS
    rows = len(verts) // row
    for j in range(rows - 1):
        polys.append((j * row, (j + 1) * row, (j + 1) * row + row - 1, j * row + row - 1))
    polys += [tuple(range(row)), tuple(range((rows - 1) * row, rows * row))]
    return verts, polys


def cast_top():
    """Melts body, leaves and stem into one casting with soft joins."""
    parts = [
        add_mesh(name, points(SHAPE[name]), faces(SHAPE[name]) + [tuple(range(rim))])
        for name, rim in RING.items()
    ]
    parts += [add_mesh("leaf", *closed_leaf(leaf)) for leaf in SHAPE["leaves"]]
    for part in parts:
        part.select_set(True)
    top = parts[0]
    bpy.context.view_layer.objects.active = top
    bpy.ops.object.join()

    remesh = top.modifiers.new("melt", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = 0.0055
    soften = top.modifiers.new("soften", "SMOOTH")
    soften.factor = 0.5
    soften.iterations = 5
    evaluated = top.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = bpy.data.meshes.new_from_object(evaluated)
    top.modifiers.clear()
    top.data = mesh
    smooth(mesh)

    # Mark the leaves, because they get a satin finish instead of brushing.
    trees = [
        BVHTree.FromPolygons(points(part), faces(part))
        for part in [*SHAPE["leaves"], SHAPE["stem"]]
    ]
    amount = np.zeros(len(mesh.vertices))
    for i, vertex in enumerate(mesh.vertices):
        if math.hypot(vertex.co.x, vertex.co.y) < 0.95 and vertex.co.z > 0.1:
            hits = (tree.find_nearest(vertex.co, 0.05)[3] for tree in trees)
            nearest = min(9 if hit is None else hit for hit in hits)
            amount[i] = min(max((0.02 - nearest) / 0.012, 0), 1)
    mesh.attributes.new("leaf", "FLOAT", "POINT").data.foreach_set("value", amount)
    return top


# ------------------------------------------------------------ materials
def material(name, color=None, roughness=0.5, specular=0.5):
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    surface = made.node_tree.nodes["Principled BSDF"]
    if color is not None:
        surface.inputs["Base Color"].default_value = (*color, 1)
    surface.inputs["Roughness"].default_value = roughness
    surface.inputs["Specular IOR Level"].default_value = specular
    return made


def steel():
    """Stainless steel, brushed around the body, with faint smudges."""
    made = material("steel")
    nodes, links = made.node_tree.nodes, made.node_tree.links
    surface = nodes["Principled BSDF"]
    surface.inputs["Metallic"].default_value = 1

    def calc(operation, a, b=None):
        node = nodes.new("ShaderNodeMath")
        node.operation = operation
        for slot, value in enumerate((a, b)):
            if isinstance(value, (int, float)):
                node.inputs[slot].default_value = value
            elif value is not None:
                links.new(value, node.inputs[slot])
        return node.outputs[0]

    def add(a, b):
        return calc("ADD", a, b)

    def times(a, b):
        return calc("MULTIPLY", a, b)

    def noise(vector, scale, detail, roughness=0.5, distortion=0.0):
        node = nodes.new("ShaderNodeTexNoise")
        node.inputs["Scale"].default_value = scale
        node.inputs["Detail"].default_value = detail
        node.inputs["Roughness"].default_value = roughness
        node.inputs["Distortion"].default_value = distortion
        links.new(vector, node.inputs["Vector"])
        return node.outputs[0]

    place = nodes.new("ShaderNodeTexCoord").outputs["Object"]
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(place, split.inputs[0])
    x, y, z = split.outputs
    radius = calc("SQRT", add(times(x, x), times(y, y)))

    def brushing(around, down, detail, roughness):
        """Noise stretched into long lines that run round the body."""
        vector = nodes.new("ShaderNodeCombineXYZ")
        links.new(times(calc("DIVIDE", x, radius), around), vector.inputs[0])
        links.new(times(calc("DIVIDE", y, radius), around), vector.inputs[1])
        links.new(times(calc("SUBTRACT", z, radius), down), vector.inputs[2])
        return noise(vector.outputs[0], 1, detail, roughness)

    lines = add(times(brushing(5, 190, 4, 0.7), 0.75), times(brushing(2.2, 55, 3, 0.6), 0.25))
    satin = noise(place, 150, 3)
    smudges = noise(place, 2.6, 5, distortion=0.6)

    mark = nodes.new("ShaderNodeAttribute")
    mark.attribute_name = "leaf"
    leaf = mark.outputs["Fac"]
    body = calc("SUBTRACT", 1, leaf)

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.22
    bump.inputs["Distance"].default_value = 0.004
    links.new(add(times(lines, body), times(satin, times(leaf, 0.45))), bump.inputs["Height"])
    links.new(bump.outputs[0], surface.inputs["Normal"])

    uneven = times(calc("SUBTRACT", lines, 0.5), 0.22)
    worn = add(times(smudges, 0.12), times(leaf, 0.1))
    links.new(add(add(0.22, uneven), worn), surface.inputs["Roughness"])

    links.new(times(body, 0.72), surface.inputs["Anisotropic"])
    tangent = nodes.new("ShaderNodeTangent")
    tangent.direction_type = "RADIAL"
    tangent.axis = "Z"
    links.new(tangent.outputs[0], surface.inputs["Tangent"])

    tint = nodes.new("ShaderNodeMix")
    tint.data_type = "RGBA"
    links.new(smudges, tint.inputs[0])
    tint.inputs[6].default_value = (0.70, 0.69, 0.675, 1)
    tint.inputs[7].default_value = (0.80, 0.79, 0.775, 1)
    links.new(tint.outputs[2], surface.inputs["Base Color"])
    return made


# --------------------------------------------------------------- studio
def aim(item, target=(0, 0, 0)):
    direction = Vector(target) - item.location
    item.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def lamp(place, width, height, power, color=(1, 1, 1), desk=True, metal=True):
    """A glowing panel. It can light the desk, show up in the metal, or both."""
    light = bpy.data.lights.new("lamp", "AREA")
    light.shape = "RECTANGLE"
    light.size, light.size_y = width, height
    light.energy, light.color = power, color
    item = bpy.data.objects.new("lamp", light)
    scene.collection.objects.link(item)
    item.location = place
    aim(item)
    item.visible_diffuse, item.visible_glossy = desk, metal


def dark_card(place, width, height, black):
    """Reflects as a dark band, which gives the metal its crisp edges."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=place)
    card = bpy.context.object
    card.scale = (width, height, 1)
    aim(card)
    card.data.materials.append(black)
    card.visible_camera = card.visible_shadow = card.visible_diffuse = False


def room():
    """A real room, faint in the metal, so the reflections aren't too perfect."""
    world = bpy.data.worlds.new("room")
    scene.world = world
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    # This picture comes with Blender.
    picture = Path(bpy.utils.resource_path("LOCAL"), "datafiles/studiolights/world/interior.exr")
    turn = nodes.new("ShaderNodeMapping")
    turn.inputs["Rotation"].default_value = (0, 0, math.radians(120))
    links.new(nodes.new("ShaderNodeTexCoord").outputs["Generated"], turn.inputs[0])
    view = nodes.new("ShaderNodeTexEnvironment")
    view.image = bpy.data.images.load(str(picture))
    links.new(turn.outputs[0], view.inputs[0])
    grey = nodes.new("ShaderNodeHueSaturation")
    grey.inputs["Saturation"].default_value = 0.3
    links.new(view.outputs[0], grey.inputs["Color"])
    links.new(grey.outputs[0], nodes["Background"].inputs[0])
    nodes["Background"].inputs[1].default_value = 0.38
    world.cycles_visibility.diffuse = False


metal = steel()
ink = material("ink", (0.018, 0.017, 0.016), roughness=0.55, specular=0.18)
black = material("black", (0.01, 0.01, 0.01))

top = cast_top()
bottom = add_mesh("bottom", points(SHAPE["bottom"]), faces(SHAPE["bottom"]))
arrow = add_mesh("arrow", points(SHAPE["arrow"]), faces(SHAPE["arrow"]), weld=False)
bpy.ops.mesh.primitive_cylinder_add(radius=0.965, depth=0.09, vertices=256)
gap = bpy.context.object
for item, look in ((top, metal), (bottom, metal), (arrow, ink), (gap, black)):
    item.data.materials.clear()
    item.data.materials.append(look)
    item.rotation_euler.z = TOMATO_TURN

bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, DESK))
desk = bpy.context.object
desk.data.materials.append(material("desk", (0.86, 0.86, 0.86)))
desk.is_shadow_catcher = True  # only its shadow ends up in the picture

room()
lamp((-4.6, -0.6, 5.8), 4.2, 4.2, 480, (1, 0.985, 0.965))  # the window, top left
lamp((5.5, -2.5, 2.6), 0.9, 4.5, 70, (0.97, 0.985, 1), desk=False)  # slim strip, right
lamp((0.5, 6, 4.5), 5, 1.6, 90, desk=False)  # lifts the far rim
lamp((0, 0, 9), 13, 13, 900, metal=False)  # daylight all round, softens the shadow
dark_card((3.2, -4.6, 1.2), 1.1, 4, black)
dark_card((-5.6, 2.6, 1.2), 1.6, 4, black)

lens = bpy.data.cameras.new("camera")
camera = bpy.data.objects.new("camera", lens)
scene.collection.objects.link(camera)
scene.camera = camera
camera.location = (
    0,
    -math.cos(CAMERA_ELEVATION) * CAMERA_DISTANCE,
    math.sin(CAMERA_ELEVATION) * CAMERA_DISTANCE,
)
aim(camera, (0, 0, -0.12))
lens.angle = CAMERA_FOV
lens.dof.use_dof = True  # the back goes very slightly soft, like a real lens
lens.dof.focus_distance = CAMERA_DISTANCE - 0.75
lens.dof.aperture_fstop = 1.8

render = scene.render
render.engine = "CYCLES"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.adaptive_threshold = 0.015
scene.cycles.max_bounces = 8
scene.cycles.sample_clamp_indirect = 6
render.film_transparent = True
render.resolution_x = render.resolution_y = SIZE
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = -0.12
render.image_settings.file_format = "PNG"
render.image_settings.color_mode = "RGBA"
render.image_settings.color_depth = "16"
render.filepath = OUTPUT
bpy.ops.render.render(write_still=True)
