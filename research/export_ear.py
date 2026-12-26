"""Packs the network for the app, one byte a weight, and keeps a few answers to check the app's copy against."""
import base64, json, numpy as np, torch, train
net = train.Ear(); net.load_state_dict(torch.load('../out/ear.pt', map_location='cpu')); net.eval(); parts = {}
for k, v in net.state_dict().items():
    a = v.numpy(); rows = a.reshape(a.shape[0], -1) if a.ndim > 1 else a[None]; s = np.abs(rows).max(1) / 127 + 1e-12; q = np.round(rows / s[:, None]).astype(np.int8); parts[k] = dict(shape=list(a.shape), scale=[float(f'{x:.5g}') for x in s], data=base64.b64encode(q.tobytes()).decode()); v.copy_(torch.tensor((q * s[:, None]).reshape(a.shape), dtype=v.dtype))
json.dump(dict(parts=parts), open('../src/data/ear.json', 'w'), separators=(',', ':'))
E = np.load('../out/exam.npz'); X = torch.tensor(E['X'][:3].astype(np.float32)); n = E['n'][:3]
with torch.no_grad(): json.dump([dict(n=int(k), x=[round(float(v), 3) for v in x[:, :k].flatten()], y=[round(float(v), 3) for v in net(torch.tensor(np.round(x[:, :k].numpy(), 3))[None])[0].flatten()]) for x, k in zip(X, n)], open('../tests/ear-check.json', 'w'))
print({k: v['shape'] for k, v in parts.items()})
