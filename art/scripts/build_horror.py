"""Original Hollowbrook assets. Run: blender --background --python art/scripts/build_horror.py
All geometry/materials are generated here; no external asset downloads are used.
"""
import bpy
import math
import random
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
random.seed(1217)
bpy.context.preferences.filepaths.save_version = 0
bpy.context.preferences.filepaths.file_preview_type = 'NONE'

def reset():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

def mat(name, color, glow=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = .88
    if glow:
        p.inputs['Emission Color'].default_value = (*color, 1)
        p.inputs['Emission Strength'].default_value = glow
    return m

def cube(name, pos, scale, material, rotation=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    o.rotation_euler.z = rotation
    o.data.materials.append(material)
    return o

def ico(name, pos, scale, material, subdivisions=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=1, location=pos)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    o.data.materials.append(material)
    return o

def beam(name, a, b, radius, material, end_radius=None):
    from mathutils import Vector
    a, b = Vector(a), Vector(b)
    d = b-a
    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=radius,
        radius2=end_radius if end_radius is not None else radius*.7,
        depth=d.length, location=(a+b)/2)
    o = bpy.context.object
    o.name = name
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    o.data.materials.append(material)
    return o

def roof(name, x, y, z, w, d, h, material):
    vertices = [(-w/2,-d/2,0),(w/2,-d/2,0),(w/2,d/2,0),(-w/2,d/2,0),
                (0,-d/2,h),(0,d/2,h)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], [(0,1,4),(2,3,5),(0,4,5,3),(1,2,5,4),(0,3,2,1)])
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = (x,y,z)

def save(name, folder):
    out = ROOT / 'public/models' / folder / f'{name}.glb'
    out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/blender'/f'{name}.blend'))
    # Keep individual editable objects in .blend, but batch the static world by
    # material for browser rendering. The character keeps named movable limbs.
    if folder == 'environment':
        batches = {}
        for obj in list(bpy.context.scene.objects):
            if obj.type == 'MESH':
                batches.setdefault(obj.data.materials[0].name, []).append(obj)
        for material_name, objects in batches.items():
            bpy.ops.object.select_all(action='DESELECT')
            for obj in objects:
                obj.select_set(True)
            bpy.context.view_layer.objects.active = objects[0]
            bpy.ops.object.join()
            bpy.context.object.name = material_name + ' batch'
    bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB',
        export_yup=True, export_animations=False, export_cameras=False, export_lights=False)
    print(f'ASSET_WRITTEN {out} ({out.stat().st_size} bytes)')

reset()
earth = mat('Mossy earth', (.12,.18,.16))
stone = mat('Weathered limestone', (.28,.34,.34))
path = mat('Old flagstones', (.36,.40,.38))
wall = mat('Desaturated plaster', (.30,.32,.28))
wood = mat('Charred oak', (.12,.095,.08))
slate = mat('Midnight slate', (.10,.14,.19))
iron = mat('Wrought iron', (.065,.09,.10))
amber = mat('Candle glass', (1,.49,.16), 2)
teal = mat('Spectral glass', (.16,.73,.66), 1.6)
colliders = []

# Blender XY is the floor; export_yup converts this into the game's XZ floor.
def blocker(x,y,w,d):
    colliders.append({'x':x,'z':-y,'w':w,'d':d})

cube('Courtyard foundation',(0,0,-.22),(44,44,.4),earth)
for i in range(18):
    for j in range(3):
        cube('Processional flagstone',((j-1)*1.1+random.uniform(-.08,.08),-18+i*1.65,.015),
            (1.02,1.5,.07),path,random.uniform(-.04,.04))
for side in [-1,1]:
    for i in range(10):
        cube('Garden path',(side*(2+i*1.25),1,.01),(1.16,2.1,.06),path,random.uniform(-.05,.05))

