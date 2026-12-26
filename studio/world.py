"""One long camera move through the blue kitchen: off the shelf, out of the fridge, down its seam, back to see every leak,
then across to the window to seal one. The site plays it as you scroll. The film cuts it up.
    blender -b --factory-startup -P studio/world.py -- <out folder> [shape=wide|tall|film] [frames=160] [samples=48] [scale=100]
        [at=0,.5,1]        only these moments
        [times=file.json]  a list of moments, one for each picture, with motion blur. A moment can be [when, beat], and then everything red moves to the music
        [first=0] [last=N] [step=1] part of the pictures, to share the work out
        [resume=1]         skip the ones already on disk
Also writes track.json: where the leaks are in each picture, for the labels."""
import bpy, sys, math, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parts
from parts import *
from bpy_extras.object_utils import world_to_camera_view

args = sys.argv[sys.argv.index("--") + 1:]
OUT = os.path.abspath(args[0]); opt = dict(a.split("=") for a in args[1:])
SHAPE, SAMPLES, SCALE = opt.get("shape", "wide"), int(opt.get("samples", 48)), int(opt.get("scale", 100))
W, H = {"wide": (1000, 1080), "tall": (640, 1386), "film": (1920, 1080)}[SHAPE]
if "times" in opt: TIMES = json.load(open(opt["times"]))
elif "at" in opt: TIMES = [float(v) for v in opt["at"].split(",")]
else: n = int(opt.get("frames", 160)); TIMES = [i / (n - 1) for i in range(n)]
BLUR = "times" in opt; BEATS = [t[1] if isinstance(t, list) else 0. for t in TIMES]; TIMES = [t[0] if isinstance(t, list) else t for t in TIMES]
os.makedirs(OUT, exist_ok=True)

clamp = lambda v, a=0., b=1.: max(a, min(b, v))
def rise(v, a, b): t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t)

# The kitchen: a fridge standing free, a window to its right and a door to its left, all in one wall.
WALL_Y = .78
WINDOW, DOOR = Vector((2.35, WALL_Y - .06, 0)), Vector((-2.45, WALL_Y - .06, 0))
def place(build, thing, by):
    parts.size(thing); old = set(bpy.data.objects); build()
    for o in set(bpy.data.objects) - old:
        if o.parent is None: o.location += by
place(fridge, "fridge", Vector()); place(window, "window", WINDOW); place(door, "door", DOOR)

def wall(x0, x1, z0, z1): box("wall", x0, x1, WALL_Y, WALL_Y + .2, z0, z1, WALL)
d0, d1, w0, w1 = DOOR.x - .47, DOOR.x + .47, WINDOW.x - .52, WINDOW.x + .52
wall(-9, d0, -.1, 7); wall(d0, d1, 2.082, 7); wall(d1, w0, -.1, 7); wall(w0, w1, 2.07, 7); wall(w0, w1, -.1, .83); wall(w1, 9, -.1, 7)
for a, b in ((-9, d0 - .095), (d1 + .095, 9)):
    box("skirting", a, b, WALL_Y - .022, WALL_Y, 0, .16, TRIM, .010); box("bead", a, b, WALL_Y - .030, WALL_Y, 0, .035, TRIM, .010)
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, -8, 0)); bpy.context.object.data.materials.append(FLOOR)

def radiator(x, wide_=.62, high_=.62):
    n = 9; y = WALL_Y - .115
    for k in range(n):
        cx = x - wide_ / 2 + (k + .5) * wide_ / n
        for dy in (-.030, .030): rounded("fin", cx - .025, cx + .025, y + dy - .022, y + dy + .022, .11, .11 + high_, ENAMEL, .024, .014)
        rounded("finger", cx - .012, cx + .012, y - .05, y + .05, .11 + high_ - .075, .11 + high_ - .02, ENAMEL, .011, .006); rounded("finger", cx - .012, cx + .012, y - .05, y + .05, .15, .205, ENAMEL, .011, .006)
    for dx in (-wide_ / 2 + .035, wide_ / 2 - .035): rounded("foot", x + dx - .02, x + dx + .02, y - .04, y + .04, 0, .13, ENAMEL, .012, .006)
    bar("pipe", [(x + wide_ / 2 - .01, y, .18), (x + wide_ / 2 + .06, y, .18), (x + wide_ / 2 + .075, y, .16), (x + wide_ / 2 + .075, y, -.02)], .012, ENAMEL); turned("tap", [(0, .055), (.020, .055), (.024, .045), (.024, .010), (.016, 0), (0, 0)], (x + wide_ / 2 + .066, y - .012, .18), CHROME).rotation_euler = (math.pi / 2, 0, 0)
