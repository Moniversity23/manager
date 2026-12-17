# Bake the athlete's shading detail in the skin UV layout with Blender Cycles:
# R = near ambient occlusion (creases: eyelids, nostrils, lips, ears), G = wide occlusion (eye
# sockets, under the chin, neck). Usage: python -I bake_detail.py -- athlete.glb OUTDIR 1024 64
import bpy, sys
src, outdir, size, samples = sys.argv[-4], sys.argv[-3], int(sys.argv[-2]), int(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
body = bpy.data.objects['ath-base']
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o != body: bpy.data.objects.remove(o)
for m in list(body.modifiers): body.modifiers.remove(m)
bpy.context.view_layer.objects.active = body; body.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
skin = None
for o in list(bpy.data.objects):
    if o.type != 'MESH': continue
    used = {o.data.materials[p.material_index].name for p in o.data.polygons} if o.data.polygons else set()
    if used == {'skin'}: skin = o
    elif used & {'hair', 'gloves', 'beard-goatee', 'beard-stubble'} or not used: bpy.data.objects.remove(o)
assert skin
if skin.data.shape_keys: skin.shape_key_clear()
# Pointiness needs a smooth, dense-enough surface: subdivide once (simple) for the bake only.
#sub = skin.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
sc.world = bpy.data.worlds.new('w')
mat = skin.data.materials[skin.data.polygons[0].material_index]
nt = mat.node_tree
def bake(kind, name, dist=None, emit_curv=False):
    print("bake", name, flush=True)
    img = bpy.data.images.new(name, size, size, alpha=False, float_buffer=True)
    node = nt.nodes.new('ShaderNodeTexImage'); node.image = img
    for n in nt.nodes: n.select = False
    node.select = True; nt.nodes.active = node
    if dist: sc.world.light_settings.distance = dist
    links = []
    if emit_curv:
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        old = [l for l in nt.links if l.to_node == out and l.to_socket.name == 'Surface']
        geo = nt.nodes.new('ShaderNodeNewGeometry'); em = nt.nodes.new('ShaderNodeEmission')
        nt.links.new(geo.outputs['Pointiness'], em.inputs['Color']); nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
        bpy.ops.object.bake(type='EMIT', margin=24, use_clear=True)
        nt.nodes.remove(geo); nt.nodes.remove(em)
        for l in old: nt.links.new(l.from_socket, l.to_socket)
    else:
        bpy.ops.object.bake(type='AO', margin=24, use_clear=True)
    nt.nodes.remove(node)
    return img
for o in bpy.data.objects: o.select_set(False)
skin.select_set(True); bpy.context.view_layer.objects.active = skin
imgs = [bake('AO', 'near', 0.035), bake('AO', 'wide', 0.18)]
for img in imgs:
    img.filepath_raw = f'{outdir}/ath-{img.name}.exr'; img.file_format = 'OPEN_EXR'; img.save()
    print('saved', img.filepath_raw)
