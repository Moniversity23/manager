# Offline portrait render of one footballer exported from the Player Studio (Export .glb).
#
# Blender is an asset tool here, never a runtime dependency: the game renders every player's card
# from his own 3D model in the browser. This script renders the same model with Cycles (path traced,
# subsurface skin) so the in-game portrait can be compared with a reference, or a hero image made
# for one player. Usage (Blender 4.x or 5.x, or the `bpy` Python module):
#
#   blender -b -P render_portrait.py -- player.glb out.png [size] [samples]
#   python  render_portrait.py player.glb out.png [size] [samples]      (with `pip install bpy`)
#
# The framing matches the game's headshot: crown to the top of the shoulders, the face turned a
# little to the camera's left, a soft key from the left, a cool fill, a rim light, a grey backdrop.
import sys
import math
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
src, out = argv[0], argv[1]
size = int(argv[2]) if len(argv) > 2 else 768
samples = int(argv[3]) if len(argv) > 3 else 96

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
scene = bpy.context.scene

# Stop every animation at its first frame (the Studio file carries his clips).
for ob in scene.objects:
    if ob.animation_data:
        ob.animation_data.action = None

# His head: the 'head' bone when the file has the shared match rig, else the top of the meshes.
meshes = [o for o in scene.objects if o.type == 'MESH']
arm = next((o for o in scene.objects if o.type == 'ARMATURE'), None)
bpy.context.view_layer.update()
pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
top = max(p.z for p in pts)
head = None
if arm and 'head' in arm.pose.bones:
    pb = arm.pose.bones['head']
    head = arm.matrix_world @ pb.head
if head is None:
    head = Vector((sum(p.x for p in pts) / len(pts), sum(p.y for p in pts) / len(pts), top - 0.12))
neck = head - Vector((0, 0, 0.1))
hh = max(0.12, top - neck.z)
yTop, yLow = top + hh * 0.12, neck.z - hh * 0.38
cz, H = (yTop + yLow) / 2, yTop - yLow

# Which way he faces: the nose is the skin point at eye height furthest from the head bone's axis.
# (The Studio export faces +X in Blender; reading it off the mesh keeps any other file right too.)
deps = bpy.context.evaluated_depsgraph_get()
best, face = -1.0, Vector((0, -1, 0))
for o in meshes:
    if 'skin' not in ' '.join((s.material.name.lower() if s.material else '') for s in o.material_slots) and 'skin' not in o.name.lower():
        continue
    ev = o.evaluated_get(deps)
    me = ev.to_mesh()
    for v in me.vertices:
        w = ev.matrix_world @ v.co
        if head.z + 0.02 < w.z < head.z + 0.12:
            h = Vector((w.x - head.x, w.y - head.y, 0))
            if h.length > best and h.length < 0.2:
                best, face = h.length, h.normalized()
    ev.to_mesh_clear()
yaw = -0.3                                              # the camera turns 0.3 rad off his face
d = Vector((face.x * math.cos(yaw) - face.y * math.sin(yaw), face.x * math.sin(yaw) + face.y * math.cos(yaw), 0.03)).normalized()
aim = Vector((head.x, head.y, cz))

cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 85
cam_data.sensor_width = 36
fov = 2 * math.atan(cam_data.sensor_width / 2 / cam_data.lens)
dist = (H / 2) / math.tan(fov / 2)
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
cam.location = aim + d * dist
cam.rotation_euler = (aim - cam.location).to_track_quat('-Z', 'Y').to_euler()
scene.camera = cam

side = d.cross(Vector((0, 0, 1))).normalized()


def light(name, kind, energy, loc, colour, size_m):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = colour
    if kind == 'AREA':
        ld.size = size_m
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (aim - lo.location).to_track_quat('-Z', 'Y').to_euler()
    return lo


light('key', 'AREA', 110, aim + d * 1.6 + side * 1.3 + Vector((0, 0, 1.2)), (1.0, 0.95, 0.88), 1.2)
light('fill', 'AREA', 28, aim + d * 1.8 - side * 1.8 + Vector((0, 0, 0.2)), (0.82, 0.88, 1.0), 1.6)
light('rim', 'AREA', 90, aim - d * 1.4 - side * 0.8 + Vector((0, 0, 1.0)), (1.0, 1.0, 1.0), 0.8)

# A grey studio backdrop behind him, filling the frame.
bpy.ops.mesh.primitive_plane_add(size=6, location=aim - d * 1.0)
back = bpy.context.object
back.rotation_euler = (aim + d - back.location).to_track_quat('Z', 'Y').to_euler()
bm = bpy.data.materials.new('backdrop')
bm.use_nodes = True
bsdf = bm.node_tree.nodes.get('Principled BSDF')
bsdf.inputs['Base Color'].default_value = (0.035, 0.04, 0.045, 1)
bsdf.inputs['Roughness'].default_value = 0.9
back.data.materials.append(bm)

# Skin: subsurface scattering (light passes into skin and back out, warm in the shadows), a little
# sheen; hair: rough, never glossy.
for o in meshes:
    for slot in o.material_slots:
        m = slot.material
        if not m or not m.use_nodes:
            continue
        b = m.node_tree.nodes.get('Principled BSDF')
        if not b:
            continue
        nm = m.name.lower()
        if 'skin' in nm:
            if 'Subsurface Weight' in b.inputs:
                b.inputs['Subsurface Weight'].default_value = 0.22
                b.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.2)
                b.inputs['Subsurface Scale'].default_value = 0.012
            b.inputs['Roughness'].default_value = 0.5
        elif 'hair' in nm or 'beard' in nm or 'dread' in nm:
            b.inputs['Roughness'].default_value = 0.8
            if 'Specular IOR Level' in b.inputs:
                b.inputs['Specular IOR Level'].default_value = 0.25

world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.03, 0.03, 0.035, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4
scene.world = world

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = samples
try:
    scene.cycles.use_denoising = True
except Exception:
    pass
scene.view_settings.view_transform = 'AgX' if 'AgX' in [x.name for x in type(scene.view_settings).bl_rna.properties['view_transform'].enum_items] else 'Filmic'
scene.render.resolution_x = scene.render.resolution_y = size
scene.render.film_transparent = False
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = out
bpy.ops.render.render(write_still=True)
print('rendered', out)