def thermometer(x, z, r_=.125):
    y = WALL_Y; ring = turned("ring", [(0, 0), (r_, 0), (r_ + .012, .012), (r_ + .010, .030), (r_ - .002, .036), (r_ - .010, .026), (r_ - .012, .012), (0, .012)], (x, y, z), CHROME, steps=96); ring.rotation_euler = (math.pi / 2, 0, 0)
    face = turned("face", [(0, .0125), (r_ - .010, .0125)], (x, y, z), PAPER, steps=96); face.rotation_euler = (math.pi / 2, 0, 0)
    for k in range(31):
        a = math.radians(-130 + 260 * k / 30); long = .022 if k % 5 == 0 else .011; t = box("tick", -.0011, .0011, -.0004, .0004, -long / 2, long / 2, TRIM); at = r_ - .020 - long / 2; t.location = (x + at * math.sin(a), y - .0135, z + at * math.cos(a)); t.rotation_euler = (0, a, 0)
    a = math.radians(-58); n = box("needle", -.0022, .0022, -.0008, .0008, -.02, .078, TRIM, .0005); n.location = (x, y - .017, z); n.rotation_euler = (0, a, 0); turned("hub", [(0, .024), (.007, .023), (.008, .012), (0, .012)], (x, y, z), CHROME).rotation_euler = (math.pi / 2, 0, 0)
radiator(1.18); thermometer(1.10, 1.46)

HOT = paint("hot", (1, .055, .004), .5, glow=1.5)
ray_mesh = turned("ray", [(0, 0), (.0017, 0), (.0014, .55), (.0007, 1), (0, 1)], (0, 0, -9), HOT, steps=10).data
dot_mesh = turned("dot", [(0, -.5), (.0030, -.5), (.0030, .5), (0, .5)], (0, 0, -9), HOT, steps=12).data

# Round the fridge door, clockwise from its top left corner: where, and which way is out.
X0, X1, Z0, Z1, R = -.30, .30, .17, 1.27, .055
ARC = math.pi / 2 * R
LEGS = [("line", (X0 + R, Z1), (1, 0), X1 - X0 - 2 * R), ("arc", (X1 - R, Z1 - R), 0, ARC), ("line", (X1, Z1 - R), (0, -1), Z1 - Z0 - 2 * R), ("arc", (X1 - R, Z0 + R), 90, ARC),
        ("line", (X1 - R, Z0), (-1, 0), X1 - X0 - 2 * R), ("arc", (X0 + R, Z0 + R), 180, ARC), ("line", (X0, Z0 + R), (0, 1), Z1 - Z0 - 2 * R), ("arc", (X0 + R, Z1 - R), 270, ARC)]
ROUND = sum(l[3] for l in LEGS)
def seam(s):
    """(x, z, how far the outward direction has turned from straight up, in degrees)"""
    s %= ROUND; turn = 0
    for kind, at, way, long in LEGS:
        if s <= long:
            if kind == "line": return at[0] + way[0] * s, at[1] + way[1] * s, turn
            a = math.radians(way + 90 * s / long); return at[0] + R * math.sin(a), at[1] + R * math.cos(a), math.degrees(a)
        s -= long
        if kind == "arc": turn += 90
    return X0 + R, Z1, 0
TOP, SIDE = X1 - X0 - 2 * R, Z1 - Z0 - 2 * R
# The three leaks of the fridge on the home page, in metres round the seam.
corner_from = TOP + ARC + (Z1 - R - (Z1 - .92)); corner_to = TOP + ARC + SIDE + ARC + (.17 - R)
left_from = 2 * TOP + 3 * ARC + SIDE + (.58 - R); LEAKS = [(corner_from, corner_to, 1.), (left_from, left_from + .12, .58)]
uneven = lambda i: .62 + .38 * (abs(math.sin(i * 12.9898) * 43758.5453) % 1)

