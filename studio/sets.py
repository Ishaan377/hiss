"""The other things in the blue house: a television with a knob that turns, an organ made of door gaps, and the fridge door's swing.
    blender -b --factory-startup -P studio/sets.py -- <television|knob|organ|swing|hole|vent> <out> [scale=100] [samples=128] [lit=0] [frames=1]
`out` is a .png, or a folder for knob and swing. Prints where things sit in the picture, as shares of it."""
import bpy, sys, math, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parts
from parts import *
from bpy_extras.object_utils import world_to_camera_view

args = sys.argv[sys.argv.index("--") + 1:]
SET, OUT = args[0], os.path.abspath(args[1]); opt = dict(a.split("=") for a in args[2:])
SCALE, SAMPLES, LIT, FRAMES = int(opt.get("scale", 100)), int(opt.get("samples", 128)), int(opt.get("lit", 0)), int(opt.get("frames", 1))
marks, crop = {}, None

def room(back):
    box("wall", -9, 9, back, back + .2, -.1, 7, WALL); box("skirting", -9, 9, back - .022, back, 0, .16, TRIM, .010); box("bead", -9, 9, back - .030, back, 0, .035, TRIM, .010)
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, -8, 0)); bpy.context.object.data.materials.append(FLOOR)
def lamp(at, to, energy, size, color=(1, 1, 1), sy=None):
    l = bpy.data.lights.new("l", "AREA"); l.energy = energy; l.size = size; l.color = color
    if sy: l.shape = "RECTANGLE"; l.size_y = sy
    o = bpy.data.objects.new("l", l); scene.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
def rig(mid, k, key=175):
    lamp((-2.6 * k, -2.4 * k, mid + 1.9 * k), (0, .1, mid - .1), key * k * k, .8 * k, (1, .95, .88)); lamp((3.2 * k, -3.2 * k, mid + .8 * k), (0, 0, mid), 34 * k * k, 2.2 * k, (.70, .82, 1)); lamp((-.9 * k, -4.6 * k, mid + .2), (-.2, 0, mid), 16 * k * k, .35 * k, (1, 1, 1), 3 * k)
cam = bpy.data.cameras.new("c"); eye = bpy.data.objects.new("c", cam); scene.collection.objects.link(eye); scene.camera = eye; cam.clip_end = 100; cam.sensor_fit = "VERTICAL"
def aim(at, to, tall, size):
    """Stands at `at`, looks at `to`, and sees `tall` metres from top to bottom there."""
    global W, H
    W, H = size; eye.location = at; way = Vector(to) - Vector(at); eye.rotation_euler = way.to_track_quat("-Z", "Y").to_euler(); cam.angle_y = 2 * math.atan(tall / 2 / way.length)

