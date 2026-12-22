"""Re-run bake + export from the checkpoint: sh run.sh post <name> [size]"""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent))
from garments import *
a = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.open_mainfile(filepath=str(TMP / f'{a[0]}_pre.blend'))
bake_stage(**(dict(size=int(a[1])) if len(a) > 1 else {}))