def link(name, mesh, at, turn_deg, lean=0):
    o = bpy.data.objects.new(name, mesh); scene.collection.objects.link(o); o.location = at; o.rotation_euler = (0, math.radians(turn_deg + lean), 0); return o
rays = []       # (ray, dot, where along the seam, full length)
i = 0
for a, b, big in LEAKS:
    n = int((b - a) / .0118)
    for k in range(n):
        s = a + (k + .5) * (b - a) / n; x, z, t = seam(s); near = min(k + .5, n - k - .5) / 3.5
        full = .168 * big * uneven(i) * clamp(.35 + .65 * near); out = Vector((math.sin(math.radians(t)), 0, math.cos(math.radians(t))))
        rays.append((link("ray", ray_mesh, Vector((x, .020, z)) + out * .010, t, (uneven(i * 7 + 3) - .8) * 22), link("dot", dot_mesh, Vector((x, .022, z)) + out * .002, t + 90), s, full)); i += 1
panes = []      # the same for the window, by height
for k in range(66):
    z = 1.00 + k * .0135; near = min(k + .5, 66 - k - .5) / 4
    panes.append((link("ray", ray_mesh, WINDOW + Vector((.511, -.031, z)), 90, (uneven(k * 5 + 1) - .8) * 22), link("dot", dot_mesh, WINDOW + Vector((.506, -.020, z)), 0), z, .150 * uneven(k + 50) * clamp(.3 + .7 * near)))

def glow(at, turn_deg, long, name):
    """The light those rays would throw on the paint."""
    l = bpy.data.lights.new(name, "AREA"); l.shape = "RECTANGLE"; l.size = long; l.size_y = .012; l.color = (1, .10, .02); l.energy = 0
    o = bpy.data.objects.new(name, l); scene.collection.objects.link(o); o.location = at; o.rotation_euler = (math.radians(180), math.radians(turn_deg), 0); return l
def seam_light(s0, s1, name): x, z, t = seam((s0 + s1) / 2); out = Vector((math.sin(math.radians(t)), 0, math.cos(math.radians(t)))); return Vector((x, -.050, z)) + out * .055
corner_light = bpy.data.lights.new("corner", "POINT"); corner_light.color = (1, .10, .02); corner_light.shadow_soft_size = .05; co_ = bpy.data.objects.new("corner", corner_light); scene.collection.objects.link(co_); co_.location = seam_light(*LEAKS[0][:2], "c")
left_light = bpy.data.lights.new("left", "POINT"); left_light.color = (1, .10, .02); left_light.shadow_soft_size = .05; lo_ = bpy.data.objects.new("left", left_light); scene.collection.objects.link(lo_); lo_.location = seam_light(*LEAKS[1][:2], "l")
pane_light = bpy.data.lights.new("pane", "AREA"); pane_light.shape = "RECTANGLE"; pane_light.size = .05; pane_light.size_y = .8; pane_light.color = (1, .10, .02); po_ = bpy.data.objects.new("pane", pane_light); scene.collection.objects.link(po_); po_.location = WINDOW + Vector((.60, -.16, 1.44)); po_.rotation_euler = (math.pi / 2, 0, 0)

def listener():
    """The phone that goes round. Its screen is dark until it hears something."""
    e = bpy.data.objects.new("listener", None); scene.collection.objects.link(e)
    b = rounded("body2", -.037, .037, -.004, .004, 0, .155, BLACK, .0095, .0016); m = paint("listening", (.004, .010, .035), .30, glow=.01); m.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1, .055, .004, 1)
    s = rounded("glass2", -.0345, .0345, -.0046, -.0036, .0025, .1525, m, .0075, .0001); bars = []
    for i, h in enumerate((.35, .7, 1, .7, .35)):
        t = box("bar", -.0032, .0032, -.0003, .0003, -.5, .5, paint("bar", (1, .95, .90), .4, glow=1.2)); t.location = ((i - 2) * .0125, -.0050, .0775); t.parent = e; bars.append((t, h))
    for o in (b, s): o.parent = e
    return e, m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"], bars
walker, lit, bars = listener()

