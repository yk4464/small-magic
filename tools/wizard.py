# Turns the wizard and his recorded moves (mixamo/raw: one figure standing with his arms out, and one file a move)
# into the one file the game loads: mixamo/wizard.glb, with wizard.json saying what is in it.
#   blender -b --factory-startup -P tools/wizard.py -- <raw folder> <out folder> [--all]
# Only the moves the game plays (MOVES in src/wizard.js, the same names as KEEP below) go into the file: every player
# downloads it. --all puts in every move found in the raw folder, for looking through them (tools/wizard-strip.mjs).
# The figure and the moves may ship inside the game but never be passed on as files, so mixamo/ stays out of the
# repository (MISSING_ASSETS.md).
import bpy, sys, os, json
args = sys.argv[sys.argv.index('--') + 1:]
RAW, OUT = args[0], args[1]
ALL = '--all' in args
KEEP = ['standing idle'] + ['standing %s %s' % (g, w) for g in ('walk', 'run') for w in ('forward', 'back', 'left', 'right')] + [
    'standing sprint forward', 'standing jump running', 'standing 1h magic attack 01', 'standing 2h magic attack 01',
    'standing block idle', 'standing react small from front', 'standing react death backward']
FIGURE = 'Ch39_nonPBR.fbx'
MAXPX = 2048
def log(*a): print('WIZ', *a, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30

bpy.ops.import_scene.fbx(filepath=os.path.join(RAW, FIGURE), automatic_bone_orientation=False)
rig = next(o for o in scene.objects if o.type == 'ARMATURE')
meshes = [o for o in scene.objects if o.type == 'MESH']
bpy.context.view_layer.update()
for a in list(bpy.data.actions): bpy.data.actions.remove(a)      # (the figure's own file holds a still pose)
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
top = max((rig.matrix_world @ b.head_local).z for b in rig.data.bones)
log('figure', [(o.name, len(o.data.polygons)) for o in meshes], 'tris', tris, 'bones', len(rig.data.bones), 'scale', tuple(round(s, 4) for s in rig.scale), 'crown', round(top, 3))
log('bones', [b.name for b in rig.data.bones][:8], '...')
log('materials', [(m.name, [n.image.name for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]) for m in bpy.data.materials if m.node_tree])
for im in bpy.data.images:
    if im.size[0] == 0: continue
    log('image', im.name, tuple(im.size), im.file_format, 'packed' if im.packed_file else im.filepath)
    if max(im.size) > MAXPX:
        k = MAXPX / max(im.size); im.scale(int(im.size[0] * k), int(im.size[1] * k)); log('  made', tuple(im.size))

info = {'clips': {}, 'crown': round(top, 3), 'tris': tris}
tracks = []
for f in sorted(os.listdir(RAW), key=str.lower):
    if not f.lower().endswith('.fbx') or f == FIGURE: continue
    if not ALL and f[:-4].lower() not in KEEP: continue
    before, acts = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=os.path.join(RAW, f), automatic_bone_orientation=False)
    act = next(a for a in bpy.data.actions if a not in acts)
    for o in [o for o in bpy.data.objects if o not in before]: bpy.data.objects.remove(o, do_unlink=True)
    key = f[:-4].lower()
    act.name = key
    info['clips'][key] = {'frames': int(act.frame_range[1] - act.frame_range[0]), 'seconds': round((act.frame_range[1] - act.frame_range[0]) / 30, 3)}
    tracks.append((key, act))
log('clips', len(tracks))
missing = [k for k in KEEP if k not in info['clips']]
if missing: log('MISSING moves the game plays:', missing)

rig.animation_data_create()
rig.animation_data.action = None
for key, act in tracks:
    t = rig.animation_data.nla_tracks.new(); t.name = key
    st = t.strips.new(key, int(act.frame_range[0]), act)
    if hasattr(st, 'action_slot') and act.slots: st.action_slot = act.slots[0]
    t.mute = True

os.makedirs(OUT, exist_ok=True)
for o in scene.objects: o.select_set(o.type in ('MESH', 'ARMATURE'))
path = os.path.join(OUT, 'wizard.glb')
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                          export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True,
                          export_skins=True, export_all_influences=False, export_image_format='WEBP', export_image_quality=88,
                          export_cameras=False, export_lights=False)
json.dump(info, open(os.path.join(OUT, 'wizard.json'), 'w'), indent=1)
log('wrote', path, round(os.path.getsize(path) / 1048576, 1), 'MB')