# Manor is a landmark facade; the explorable area is its open courtyard.
cube('Manor main hall',(0,14,3.5),(13,7,7),wall)
blocker(0,14,13,7)
roof('Steep main roof',0,14,7,14.2,8,4.2,slate)
for x in [-6.7,6.7]:
    cube('Manor tower',(x,13.7,5),(3.5,6,10),stone)
    blocker(x,13.7,3.5,6)
    roof('Tower pointed roof',x,13.7,10,4.5,7,4,slate)
    for z in [3,6.5,9]:
        cube('Tower candle window',(x,10.66,z),(1.1,.05,1.65),amber)
        cube('Tower window mullion',(x,10.6,z),(.09,.08,1.8),iron)
for x in [-4,0,4]:
    for z in [3,5.8]:
        cube('Hall window frame',(x,10.46,z),(1.55,.15,1.9),wood)
        cube('Hall spectral window',(x,10.35,z),(1.28,.06,1.62),teal)
        cube('Hall mullion',(x,10.29,z),(.12,.1,1.8),iron)
for x in [-6,-2,2,6]:
    cube('Facade timber',(x,10.38,3.6),(.18,.18,7.2),wood)
cube('Facade horizontal timber',(0,10.36,4.4),(13,.2,.18),wood)
cube('Sealed manor door',(0,10.25,1.45),(2.2,.3,2.9),wood)
cube('Door ward',(0,10.06,1.7),(.16,.08,1.4),teal)
cube('Door ward cross',(0,10.05,1.7),(1,.08,.12),teal)
for x in [-4,4]:
    # Weathered boarded windows, porch supports, and chimneys add silhouette.
    for z in [2.8,3.3]:
        cube('Window board',(x,10.20,z),(1.8,.13,.17),wood,.12 if x<0 else -.1)
    beam('Porch column',(x,8.9,0),(x,8.9,3.4),.16,stone)
    blocker(x,8.9,.4,.4)
cube('Porch lintel',(0,8.9,3.5),(8.6,.5,.35),stone)
for x,y in [(-3,15),(4,16)]:
    cube('Tall chimney',(x,y,10),(1.1,1.1,4),stone)
    cube('Chimney cap',(x,y,12),(1.4,1.4,.3),slate)

# Perimeter: broken low stonework, iron fencing and gate pillars.
for side in [-1,1]:
    cube('Boundary wall',(side*21,0,.8),(1,44,1.6),stone)
    for y in range(-20,22,3):
        cube('Boundary cap',(side*21,y,1.7),(1.25,1.1,.25),stone)
        beam('Fence spear',(side*21,y,1.8),(side*21,y,3.3),.055,iron,.005)
    cube('Gate pillar',(side*3.2,-19,2),(1.1,1.1,4),stone)
    ico('Gate pillar lamp',(side*3.2,-19,4.25),(.25,.25,.4),amber)

# Deterministic crooked trees, with simple matching collision trunks.
for i, (x,y) in enumerate([(-17,-14),(17,-14),(-17,-5),(17,-4),(-18,6),(18,6),(-13,17),(13,18)]):
    h = random.uniform(4.5,6)
    a=(x,y,0); b=(x+.4,y+.2,h*.55); c=(x-.3,y+.4,h)
    beam('Crooked tree trunk',a,b,.48,wood,.29)
    beam('Crooked tree crown',b,c,.29,wood,.06)
    for direction in [-1,1]:
        p=(x+direction*1.6,y+.2,h*.75)
        q=(x+direction*2.3,y+.5,h*.95)
        beam('Bare branch',b,p,.16,wood,.08)
        beam('Bare twig',p,q,.08,wood,.015)
        beam('Fork twig',p,(p[0]-.3,p[1]+.8,p[2]+1),.055,wood,.01)
    blocker(x,y,1.1,1.1)

for x,y in [(-11,4),(-14,6),(-10,7),(11,4),(14,6),(10,7)]:
    cube('Grave base',(x,y,.1),(1.4,2.1,.2),stone)
    cube('Headstone',(x,y+.7,.7),(.9,.3,1.25),stone,random.uniform(-.08,.08))
    ico('Headstone crown',(x,y+.7,1.28),(.46,.17,.36),stone)
    cube('Grave inscription',(x,y+.52,.85),(.4,.02,.07),iron)
    blocker(x,y+.7,1,.4)