# A roll of foam that runs down the window frame and leaves its strip behind.
FOAM = paint("foam", (.80, .79, .74), .95, bump=.5, scale=420); ROLL = .046
c = bpy.data.curves.new("roll", "CURVE"); c.dimensions = "3D"; c.extrude = .009; c.bevel_depth = .0004; sp = c.splines.new("POLY"); sp.points.add(700)
for i, q in enumerate(sp.points): a = i / 700 * 2 * math.pi * 8; r = .016 + (ROLL - .016) * i / 700; q.co = (r * math.cos(a), 0, r * math.sin(a), 1)
roll = bpy.data.objects.new("roll", c); scene.collection.objects.link(roll); c.materials.append(FOAM); so = roll.modifiers.new("s", "SOLIDIFY"); so.thickness = .0028
STRIP_TOP, STRIP_LOW, STEP = 2.045, .90, .02
strip = []
for k in range(int((STRIP_TOP - STRIP_LOW) / STEP) + 1):
    z = STRIP_TOP - k * STEP; o = box("strip", -.009, .009, -.008, .008, -STEP / 2, STEP / 2, FOAM); o.location = WINDOW + Vector((.4975, -.006, z - STEP / 2)); strip.append((o, z))

def lamp(at, to, energy, size, color=(1, 1, 1), sy=None):
    l = bpy.data.lights.new("l", "AREA"); l.energy = energy; l.size = size; l.color = color
    if sy: l.shape = "RECTANGLE"; l.size_y = sy
    o = bpy.data.objects.new("l", l); scene.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler(); return l, energy
def rig(by, mid, k, key):
    v = lambda *a: Vector(a) + by
    return [lamp(v(-2.6 * k, -2.4 * k, mid + 1.9 * k), v(0, .1, mid - .1), key * k * k, .8 * k, (1, .95, .88)), lamp(v(3.2 * k, -3.2 * k, mid + .8 * k), v(0, 0, mid), 34 * k * k, 2.2 * k, (.70, .82, 1)), lamp(v(-.9 * k, -4.6 * k, mid + .2), v(-.2, 0, mid), 16 * k * k, .35 * k, (1, 1, 1), 3 * k)]
by_fridge, by_window = rig(Vector(), .72, 1., 175), rig(WINDOW, 1.45, 1.09, 120)
w = bpy.data.worlds.new("w"); scene.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.35, .48, .95, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .28

# The move. When, from where, looking at what, how wide a view (sideways, in degrees, for the site's two shapes), what is sharp, and the lens.
MOVE = [
    (.00, (-.17, -.98, 1.000), (.030, .16, .890), 20, 13.5, (0, .155, .88), 2.0),
    (.09, (-.14, -1.12, .990), (.022, .16, .884), 21, 14.0, (0, .155, .88), 2.2),
    (.245, (-.06, -2.75, .900), (0, .00, .735), 27, 19.0, (0, 0, .72), 6.),
    (.345, (.70, -1.22, 1.090), (.325, .02, 1.005), 25, 16.5, (.33, 0, 1.0), 3.2),
    (.455, (.74, -1.14, .640), (.330, .02, .590), 25, 16.5, (.33, 0, .6), 3.2),
    (.55, (.66, -1.10, .330), (.255, .02, .225), 27, 18.5, (.28, 0, .22), 3.2),
    (.70, (0, -3.10, .800), (0, .00, .690), 27, 20.5, (0, 0, .72), 7.),
    (.835, (2.35, -1.95, 1.480), (2.37, .72, 1.430), 33, 26.0, (2.35, .72, 1.43), 7.),
    (.93, (2.60, -.98, 1.520), (2.790, .70, 1.430), 30, 19.5, (2.86, .69, 1.4), 4.),
    (1.0, (2.55, -1.16, 1.440), (2.735, .70, 1.330), 31, 21.5, (2.86, .69, 1.3), 5.),
]
def along(u, pick):
    """Through every point of the move without a jolt."""
    pts = [pick(m) for m in MOVE]; ts = [m[0] for m in MOVE]; k = max(0, min(len(ts) - 2, next((i for i in range(len(ts) - 1) if u <= ts[i + 1]), len(ts) - 2)))
    def slope(i):
        if i in (0, len(ts) - 1): return Vector(pts[0]) * 0
        a, b = (Vector(pts[i]) - Vector(pts[i - 1])) / (ts[i] - ts[i - 1]), (Vector(pts[i + 1]) - Vector(pts[i])) / (ts[i + 1] - ts[i])
        return Vector([0 if p * q <= 0 else 2 * p * q / (p + q) for p, q in zip(a, b)])
    h = ts[k + 1] - ts[k]; t = (u - ts[k]) / h; a, b = Vector(pts[k]), Vector(pts[k + 1])
    return a * (2 * t ** 3 - 3 * t * t + 1) + slope(k) * h * (t ** 3 - 2 * t * t + t) + b * (3 * t * t - 2 * t ** 3) + slope(k + 1) * h * (t ** 3 - t * t)

