"""Teaches Hiss to read a slide: 12 bands of sound and 12 of noise for every 2 cm in, where the gaps are and how wide out. python train.py [minutes]"""
import sys, time, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(5); CHANNELS, WIDE = 41, 48; LEAK = np.log10(.25)
class Ear(nn.Module):
    """Looks at each spot together with up to 40 cm either side of it."""
    def __init__(s):
        super().__init__(); s.first = nn.Conv1d(CHANNELS, WIDE, 5, padding=2); s.a = nn.ModuleList(nn.Conv1d(WIDE, WIDE, 5, padding=2 * d, dilation=d) for d in (1, 2, 4)); s.b = nn.ModuleList(nn.Conv1d(WIDE, WIDE, 3, padding=1) for _ in range(3)); s.last = nn.Conv1d(WIDE, 5, 1); s.drop = nn.Dropout(.08)
    def forward(s, x):
        h = torch.relu(s.first(x))
        for a, b in zip(s.a, s.b): h = h + b(torch.relu(a(s.drop(h))))
        return s.last(torch.relu(h))
def loss_of(out, Y, on):
    Y, air = Y[:, 0], Y[:, 1]; leak = (Y >= LEAK).float(); there = F.binary_cross_entropy_with_logits(out[:, 0], leak, reduction='none'); width, doubt = out[:, 1], out[:, 2].clamp(-4, 1.5); size = .5 * ((width - Y) ** 2 / torch.exp(2 * doubt)) + doubt; unsure = out[:, 4].clamp(-4, 1.5); blow = .5 * ((out[:, 3] - air) ** 2 / torch.exp(2 * unsure)) + unsure
    return ((there * 2 + (size + .8 * blow) * (.12 + .88 * leak)) * on).sum() / on.sum()
if __name__ == '__main__':
    A, B = np.load('../out/learn.npz'), np.load('../out/exam.npz'); X, Y = torch.tensor(A['X'].astype(np.float32)), torch.tensor(A['Y'].astype(np.float32)); Xe, Ye = torch.tensor(B['X'].astype(np.float32)), torch.tensor(B['Y'].astype(np.float32)); print(len(Y), 'edges to learn from')
    net = Ear(); print(sum(p.numel() for p in net.parameters()), 'weights'); budget = 60 * float(sys.argv[1]) if len(sys.argv) > 1 else 240; opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=1e-3); t0 = time.time(); step = 0; held = slice(0, 1200)      # the last eighth of the learning set is for choosing, the exam stays shut
    cut = len(Y) * 7 // 8; Xh, Yh = X[cut:], Y[cut:]; best = 9e9
    while (done := (time.time() - t0) / budget) < 1:
        for idx in torch.randperm(cut).split(128):
            done = min(1, (time.time() - t0) / budget)
            for g in opt.param_groups: g['lr'] = 2.5e-3 * min(1, (step + 1) / 200) * (.5 + .5 * np.cos(np.pi * done)) + 1e-5
            x, y = X[idx], Y[idx]; loss = loss_of(net(x), y, x[:, 40]); opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(net.parameters(), 2.); opt.step(); step += 1
            if done >= 1: break
        net.eval()
        with torch.no_grad(): o = torch.cat([net(a) for a in Xh.split(1000)]); v = loss_of(o, Yh, Xh[:, 40]).item(); on = Xh[:, 40] > 0; p, t = o[:, 0] > 0, Yh[:, 0] >= LEAK; hit = (p & t & on).sum() / (t & on).sum(); right = (p & t & on).sum() / (p & on).sum(); q = (o[:, 3] - Yh[:, 1])[t & on].abs().median(); e = (o[:, 1] - Yh[:, 0])[t & on].abs().median()
        net.train(); print(f'{time.time() - t0:4.0f} s: {v:.3f}, finds {100 * hit:.0f}% of leaking spots, {100 * right:.0f}% of its spots leak, width within x{10 ** e:.2f}, air x{10 ** q:.2f}', flush=True)
        if v < best: best = v; torch.save(net.state_dict(), '../out/ear.pt')
