"""How much of each of the 96 notes a gap lets through, for the picture on the home page. A 40 mm door, straight through."""
import json, numpy as np
from gap import insulation
from scans import HZ
mm = np.exp(np.linspace(np.log(.2), np.log(6), 25)); db = np.array([-insulation(HZ, w / 1000, .04) + 10 * np.log10(w) for w in mm]); json.dump(dict(mm=[round(float(w), 2) for w in mm], db=np.round(db, 1).tolist()), open('../src/data/notes.json', 'w'), separators=(',', ':')); print(db.min(), db.max(), db.shape)
