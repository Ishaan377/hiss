"""Everything in the blue kitchen, built from nothing: no scene files, no bought models. kitchen.py and world.py put it together and point a camera at it."""
import bpy, bmesh, math, os
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
SIZES = {"fridge": (.60, 1.10, .17), "door": (.90, 2.05, .012), "window": (1.00, 1.20, .85)}   # wide, high, off the floor
wide = high = up = 0.
SHOT = "front"
def size(thing):
    global wide, high, up
    wide, high, up = SIZES[thing]

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
scene = bpy.context.scene

def paint(name, rgb, rough=.5, metal=0, coat=0, bump=0, scale=60, glow=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; b = n.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = .06
    if glow: b.inputs["Emission Color"].default_value = (*rgb, 1); b.inputs["Emission Strength"].default_value = glow
    if bump:
        t = n.nodes.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = 6
        u = n.nodes.new("ShaderNodeBump"); u.inputs["Strength"].default_value = bump; u.inputs["Distance"].default_value = .004
        c = n.nodes.new("ShaderNodeTexCoord"); n.links.new(c.outputs["Object"], t.inputs["Vector"])
        n.links.new(t.outputs["Fac"], u.inputs["Height"]); n.links.new(u.outputs["Normal"], b.inputs["Normal"])
    return m

WALL = paint("wall", (.020, .062, .40), .62, bump=.35, scale=26)
TRIM = paint("trim", (.018, .058, .385), .34, bump=.10, scale=14)
ENAMEL = paint("enamel", (.024, .078, .50), .24, coat=1)
FLOOR = paint("floor", (.013, .042, .29), .30, bump=.10, scale=9)
WHITE = paint("liner", (.80, .84, .88), .35); RUBBER = paint("rubber", (.30, .33, .38), .7)
CHROME = paint("chrome", (.82, .84, .87), .10, 1); BRASS = paint("brass", (.80, .52, .20), .22, 1)
BLACK = paint("black", (.008, .008, .01), .25); PAPER = paint("paper", (.86, .84, .78), .9)
RED = paint("red", (.86, .075, .012), .5)

def glass(name, rgb, rough=.02):
    m = paint(name, rgb, rough); m.node_tree.nodes["Principled BSDF"].inputs["Transmission Weight"].default_value = 1; return m
CLEAR = glass("clear", (.93, .97, 1)); FROST = glass("shelf", (.80, .90, 1), .08)

def box(name, x0, x1, y0, y1, z0, z1, mat, bevel=0, seg=4, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object
    o.name = name; o.scale = (x1 - x0, y1 - y0, z1 - z0); bpy.ops.object.transform_apply(location=False, scale=True); o.data.materials.append(mat)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg; b.limit_method = "ANGLE"; bpy.ops.object.shade_smooth()
    if parent: o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o

def rounded(name, x0, x1, y0, y1, z0, z1, mat, corner, soft, parent=None):
    """A box whose four corners, seen from the front, are properly round, like pressed steel."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((x0 + (v.co.x + .5) * (x1 - x0), y0 + (v.co.y + .5) * (y1 - y0), z0 + (v.co.z + .5) * (z1 - z0)))
    along = [e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) > 1e-6]
    bmesh.ops.bevel(bm, geom=along, offset=corner, segments=14, profile=.5, affect="EDGES")
    m = bpy.data.meshes.new(name); bm.to_mesh(m); bm.free(); m.materials.append(mat); o = bpy.data.objects.new(name, m); scene.collection.objects.link(o)
    b = o.modifiers.new("b", "BEVEL"); b.width = soft; b.segments = 6; b.limit_method = "ANGLE"; b.angle_limit = math.radians(40)
    for f in m.polygons: f.use_smooth = True
    n = o.modifiers.new("n", "WEIGHTED_NORMAL"); n.keep_sharp = True
    if parent: o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o

def turned(name, profile, at, mat, parent=None, steps=48):
    """A shape made on a potter's wheel, from (radius, height) pairs."""
    v, f = [], []
    for r, z in profile: v += [(r * math.cos(2 * math.pi * i / steps), r * math.sin(2 * math.pi * i / steps), z) for i in range(steps)]
    for k in range(len(profile) - 1):
        for i in range(steps): j = (i + 1) % steps; f.append((k * steps + i, k * steps + j, (k + 1) * steps + j, (k + 1) * steps + i))
    m = bpy.data.meshes.new(name); m.from_pydata(v, [], f); m.materials.append(mat); o = bpy.data.objects.new(name, m); scene.collection.objects.link(o)
    o.location = at; [setattr(p, "use_smooth", True) for p in m.polygons]
    if parent: o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o

def bar(name, points, r, mat, parent=None):
    c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = 6; c.use_fill_caps = True
    s = c.splines.new("BEZIER"); s.bezier_points.add(len(points) - 1)
    for p, co in zip(s.bezier_points, points): p.co = co; p.handle_left_type = p.handle_right_type = "AUTO"
    o = bpy.data.objects.new(name, c); scene.collection.objects.link(o); c.materials.append(mat)
    if parent: o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o

def words(text, at, size, mat, parent=None, font="yellowtail.ttf", deep=.004, lean=0):
    c = bpy.data.curves.new(text, "FONT"); c.body = text; c.font = bpy.data.fonts.load(f"{HERE}/fonts/{font}"); c.size = size
    c.extrude = deep; c.bevel_depth = deep * .35; c.align_x = "CENTER"; c.align_y = "CENTER"
    o = bpy.data.objects.new(text, c); scene.collection.objects.link(o); c.materials.append(mat); o.location = at; o.rotation_euler = (math.pi / 2, lean, 0)
    if parent: o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o

FRONT = 0.0                       # the face of the door is the plane y = 0; the camera looks along +y

def phone(at, turn=0, lean=.13):
    e = bpy.data.objects.new("phone", None); scene.collection.objects.link(e); e.location = at
    b = rounded("body", -.037, .037, -.004, .004, 0, .155, BLACK, .0095, .0016)
    s = rounded("screen", -.0345, .0345, -.0046, -.0036, .0025, .1525, paint("lit", (1, .055, .004), .6, glow=.95), .0075, .0001)
    for o in (b, s): o.parent = e
    for i, h in enumerate((.018, .040, .066, .040, .018)):
        t = box("wave", -.0032, .0032, -.0003, .0003, -h / 2, h / 2, paint("wave", (1, .93, .85), .4, glow=1.6), .0002); t.location = ((i - 2) * .0125, -.0050, .0775); t.parent = e
    e.rotation_euler = (lean, 0, turn); return e

def fridge():
    x0, x1, z0, z1 = -wide / 2, wide / 2, up, up + high; back = .60; wall = .042; front = .066
    # One smooth shell with a hollow cut out of it.
    shell = rounded("shell", x0, x1, front, back, z0, z1, ENAMEL, .055, .010)
    hollow = box("hollow", x0 + wall, x1 - wall, front - .1, back - .06, z0 + wall, z1 - wall, WHITE, .02, 4)
    cut = shell.modifiers.new("cut", "BOOLEAN"); cut.object = hollow; cut.solver = "EXACT"; hollow.hide_render = True
    shell.data.materials.append(WHITE)
    i0, i1 = x0 + wall, x1 - wall
    for n, z in enumerate((.50, .80, 1.06)):
        box("shelf", i0 + .003, i1 - .003, front + .03, back - .09, z, z + .006, FROST, .002); box("lip", i0 + .003, i1 - .003, front + .024, front + .034, z - .004, z + .012, CHROME, .003)
    for z in (.50, .80, 1.06):
        for x in (i0 + .004, i1 - .010): box("rail", x, x + .006, front + .03, back - .1, z - .012, z, WHITE, .002)
    box("drawer", i0 + .012, i1 - .012, front + .05, back - .1, z0 + wall + .004, .44, glass("drawer", (.75, .88, 1), .16), .012)
    for i, (x, c) in enumerate(((-.14, (.55, .30, .03)), (-.04, (.75, .55, .04)), (.07, (.70, .50, .05)), (.16, (.60, .05, .02)))):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.045, location=(x, .25, .27)); o = bpy.context.object; o.data.materials.append(paint("fruit", c, .45, bump=.2, scale=80)); bpy.ops.object.shade_smooth()
    # Food, so it is somebody's fridge.
    milk = [(0, 0), (.036, 0), (.040, .006), (.040, .115), (.034, .140), (.020, .168), (.018, .200), (.021, .204), (.021, .212), (.017, .212)]
    turned("bottle", milk, (-.185, .20, .506), CLEAR); turned("milk", [(0, .004), (.036, .004), (.037, .11), (.031, .136), (0, .137)], (-.185, .20, .506), WHITE); turned("cap", [(0, .216), (.022, .216), (.022, .204), (.0, .204)], (-.185, .20, .506), RED)
    jar = [(0, 0), (.038, 0), (.041, .005), (.041, .075), (.035, .086), (.035, .092), (.031, .092)]
    for x, y, c in ((-.10, .28, (.45, .03, .02)), (.175, .24, (.62, .33, .03))): turned("jar", jar, (x, y, .506), CLEAR); turned("jam", [(0, .004), (.037, .004), (.038, .068), (0, .068)], (x, y, .506), paint("jam", c, .3)); turned("lid", [(0, .112), (.038, .112), (.039, .092), (0, .092)], (x, y, .506), CHROME)
    turned("bowl", [(0, .004), (.03, 0), (.055, .018), (.075, .055), (.071, .055), (.050, .022), (0, .012)], (.07, .30, .506), ENAMEL)
    for x, y, z in ((.05, .29, .566), (.09, .29, .566), (.07, .33, .568), (.072, .27, .572)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.024, location=(x, y, z)); o = bpy.context.object; o.scale = (1, 1, 1.25); o.data.materials.append(paint("egg", (.72, .50, .34), .5)); bpy.ops.object.shade_smooth()
    turned("tin", [(0, 0), (.05, 0), (.05, .09), (.047, .093), (0, .093)], (.17, .24, 1.066), CHROME); turned("tin2", [(0, 0), (.036, 0), (.036, .11), (0, .11)], (.07, .30, 1.066), ENAMEL)
    box("butter", -.20, -.06, .20, .28, 1.066, 1.108, PAPER, .006); turned("cheese", [(0, 0), (.062, 0), (.066, .01), (.066, .036), (.062, .045), (0, .045)], (-.02, .30, 1.066), paint("cheese", (.80, .52, .10), .5))
    phone((0, .155, .806), .06)
    turned("cup", [(0, 0), (.026, 0), (.036, .07), (.033, .07), (.024, .006), (0, .006)], (-.17, .24, .806), WHITE); box("carton", .12, .19, .22, .29, .806, .985, paint("carton", (.78, .80, .82), .6), .003); box("band", .1195, .1905, .2195, .2905, .85, .905, RED, .003)
    # The door turns on its right-hand edge.
    hinge = bpy.data.objects.new("hinge", None); scene.collection.objects.link(hinge); hinge.location = (x1 - .012, front - .008, 0); bpy.context.view_layer.update()
    rounded("door", x0, x1, 0, front - .014, z0, z1, ENAMEL, .055, .020, hinge)
    rounded("inner", x0 + .03, x1 - .03, front - .016, front - .006, z0 + .03, z1 - .03, WHITE, .035, .004, hinge)
    # A raised panel with a chrome line round it, the way they pressed them in the fifties.
    rounded("trim", x0 + .034, x1 - .034, -.0045, .02, z0 + .036, z0 + .30, CHROME, .030, .002, hinge); rounded("panel", x0 + .040, x1 - .040, -.0075, .02, z0 + .042, z0 + .294, ENAMEL, .025, .004, hinge)
    for a in ((x0 + .012, x0 + .034, z0 + .045, z1 - .045), (x1 - .034, x1 - .012, z0 + .045, z1 - .045)): box("seal", a[0], a[1], front - .016, front, a[2], a[3], RUBBER, .005, 3, hinge)
    for a in ((z0 + .012, z0 + .034), (z1 - .034, z1 - .012)): box("seal", x0 + .045, x1 - .045, front - .016, front, a[0], a[1], RUBBER, .005, 3, hinge)
    for z in (.36, .68, 1.00):
        box("bin", x0 + .06, x1 - .06, front - .008, front + .085, z, z + .010, WHITE, .004, 3, hinge); box("rail", x0 + .06, x1 - .06, front + .076, front + .085, z, z + .06, FROST, .003, 3, hinge)
    for x, z, m, s in ((-.17, .37, CLEAR, 1.25), (-.07, .37, paint("sauce", (.50, .03, .015), .2, coat=1), 1.1), (.10, .69, paint("mustard", (.75, .42, .02), .25), .7), (-.12, .69, WHITE, .75), (.02, .69, RUBBER, .7)):
        turned("inbin", [(r_ * .8, z_ * s) for r_, z_ in milk], (x, front + .04, z + .010), m, hinge)
    # Handle and badge.
    hx = x0 + .062
    bar("handle", [(hx, 0, .70), (hx, -.040, .735), (hx, -.044, .84), (hx, -.040, .945), (hx, 0, .98)], .0105, CHROME, hinge)
    for z in (.70, .98): turned("foot", [(0, .010), (.017, .010), (.021, 0), (0, 0)], (hx, 0, z), CHROME, hinge).rotation_euler = (math.pi / 2, 0, 0)
    words("Hiss", (.128, -.004, 1.135), .150, paint("badge", (.93, .95, .98), .22, .25, coat=1), hinge, deep=.005, lean=-.06)
    box("plinth", x0 + .03, x1 - .03, .10, back - .05, .05, z0 + .02, BLACK, .01)
    for x in (x0 + .07, x1 - .07): turned("leg", [(0, 0), (.020, 0), (.024, .01), (.018, .02), (.016, up + .02), (0, up + .02)], (x, .11, 0), CHROME)
    for z, e in ((1.18, 9), (.72, 3)):
        if True:
            l = bpy.data.lights.new("inside", "AREA"); l.energy = e; l.size = .3; l.color = (.93, .97, 1); o = bpy.data.objects.new("inside", l); scene.collection.objects.link(o); o.location = (0, .26, z)
    if SHOT == "seam":            # What the ear hears, made visible: a warm light standing behind the gap.
        l = bpy.data.lights.new("warm", "AREA"); l.energy = 150; l.shape = "RECTANGLE"; l.size = .02; l.size_y = .34; l.color = (1, .10, .015); o = bpy.data.objects.new("warm", l); scene.collection.objects.link(o); o.location = (x0 + .05, front - .004, .90); o.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
        p = phone((x0 - .010, front - .03, .90), 0, 0); p.rotation_euler = (0, -math.pi / 2, 0); p.rotation_euler = (math.radians(-10), -math.pi / 2, 0)
    # Things around it, all painted the same blue.
    box("socket", .52, .60, .765, .775, .30, .42, TRIM, .006); bar("cord", [(.56, .755, .36), (.55, .72, .20), (.44, .70, .02), (.30, .66, .012), (.22, .62, .10)], .006, TRIM)

def door():
    x0, x1, z0, z1 = -wide / 2, wide / 2, up, up + high
    slab = box("slab", x0, x1, 0, .044, z0, z1, ENAMEL, .003); cutters = []
    for a, b in ((.26, .92), (1.06, 1.88)):
        for c, d in ((x0 + .13, -.045), (.045, x1 - .13)):
            box("mould", c, d, -.009, .012, a, b, ENAMEL, .008); box("field", c + .035, d - .035, -.014, .010, a + .035, b - .035, ENAMEL, .012); 
    for a in ((x0 - .105, x0 - .006, 0, z1 + .10), (x1 + .006, x1 + .105, 0, z1 + .10)): box("case", a[0], a[1], -.022, .10, a[2], a[3], TRIM, .012)
    box("head", x0 - .125, x1 + .125, -.030, .10, z1 + .006, z1 + .12, TRIM, .014); box("sill", x0 - .02, x1 + .02, -.05, .12, 0, .010, BRASS, .004)
    box("void", x0 - .01, x1 + .01, .05, .06, 0, z1 + .02, BLACK)
    k = x1 - .062; box("plate", k - .022, k + .022, -.006, 0, .90, 1.10, BRASS, .003)
    turned("knob", [(0, .062), (.020, .062), (.029, .050), (.029, .040), (.014, .026), (.011, .010), (.018, 0), (0, 0)], (k, -.006, 1.03), BRASS).rotation_euler = (math.pi / 2, 0, 0)
    for z in (.25, 1.05, 1.82): bar("hinge", [(x0 - .003, -.006, z - .045), (x0 - .003, -.006, z + .045)], .007, BRASS)
    box("letter", -.13, .13, -.008, 0, .955, 1.02, BRASS, .004); box("flap", -.115, .115, -.011, -.006, .968, 1.007, BRASS, .003)

def window():
    x0, x1, z0, z1 = -wide / 2, wide / 2, up, up + high
    for a in ((x0 - .10, x0 - .005, z0 - .02, z1 + .10), (x1 + .005, x1 + .10, z0 - .02, z1 + .10)): box("case", a[0], a[1], -.022, .12, a[2], a[3], TRIM, .012)
    box("head", x0 - .12, x1 + .12, -.030, .12, z1 + .005, z1 + .115, TRIM, .014); box("sill", x0 - .15, x1 + .15, -.10, .12, z0 - .05, z0 - .005, TRIM, .012)
    for a in ((x0, x0 + .055, z0, z1), (x1 - .055, x1, z0, z1), (-.032, .032, z0, z1)): box("stile", a[0], a[1], 0, .05, a[2], a[3], ENAMEL, .007)
    for a, b in ((z0, z0 + .07), (z1 - .055, z1), (z0 + .72, z0 + .755)): box("rail", x0, x1, .002, .048, a, b, ENAMEL, .006)
    box("pane", x0, x1, .024, .028, z0, z1, CLEAR)
    turned("latch", [(0, .03), (.012, .03), (.012, .008), (.02, 0), (0, 0)], (0, 0, z0 + .52), BRASS).rotation_euler = (math.pi / 2, 0, 0); box("lever", -.010, .010, -.040, -.028, z0 + .44, z0 + .53, BRASS, .005)
    # Snow light and a bare winter hill outside.
    m = bpy.data.materials.new("sky"); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); e = n.nodes.new("ShaderNodeEmission"); o = n.nodes.new("ShaderNodeOutputMaterial"); ramp = n.nodes.new("ShaderNodeValToRGB"); g = n.nodes.new("ShaderNodeTexCoord"); s = n.nodes.new("ShaderNodeSeparateXYZ")
    ramp.color_ramp.elements[0].color = (.72, .80, .92, 1); ramp.color_ramp.elements[1].color = (.36, .50, .78, 1); n.links.new(g.outputs["Generated"], s.inputs[0]); n.links.new(s.outputs["Y"], ramp.inputs[0]); n.links.new(ramp.outputs[0], e.inputs[0]); e.inputs[1].default_value = 1.5; n.links.new(e.outputs[0], o.inputs[0])
    bpy.ops.mesh.primitive_plane_add(size=9, location=(0, 5, 1.5), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(m)
    if SHOT != "foam": turned("vase", [(0, 0), (.035, 0), (.052, .03), (.055, .07), (.030, .12), (.020, .15), (.024, .165), (.018, .165)], (.36, -.045, z0 - .004), ENAMEL)

def foam():
    """A roll of foam strip on the sill, already stuck part of the way up the frame."""
    white = paint("foam", (.80, .79, .74), .95, bump=.5, scale=420); x, r, z = wide / 2 - .16, .052, up - .004
    turn = [(0.018 + (r - .018) * i / 700) for i in range(701)]
    c = bpy.data.curves.new("roll", "CURVE"); c.dimensions = "3D"; c.extrude = .009; c.bevel_depth = .0004; sp = c.splines.new("POLY"); sp.points.add(700)
    for i, q in enumerate(sp.points): a = i / 700 * 2 * math.pi * 9; q.co = (x + turn[i] * math.cos(a), -.055, z + r + turn[i] * math.sin(a), 1)
    o = bpy.data.objects.new("roll", c); scene.collection.objects.link(o); c.materials.append(white); so = o.modifiers.new("s", "SOLIDIFY"); so.thickness = .0030
    o.rotation_euler = (0, 0, 0)
    sx = wide / 2 + .001
    box("strip", sx - .013, sx + .004, -.012, .004, up + .16, up + high, white, .003)
    strip = bpy.data.curves.new("tail", "CURVE"); strip.dimensions = "3D"; strip.extrude = .0085; strip.bevel_depth = .0012; b = strip.splines.new("BEZIER"); b.bezier_points.add(2)
    for q, co in zip(b.bezier_points, ((x + r, -.055, z + r), (x + .115, -.050, z + .075), (sx - .004, -.010, up + .165))): q.co = co; q.handle_left_type = q.handle_right_type = "AUTO"
    o = bpy.data.objects.new("tail", strip); scene.collection.objects.link(o); strip.materials.append(white)