knob = None
def television():
    global knob
    z0, z1 = .30, .88
    rounded("case", -.42, .42, .02, .40, z0, z1, ENAMEL, .090, .030); rounded("back", -.30, .30, .38, .47, z0 + .07, z1 - .08, ENAMEL, .06, .03)
    rounded("rim", -.386, .386, .004, .05, z0 + .032, z1 - .032, CHROME, .064, .006); rounded("face", -.380, .380, -.004, .05, z0 + .038, z1 - .038, WHITE, .058, .010)
    rounded("ring", -.352, .182, -.014, .04, z0 + .066, z1 - .066, CHROME, .062, .008); rounded("tube", -.343, .173, -.020, .04, z0 + .075, z1 - .075, paint("tube", (.003, .006, .016), .12, coat=1), .056, .018)
    marks["screen"] = ((-.335, -.020, z1 - .083), (.165, -.020, z0 + .083))
    x = .280
    turned("collar", [(0, .006), (.060, .006), (.064, .001), (.064, 0), (0, 0)], (x, -.012, .735), CHROME, steps=96).rotation_euler = (math.pi / 2, 0, 0)
    knob = bpy.data.objects.new("knob", None); scene.collection.objects.link(knob); knob.location = (x, -.018, .735); bpy.context.view_layer.update()
    grip = [(0, .040), (.040, .040), (.044, .036), (.046, .020), (.050, .004), (.050, 0), (0, 0)]; g = turned("grip", grip, (x, -.018, .735), ENAMEL, steps=96); g.rotation_euler = (math.pi / 2, 0, 0); bpy.context.view_layer.update(); g.parent = knob; g.matrix_parent_inverse = knob.matrix_world.inverted()
    t = box("mark", x - .0035, x + .0035, -.0605, -.056, .735 + .010, .735 + .041, WHITE, .0015, 3, knob)
    marks["knob"] = ((x - .064, -.02, .735 + .064), (x + .064, -.02, .735 - .064))
    turned("small", [(0, .024), (.022, .024), (.025, .020), (.027, .003), (.027, 0), (0, 0)], (x, -.012, .592), CHROME, steps=64).rotation_euler = (math.pi / 2, 0, 0)
    for k in range(8): z = z0 + .085 + k * .0205; rounded("slot", x - .062, x + .062, -.0055, .02, z, z + .008, BLACK, .0038, .0005)
    for sx in (-1, 1):
        for y in (.09, .33): bar("leg", [(sx * .33, y, z0 + .02), (sx * .365, y + (y - .21) * .15, z0 * .5), (sx * .40, y + (y - .21) * .3, .004)], .0125, BRASS)
    turned("dome", [(0, .040), (.022, .036), (.040, .022), (.048, 0), (0, 0)], (.02, .21, z1 - .002), CHROME, steps=64)
    for x1, z in ((-.30, 1.36), (.27, 1.40)):
        bar("ear", [(.02, .21, z1 + .03), ((.02 + x1) / 2, .21, (z1 + z) / 2 + .015), (x1, .21, z)], .0042, CHROME); bpy.ops.mesh.primitive_uv_sphere_add(radius=.0115, location=(x1, .21, z)); bpy.context.object.data.materials.append(CHROME); bpy.ops.object.shade_smooth()
    room(.62); rig(.62, .80); aim((0, -4.2, .69), (0, 0, .69), 1.56, (2600, 1700))

NOTES = 8
def organ():
    """Eight blocks, each cut from top to bottom by one gap. As tall as a door is thick, five times life size."""
    deep = json.load(open(os.path.join(HERE, "..", "src", "data", "organ.json")))["deepMm"]; big, step, gap, half = 5.6, .152, .0105, .0600
    hot = paint("hot", (1, .055, .004), .5, glow=1.15 if LIT else 0); dark = paint("slot", (.002, .006, .020), .9)
    for i, d in enumerate(deep):
        x, tall = (i - (NOTES - 1) / 2) * step, d / 1000 * big; z0 = .070
        for s in (-1, 1): a, b = sorted((x + s * gap / 2, x + s * (gap / 2 + half))); rounded("half", a, b, 0, .17, z0, z0 + tall, ENAMEL, .012, .006)
        box("glow", x - gap / 2 - .001, x + gap / 2 + .001, .055, .060, z0 + .001, z0 + tall - .002, hot if LIT else dark)
        if LIT:
            l = bpy.data.lights.new("spill", "AREA"); l.shape = "RECTANGLE"; l.size = gap * .8; l.size_y = tall * .94; l.color = (1, .10, .02); l.energy = 2.0 * tall; o = bpy.data.objects.new("spill", l); scene.collection.objects.link(o); o.location = (x, .050, z0 + tall / 2); o.rotation_euler = (math.pi / 2, 0, 0)
            l = bpy.data.lights.new("top", "POINT"); l.color = (1, .10, .02); l.energy = .30; l.shadow_soft_size = .02; o = bpy.data.objects.new("top", l); scene.collection.objects.link(o); o.location = (x, -.02, z0 + tall + .03)
        marks[f"note{i}"] = ((x - step / 2, 0, z0 + tall), (x + step / 2, 0, z0)); marks[f"slit{i}"] = ((x - gap / 2, 0, z0 + tall), (x + gap / 2, 0, z0))
    n = NOTES * step / 2; rounded("base", -n - .030, n + .030, -.030, .200, .012, .068, ENAMEL, .020, .010); rounded("line", -n - .031, n + .031, -.031, .201, .034, .040, CHROME, .012, .0025)
    room(.42); rig(.30, .62); aim((0, -3.0, .46), (0, 0, .270), .690, (2800, 1240))