cam = bpy.data.cameras.new("c"); eye = bpy.data.objects.new("c", cam); scene.collection.objects.link(eye); scene.camera = eye; cam.sensor_fit = "HORIZONTAL"; cam.clip_end = 100; cam.dof.use_dof = True; cam.clip_start = .02
hinge = bpy.data.objects["hinge"]; insides = [o.data for o in bpy.data.objects if o.name.startswith("inside")]; inside_full = [l.energy for l in insides]

frame, last = 1, {}
def key(thing, path, value, index=-1):
    """Sets it, and remembers it for this picture if it moved."""
    v = tuple(value) if hasattr(value, "__len__") else value
    if last.get((id(thing), path)) == v: return
    if (id(thing), path) in last and frame > 1: thing.keyframe_insert(path, frame=frame - 1)
    setattr(thing, path, value); last[(id(thing), path)] = v; thing.keyframe_insert(path, frame=frame)

def walk(u):
    """How far round the seam the phone is, in metres."""
    a, b, c = TOP + ARC + .06, corner_to + .05, 2 * TOP + 3 * ARC + 2 * SIDE + .1
    return a + (b - a) * (rise(u, .335, .575) * .55 + clamp((u - .335) / .24) * .45) + (c - b) * rise(u, .575, .715)

inner_waves = [o for o in bpy.data.objects if o.name.startswith("wave")]
def pose(u, beat=0.):
    for i, o in enumerate(inner_waves): key(o, "scale", (1, 1, 1 + beat * (.55 - .11 * abs(i % 5 - 2)) - .10 * (beat > 0)))
    shut = clamp((u - .105) / .125); open_ = 1 - (.35 * shut + .65 * shut ** 2.4); key(hinge, "rotation_euler", (0, 0, open_ * math.radians(118)))
    for l, full in zip(insides, inside_full): key(l, "energy", full * rise(open_, .01, .09))
    m = rise(u, .715, .82)
    for l, full in by_fridge: key(l, "energy", full * (1 - m))
    for l, full in by_window: key(l, "energy", full * m)
    s = walk(u); x, z, t = seam(s); out = Vector((math.sin(math.radians(t)), 0, math.cos(math.radians(t))))
    lift = (1 - rise(u, .285, .345)) * .30 if SHAPE != "film" else (1 - rise(u, .245, .345)) * 1.7; lift += rise(u, .73, .77) * 1.2; key(walker, "location", Vector((x, .030, z)) + out * (.004 + lift)); key(walker, "rotation_euler", (0, math.radians(t), 0)); [key(o, "hide_render", u < (.245 if SHAPE == "film" else .272) or u > .775) for o in walker.children]
    loud = max(rise(s, a - .035, a + .02) * (1 - rise(s, b - .02, b + .035)) * (.45 + .55 * big) for a, b, big in LEAKS) if lift < .02 else 0
    if lit.default_value != .95 * loud: lit.default_value = .95 * loud
    lit.keyframe_insert("default_value", frame=frame)
    for o, h in bars: key(o, "scale", (1, 1, .006 + h * (.012 + .056 * loud * (.8 + .4 * beat))))
    shimmer = lambda i: (1 + .10 * math.sin(u * 260 + i * 2.4)) * (1 + .30 * beat)
    for i, (r_, d_, at, full) in enumerate(rays):
        g = rise(s, at - .004, at + .055) * (1 - rise(u, .80, .83)); key(r_, "scale", (1, 1, max(1e-4, full * g * shimmer(i)))); key(d_, "scale", (clamp(g * 3), clamp(g * 3), .0125 if g > 0 else 1e-4)); key(r_, "hide_render", g <= 0); key(d_, "hide_render", g <= 0)
    key(corner_light, "energy", (1.5 + 1.3 * beat) * rise(s, LEAKS[0][0], LEAKS[0][0] + .20) * (1 - m)); key(left_light, "energy", .55 * rise(s, LEAKS[1][0], LEAKS[1][1]) * (1 - m))
    # The foam goes on from the top. Rays go out as it passes.
    down = rise(u, .865, .985) * .72 + clamp((u - .865) / .12) * .28; zr = STRIP_TOP - .015 - down * (STRIP_TOP - STRIP_LOW - .05)
    key(roll, "location", WINDOW + Vector((.5065 + ROLL, -.040, zr))); key(roll, "rotation_euler", (0, (STRIP_TOP - zr) / ROLL, 0)); key(roll, "hide_render", u < .70)
    for o, z0 in strip: key(o, "hide_render", z0 < zr + .004 or u < .70)
    alive = 0
    for i, (r_, d_, z0, full) in enumerate(panes):
        g = rise(u, .755, .80) * (1 - rise(z0, zr - .045, zr - .005)); alive += g / len(panes); key(r_, "scale", (1, 1, max(1e-4, full * g * shimmer(i)))); key(d_, "scale", (clamp(g * 3), clamp(g * 3), .0143 if g > 0 else 1e-4)); key(r_, "hide_render", g <= 0); key(d_, "hide_render", g <= 0)
    key(pane_light, "energy", 2.6 * alive)
    e, to, f = along(u, lambda m: m[1]), along(u, lambda m: m[2]), along(u, lambda m: m[5]); view = along(u, lambda m: (m[3], m[4], math.log(m[6])))
    key(eye, "location", e); q = (to - e).to_track_quat("-Z", "Y").to_euler(); key(eye, "rotation_euler", q)
    sideways = math.radians(view[1] if SHAPE == "tall" else view[0])
    if SHAPE == "film": sideways = 2 * math.atan(math.tan(sideways / 2) * 1080 / 1000 * .94 * 1920 / 1080)     # as tall a view as the site's, only wider
    key(cam, "lens", 18 / math.tan(sideways / 2)); key(cam.dof, "focus_distance", (f - e).length); key(cam.dof, "aperture_fstop", math.exp(view[2]))
    if SHAPE == "tall": key(cam, "shift_y", -.30)
    if SHAPE == "film": key(cam, "shift_x", -.10 * (rise(u, .60, .70) * (1 - rise(u, .75, .83))))

