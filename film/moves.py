"""Times the camera's trip to the music: which moment of studio/world.py belongs to each picture of the film.   python film/moves.py
Writes out/film/move-a.json (the first 28 seconds) and out/film/move-b.json (the foam, from 1:24 to 1:32)."""
import json, math
from scipy.interpolate import PchipInterpolator
FPS, BEAT = 30, .5
A = PchipInterpolator(*zip((0, .000), (3.3, .070), (4.6, .105), (6.0, .230), (9.2, .252), (11.3, .335), (14.0, .487), (16.0, .532), (19.8, .568), (20.1, .574), (22.3, .690), (24.0, .706), (27.0, .832), (28.0, .838)))
B = PchipInterpolator(*zip((84.0, .846), (85.2, .863), (90.6, .985), (92.0, 1.)))
def pulse(t, strong):
    k = (t / BEAT) % 1; return round(strong * math.exp(-5.5 * k), 3)
def strength(t): return .85 if t < 6 else .12 if t < 16 else .7 if t < 19.5 else 1. if t >= 20 else .1
json.dump([[round(float(A(i / FPS)), 5), pulse(i / FPS, strength(i / FPS))] for i in range(28 * FPS)], open("out/film/move-a.json", "w"))
json.dump([[round(float(B(84 + i / FPS)), 5), pulse(84 + i / FPS, .7)] for i in range(8 * FPS)], open("out/film/move-b.json", "w"))
print("28 s and 8 s,", 36 * FPS, "pictures")
