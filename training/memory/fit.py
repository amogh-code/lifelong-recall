"""Fit K kinds of memory to the simulated histories of ~9,000 people."""
import sys, json, math, time, os, numpy as np, torch
sys.path.insert(0, os.path.dirname(__file__))
import belief as B
from people import load, simulate

path, out, K = sys.argv[1], sys.argv[2], int(sys.argv[3]); secs = float(sys.argv[4]) if len(sys.argv) > 4 else 600
torch.set_num_threads(int(os.environ.get("THREADS", "4"))); torch.manual_seed(0)
W = load(path); rng = np.random.default_rng(1); rng.shuffle(W); held, train = W[:600], W[600:]
print("people", len(train), "held out", len(held))

raw = torch.nn.Parameter(B.start(K, 0.6)); mix = torch.nn.Parameter(torch.zeros(K)); dmix = torch.nn.Parameter(torch.zeros(3))
opt = torch.optim.Adam([{"params": [raw], "lr": 0.05}, {"params": [mix, dmix], "lr": 0.03}])

def loglik(W, cards, steps, seed):
    """[U,K] log chance of everything each person did, for each kind of memory; and the count."""
    f, dt, y = simulate(W, cards, steps, seed); U = len(W)
    f, dt, y = (torch.tensor(x).reshape(U * cards, *x.shape[2:]) for x in (f, dt, y))
    P = B.unpack(raw); b = B.prior(P, f, torch.softmax(dmix, 0)); ll = 0; per = []
    for s in range(steps):
        p, b = B.step(b, dt[:, s], y[:, s], P); p = p.clamp(1e-4, 1 - 1e-4)
        l = y[:, s:s+1] * p.log() + (1 - y[:, s:s+1]) * (1 - p).log(); ll = ll + l; per.append((p.detach(), y[:, s]))
    return ll.reshape(U, cards, K).sum(1), U * cards * steps, per

t0 = time.time(); it = 0; best = None
while time.time() - t0 < secs:
    it += 1; u = train[rng.choice(len(train), 96, replace=False)]
    frac = (time.time() - t0) / secs
    for g, base in zip(opt.param_groups, (0.05, 0.03)): g["lr"] = base * (0.5 * (1 + math.cos(math.pi * frac)) + 0.02)
    ll, n, _ = loglik(u, 8, 8, it)
    loss = -torch.logsumexp(ll + torch.log_softmax(mix, 0), 1).sum() / n
    opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_([raw, mix, dmix], 1.0); opt.step()
    if it % 40 == 0: print(f"{time.time()-t0:5.0f}s it {it} loss {loss.item():.4f}", flush=True)

with torch.no_grad():
    ll, n, per = loglik(held, 16, 8, 10**6)
    print("held-out loss, one kind for all", -(torch.logsumexp(ll + torch.log_softmax(mix, 0), 1).sum() / n).item(), " best kind per person", -(ll.max(1).values.sum() / n).item())
    P = B.unpack(raw); pi = torch.softmax(mix, 0)
    kinds = [{**{k: round(P[k][i].item(), 4) for k in B.NAMES}, "weight": round(pi[i].item(), 4)} for i in range(K)]
    kinds.sort(key=lambda k: -k["weight"])
    json.dump({"grid": {"n": B.N_S, "lo": B.S_LO, "hi": B.S_HI}, "difficulty": [round(x, 4) for x in torch.softmax(dmix, 0).tolist()], "kinds": kinds}, open(out, "w"), indent=1)
    for k in kinds: print(k)
