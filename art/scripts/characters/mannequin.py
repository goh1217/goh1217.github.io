import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent))
from body import *
M.reset(); r = Rig(); arm_ = build_armature(r); t = time.time(); V = human(r, .005); g = float(sys.argv[-1]) if sys.argv[-1].replace('.', '').isdigit() else 0
if g: V = human(r, .005, gaunt=g); V.disp(lambda P: ribs(P, r) * g)
print('sdf', time.time() - t); o = V.mesh('body', pmat('skin', None, color=(.45, .36, .3), rough=.7, vcol=False)); print(tris(o), time.time() - t)
studio(); shots(TMP / 'mann.jpg', turn(.95, 4.2, 3, 0) + [((.9, .95, .9), (.52, .85, .05)), ((-1.0, .95, 1.0), (-.52, .85, .05)), ((.5, 1.7, 1.2), (0, 1.4, 0))])
if not g:
    lo = low(o, 9000, 'mannequin'); px = proxy_weights(V, r, arm_, [b for b in r.names if not b.startswith(('root', 'weapon', 'cloak', 'robe', 'lantern'))]); bind(lo, r, arm_, transfer(px, gverts(lo))); lo.data.materials.clear(); m = bpy.data.materials.new('mann'); m.use_nodes = True; B.principled(m)[0].inputs['Base Color'].default_value = (.5, .42, .36, 1); lo.data.materials.append(m)
    from lib import export as E; E.export([arm_, lo], Path(__file__).resolve().parents[3] / 'art/scripts/characters/mannequin.glb', args=['--no-instance', '--mb', '2.5'], vcol=False)
print('TMP', TMP, time.time() - t)