r = scene.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, SCALE
c = scene.cycles; c.samples = SAMPLES; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.max_bounces = 7; c.transmission_bounces = 7; c.sample_clamp_indirect = 5; c.seed = 3
try: c.denoising_use_gpu = True
except AttributeError: pass
p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()
for d in p.devices: d.use = d.type == "OPTIX"
c.device = "GPU"
scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Punchy"; scene.view_settings.exposure = .35
r.image_settings.file_format = "PNG"; r.image_settings.compression = 15; r.use_persistent_data = True; r.use_motion_blur = BLUR; r.motion_blur_shutter = .45

for i, u in enumerate(TIMES): frame = i + 1; pose(u, BEATS[i])
scene.frame_start, scene.frame_end, scene.frame_step = int(opt.get("first", 0)) + 1, int(opt.get("last", len(TIMES))), int(opt.get("step", 1))

POINTS = {"corner": (X1, 0, Z0), "left": (X0, 0, Z0 + .64), "phone": (0, .15, .885), "pane": WINDOW + Vector((.52, -.02, 1.45))}
track = []
for i in range(len(TIMES)):
    scene.frame_set(i + 1); row = {}
    for name, at in POINTS.items(): v = world_to_camera_view(scene, eye, Vector(at)); row[name] = [round(v.x, 4), round(1 - v.y, 4)]
    track.append(row)
json.dump(track, open(f"{OUT}/track.json", "w"))
if "at" in opt:
    for i, u in enumerate(TIMES): scene.frame_set(i + 1); r.filepath = f"{OUT}/at-{u:.3f}.png"; bpy.ops.render.render(write_still=True)
else: r.filepath = f"{OUT}/"; r.use_overwrite = "resume" not in opt; bpy.ops.render.render(animation=True)
print("DONE", len(TIMES))