cutters, AROUND, HOLE_Z = [], 2 * (.90 + 2.05), 1.300
def hole():
    """A front door with a square cut clean through it, as big as the gap round it would be if you put it all in one place."""
    parts.size("door"); door()
    for o in list(bpy.data.objects):
        if o.name.startswith("void"): bpy.data.objects.remove(o)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, .02, HOLE_Z)); k = bpy.context.object; k.hide_render = True; k.scale = (.1, .4, .1); cutters.append(k)
    for o in list(bpy.data.objects):
        if o.name.split(".")[0] in ("slab", "mould", "field"): b = o.modifiers.new("cut", "BOOLEAN"); b.object = k; b.solver = "EXACT"
    x = .47; box("wall", -9, -x, .06, .26, -.1, 7, WALL); box("wall", x, 9, .06, .26, -.1, 7, WALL); box("wall", -x, x, .06, .26, 2.082, 7, WALL)
    for a, b in ((-9, -.565), (.565, 9)): box("skirting", a, b, .038, .06, 0, .16, TRIM, .010)
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, -8, 0)); bpy.context.object.data.materials.append(FLOOR)
    # Winter: snow on the ground, a pale sky, and its light coming in.
    snow = paint("snow", (.86, .91, .98), .9, bump=.6, scale=3); bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 20.3, -.05)); bpy.context.object.data.materials.append(snow)
    m = bpy.data.materials.new("sky"); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); e = n.nodes.new("ShaderNodeEmission"); o = n.nodes.new("ShaderNodeOutputMaterial"); e.inputs[1].default_value = 1.15; ramp = n.nodes.new("ShaderNodeValToRGB"); g = n.nodes.new("ShaderNodeTexCoord"); sp = n.nodes.new("ShaderNodeSeparateXYZ"); ramp.color_ramp.elements[0].position = .30; ramp.color_ramp.elements[1].position = .50; ramp.color_ramp.elements[0].color = (.93, .95, 1, 1); ramp.color_ramp.elements[1].color = (.30, .50, .90, 1); n.links.new(g.outputs["Generated"], sp.inputs[0]); n.links.new(sp.outputs["Y"], ramp.inputs[0]); n.links.new(ramp.outputs[0], e.inputs[0]); n.links.new(e.outputs[0], o.inputs[0]); bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 40, 10), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(m)
    pine = paint("pine", (.012, .050, .115), .9); rime = paint("rime", (.80, .88, .98), .9)
    box("bank", 0, 6, 9, 15, 0, .895, snow, .02)       # A little hill, small and near, so that it fills the hole.
    for x, y, h in ((2.66, 9.7, .25), (2.87, 10.1, .34), (3.01, 9.8, .20), (2.47, 10.4, .30), (3.18, 10.5, .29), (2.77, 11.2, .24)):
        for k in range(4): z = h * (.12 + .21 * k); w_ = h * (.23 - .045 * k); turned("tree", [(w_, z), (w_ * .30, z + h * .24), (0, z + h * .30)], (x, y, .89), pine, steps=20); turned("snowcap", [(w_ * .70, z + h * .085), (w_ * .26, z + h * .255), (0, z + h * .31)], (x - .002, y - .002, .891), rime, steps=20)
    lamp((-3.5, 3.0, 5.0), (.5, 8, .5), 1500, 3, (1, .97, .92)); lamp((.9, 1.6, 2.4), (0, .1, 1.25), 120, .8, (.75, .88, 1)); rig(1.2, 1.55, 120); aim((-1.15, -4.1, 1.46), (.0, 0, 1.275), 1.17, (1500, 1500))
def cut(gap_mm): side = math.sqrt(AROUND * gap_mm / 1000); cutters[0].scale = (side, .4, side); return side

