"""Builds the blue kitchen in Blender and takes every picture the site needs.
    blender -b --factory-startup -P studio/kitchen.py -- <fridge|door|window> <out> [open=0] [scale=100] [samples=128] [shot=front|shelf|seam|foam|phone] [frames=0]
`out` is a .png, or a folder when frames is given: then the fridge door shuts over that many pictures.
Nothing is brought in: no scene files, no bought models. Also prints where the object sits in the picture."""
import bpy, sys, math, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parts
from parts import *

args = sys.argv[sys.argv.index("--") + 1:]
THING, OUT = args[0], os.path.abspath(args[1])
opt = dict(a.split("=") for a in args[2:])
OPEN, SCALE, SAMPLES = float(opt.get("open", 0)), int(opt.get("scale", 100)), int(opt.get("samples", 128))
SHOT, FRAMES = opt.get("shot", "front"), int(opt.get("frames", 0))
W, H = 3200, 1900
parts.SHOT = SHOT; parts.size(THING); wide, high, up = SIZES[THING]
SHARE = .40                      # the object fills this much of the picture's height

if SHOT == "phone":
    e = phone((0, 0, 0), 0, 0)
    for o in list(bpy.data.objects):
        if o.name.startswith("wave") or o.name.startswith("screen"): bpy.data.objects.remove(o)
    rounded("glass", -.0345, .0345, -.0046, -.0036, .0025, .1525, paint("dark", (.004, .010, .035), .30), .0075, .0001)
else: {"fridge": fridge, "door": door, "window": window}[THING]()
if SHOT == "foam": foam()

# The room. The wall has a hole where the door or window is.
if SHOT == "phone": scene.render.film_transparent = True
back = .78 if THING == "fridge" else .06
def slab_wall(x0, x1, z0, z1): box("wall", x0, x1, back, back + .2, z0, z1, WALL)
if THING == "window": a, b, c, d = -wide / 2 - .02, wide / 2 + .02, up - .02, up + high + .02
elif THING == "door": a, b, c, d = -wide / 2 - .02, wide / 2 + .02, 0, up + high + .02
else: a = None
if a is None: slab_wall(-9, 9, -.1, 7)
else: slab_wall(-9, a, -.1, 7); slab_wall(b, 9, -.1, 7); slab_wall(a, b, d, 7); (c > 0) and slab_wall(a, b, -.1, c)
gap = .115 if THING == "door" else 0
for p in (((-9, -wide / 2 - gap), (wide / 2 + gap, 9)) if gap else ((-9, 9),)): box("skirting", p[0], p[1], back - .022, back, 0, .16, TRIM, .010); box("bead", p[0], p[1], back - .030, back, 0, .035, TRIM, .010)
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, -8, 0)); bpy.context.object.data.materials.append(FLOOR)

def lamp(at, to, energy, size, color=(1, 1, 1), sy=None):
    l = bpy.data.lights.new("l", "AREA"); l.energy = energy; l.size = size; l.color = color
    if sy: l.shape = "RECTANGLE"; l.size_y = sy
    o = bpy.data.objects.new("l", l); scene.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler(); return o
mid = up + high / 2; k = high / 1.10
lamp((-2.6 * k, -2.4 * k, mid + 1.9 * k), (0, .1, mid - .1), (175 if THING == "fridge" else 120) * k * k, .8 * k, (1, .95, .88))      # daylight from a window up to the left
lamp((3.2 * k, -3.2 * k, mid + .8 * k), (0, 0, mid), 34 * k * k, 2.2 * k, (.70, .82, 1))
lamp((-.9 * k, -4.6 * k, mid + .2), (-.2, 0, mid), 16 * k * k, .35 * k, (1, 1, 1), 3 * k)              # a tall strip for the enamel to shine with
w = bpy.data.worlds.new("w"); scene.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.35, .48, .95, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .28

cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); scene.collection.objects.link(co); scene.camera = co
seen = high / SHARE; dist = seen * 2.35
co.location = (0, -dist, mid); co.rotation_euler = (math.pi / 2, 0, 0); cam.sensor_fit = "VERTICAL"; cam.angle_y = 2 * math.atan(seen / 2 / dist); cam.clip_end = 100

def close(at, to, wide_deg, focus, stop, w, h):
    """A close-up with a real lens: only the subject is sharp."""
    global W, H
    W, H = w, h; co.location = at; co.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler(); cam.sensor_fit = "HORIZONTAL"; cam.angle_x = math.radians(wide_deg)
    cam.dof.use_dof = True; cam.dof.focus_distance = (Vector(focus) - Vector(at)).length; cam.dof.aperture_fstop = stop
if SHOT == "shelf": close((-.20, -1.05, 1.02), (.035, .16, .895), 26, (0, .15, .88), 2.0, 2000, 1500)
if SHOT == "seam": close((-.62, -.95, 1.06), (-.335, .02, .905), 25, (-.33, 0, .90), 2.8, 1500, 1500)
if SHOT == "foam": close((.02, -1.05, 1.16), (.40, -.01, 1.04), 27, (.42, -.03, 1.0), 2.8, 2000, 1500)
if SHOT == "phone":
    W, H = 440, 840; co.location = (0, -1, .0775); co.rotation_euler = (math.pi / 2, 0, 0); cam.type = "ORTHO"; cam.ortho_scale = .168; cam.sensor_fit = "VERTICAL"
    for o in list(bpy.data.objects):
        if o.name.startswith(("wall", "skirting", "bead", "Plane")): bpy.data.objects.remove(o)

r = scene.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, SCALE
c = scene.cycles; c.samples = SAMPLES; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.max_bounces = 10; c.transmission_bounces = 10; c.sample_clamp_indirect = 6
p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()
for d in p.devices: d.use = d.type == "OPTIX"
c.device = "GPU"
scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Punchy"; scene.view_settings.exposure = .35
r.image_settings.file_format = "PNG"; r.filepath = OUT
r.use_persistent_data = True

def shut(by):
    """Turns the door. The lamp inside goes out just before it closes, like a real one."""
    h = bpy.data.objects.get("hinge")
    if h: h.rotation_euler = (0, 0, by * math.radians(118))
    for o in bpy.data.objects:
        if o.name.startswith("inside"): o.hide_render = by < .03
if FRAMES:
    for i in range(FRAMES):
        t = i / (FRAMES - 1); shut((1 - t) ** 1.0 if i < FRAMES - 1 else 0); r.filepath = f"{OUT}/{i:03d}.png"; bpy.ops.render.render(write_still=True)
else: shut(.017 if SHOT == "seam" else OPEN); bpy.ops.render.render(write_still=True)
print("RECT", THING, json.dumps(dict(x=.5 - wide / seen * 1900 / 3200 / 2, y=.5 - SHARE / 2, w=wide / seen * 1900 / 3200, h=SHARE)))