for x,y in [(-5,-12),(5,-6),(-5,1),(5,7)]:
    beam('Lantern post',(x,y,0),(x,y,2.8),.08,iron)
    cube('Lantern cage',(x,y,2.65),(.5,.5,.75),iron)
    cube('Lantern flame',(x,y-.26,2.65),(.32,.03,.52),amber)
    roof('Lantern cap',x,y,3.03,.7,.7,.3,iron)
    blocker(x,y,.6,.6)

for x,y in [(-10,-7),(10,-7),(-12,1)]:
    cube('Ritual plinth',(x,y,.4),(1.5,1.5,.8),stone)
    cube('Ritual plinth cap',(x,y,.86),(1.75,1.75,.15),path)
    blocker(x,y,1.8,1.8)
cube('Archive lectern',(0,7,.65),(1.5,1,.9),wood)
cube('Archive stone tablet',(0,7,1.17),(1.65,1.05,.16),stone)
blocker(0,7,1.8,1.2)
for i in range(32):
    x,y=random.uniform(-20,20),random.uniform(-17,10)
    if abs(x)<5 or (abs(y-1)<2): continue
    ico('Moss stone',(x,y,.18),(random.uniform(.3,.7),.4,.3),stone)
save('hollowbrook-courtyard','environment')
(ROOT/'src/config/horror-colliders.json').write_text(json.dumps(colliders,indent=2)+'\n')

reset()
skin=mat('Warm skin',(.62,.36,.23))
coat=mat('Petrol blue coat',(.085,.24,.27))
leather=mat('Aged leather',(.23,.12,.075))
hair=mat('Dark hair',(.045,.028,.025))
cloth=mat('Oatmeal scarf',(.72,.64,.44))
metal=mat('Brass fittings',(.65,.43,.15))
glow=mat('Wayfarer lantern',(.9,.55,.19),2)

# Front faces Blender -Y, which becomes +Z in the browser.
cube('Coat torso',(0,0,1.12),(.66,.38,.65),coat)
cube('Coat hem',(0,0,.83),(.73,.43,.25),coat)
cube('Belt',(0,-.01,.96),(.7,.42,.09),leather)
cube('Buckle',(0,-.23,.96),(.13,.04,.12),metal)
ico('Head',(0,0,1.72),(.28,.25,.32),skin,2)
ico('Hair cap',(0,.035,1.91),(.29,.25,.19),hair,1)
cube('Hair fringe',(0,-.21,1.88),(.48,.1,.14),hair)
for x in [-.10,.10]:
    cube('Eye',(x,-.235,1.73),(.045,.025,.045),hair)
cube('Scarf',(0,0,1.46),(.43,.47,.12),cloth)
cube('Scarf tail',(.17,-.25,1.27),(.17,.06,.36),cloth)
cube('Satchel',(.37,.04,1.03),(.22,.4,.31),leather)
cube('Backpack',(0,.28,1.19),(.44,.25,.46),leather)

def limb(name, pivot, parts):
    obj=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(obj)
    obj.location=pivot
    for child,relative in parts:
        child.parent=obj
        child.location=relative
    return obj

for side, x in [('L',-.43),('R',.43)]:
    limb('arm'+side,(x,0,1.4),[
        (cube('Coat sleeve',(0,0,0),(.23,.29,.48),coat),(0,0,-.22)),
        (cube('Gloved hand',(0,0,0),(.20,.24,.18),leather),(0,0,-.51))])
for side,x in [('L',-.18),('R',.18)]:
    limb('leg'+side,(x,0,.79),[
        (cube('Trousers',(0,0,0),(.25,.28,.43),hair),(0,0,-.20)),
        (cube('Boot',(0,0,0),(.28,.40,.28),leather),(0,-.06,-.65))])
beam('Lantern handle',(.43,-.03,.86),(.43,-.03,.67),.025,metal)
cube('Hand lantern frame',(.43,-.03,.52),(.24,.23,.32),metal)
cube('Hand lantern light',(.43,-.155,.52),(.16,.025,.2),glow)
save('wayfarer','characters')