def vent():
    """An air vent in the same blue wall: a gap that is there on purpose."""
    w_, h_, z = .56, .36, 1.42
    for a in ((-9, -w_ / 2, -.1, 7), (w_ / 2, 9, -.1, 7), (-w_ / 2, w_ / 2, z + h_ / 2, 7), (-w_ / 2, w_ / 2, -.1, z - h_ / 2)): box("wall", a[0], a[1], .06, .26, a[2], a[3], WALL)
    for a in ((-w_ / 2 - .045, -w_ / 2 + .012, z - h_ / 2 - .045, z + h_ / 2 + .045), (w_ / 2 - .012, w_ / 2 + .045, z - h_ / 2 - .045, z + h_ / 2 + .045), (-w_ / 2, w_ / 2, z + h_ / 2 - .012, z + h_ / 2 + .045), (-w_ / 2, w_ / 2, z - h_ / 2 - .045, z - h_ / 2 + .012)): box("frame", a[0], a[1], .030, .075, a[2], a[3], ENAMEL, .010)
    for k in range(7): o = box("slat", -w_ / 2, w_ / 2, -.034, .034, -.0035, .0035, ENAMEL, .003); o.location = (0, .085, z - h_ / 2 + .030 + k * (h_ - .060) / 6); o.rotation_euler = (math.radians(38), 0, 0)
    for x in (-w_ / 2 - .018, w_ / 2 + .018):
        for dz in (-h_ / 2 - .018, h_ / 2 + .018): turned("screw", [(0, .006), (.007, .005), (.009, 0), (0, 0)], (x, .030, z + dz), CHROME).rotation_euler = (math.pi / 2, 0, 0)
    m = paint("out", (.62, .78, 1.), .9, glow=1.9); bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 1.6, z), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(m)
    lamp((.1, .9, z + .5), (0, 0, z), 26, .7, (.80, .90, 1)); rig(z - .3, .9, 120); aim((-.36, -2.1, z - .05), (-.40, 0, z - .03), .80, (1920, 1080))

def swing():
    """The fridge as on the home page, cut down to the part that moves."""
    global crop
    parts.size("fridge"); fridge(); room(.78); rig(.72, 1.)
    seen = 1.10 / .40; aim((0, -seen * 2.35, .72), (0, 0, .72), seen, (3200, 1900)); crop = (.395, .235, .665, .800)

{"television": television, "knob": television, "organ": organ, "swing": swing, "hole": hole, "vent": vent}[SET]()
w = bpy.data.worlds.new("w"); scene.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.35, .48, .95, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .28
r = scene.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, SCALE
c = scene.cycles; c.samples = SAMPLES; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.max_bounces = 10; c.transmission_bounces = 10; c.sample_clamp_indirect = 6
p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()
for d in p.devices: d.use = d.type == "OPTIX"
c.device = "GPU"; scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Punchy"; scene.view_settings.exposure = .35
r.image_settings.file_format = "PNG"; r.use_persistent_data = True
bpy.context.view_layer.update()
where = {}
for name, (a, b) in marks.items(): a, b = (world_to_camera_view(scene, eye, Vector(v)) for v in (a, b)); where[name] = dict(x=round(a.x, 5), y=round(1 - a.y, 5), w=round(b.x - a.x, 5), h=round(a.y - b.y, 5))
if SET == "knob": k = where["knob"]; crop = (k["x"] - .006, k["y"] - .009, k["x"] + k["w"] + .006, k["y"] + k["h"] + .009)
if crop: r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = crop[0], crop[2], 1 - crop[3], 1 - crop[1]; where["crop"] = crop
if SET in ("knob", "swing", "hole"):
    os.makedirs(OUT, exist_ok=True); h = bpy.data.objects.get("hinge")
    for i in range(FRAMES):
        t = i / max(1, FRAMES - 1)
        if SET == "knob": knob.rotation_euler = (0, math.radians(-135 + 270 * t), 0)
        elif SET == "hole": side = cut(.5 + 4.5 * t); a, b = (world_to_camera_view(scene, eye, Vector(v)) for v in ((-side / 2, 0, HOLE_Z + side / 2), (side / 2, 0, HOLE_Z - side / 2))); where.setdefault("hole", []).append([round(a.x, 4), round(1 - a.y, 4), round(b.x - a.x, 4), round(a.y - b.y, 4)])
        else:
            h.rotation_euler = (0, 0, (1 - t) * math.radians(118))
            for o in bpy.data.objects:
                if o.name.startswith("inside"): o.hide_render = 1 - t < .03
        r.filepath = f"{OUT}/{i:03d}.png"; bpy.ops.render.render(write_still=True)
else: r.filepath = OUT; bpy.ops.render.render(write_still=True)
print("WHERE", SET, json.dumps(where))
