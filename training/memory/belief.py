"""The memory model, in PyTorch, for fitting. The app runs the same maths in engine/src/memory/belief.ts.

What is unusual here: a memory is not one number, it is a spread of possibilities. For every
fact we hold a probability for each (kind of memory, how hard the fact is, how durable it is).
Every answer reweights that spread by Bayes' rule and then moves it, so
  - one lucky guess barely moves it, a hard recall after a year moves it a lot
  - difficulty is never guessed with a formula, it is inferred from what happened
  - "which kind of memory does this person have" sharpens from the very first answers
"""
import math, torch
import torch.nn.functional as F

N_S = 48; S_LO = math.log(0.02); S_HI = math.log(60000.0)
STEP = (S_HI - S_LO) / (N_S - 1)
GRID = S_LO + STEP * torch.arange(N_S)
HARD = torch.tensor([-1.0, 0.0, 1.0]); N_D = 3
SPREAD = [(-math.sqrt(3), 1 / 6), (0.0, 2 / 3), (math.sqrt(3), 1 / 6)]     # three-point stand-in for a bell curve

# name: (start, low, high) in natural units; each is squashed into its range while fitting
PARAMS = {
    "alpha":  (0.18, 0.05, 0.9),    # how flat the tail of forgetting is
    "mu_p":   (1.1, -3.0, 6.0),     # log durability after a first pass
    "sd_p":   (1.0, 0.1, 2.5),
    "mu_f":   (-1.0, -3.8, 4.0),    # log durability after a first miss (the answer was then shown)
    "sd_f":   (1.0, 0.1, 2.5),
    "gain":   (1.7, 0.2, 4.0),      # log of the overall boost from a successful recall
    "sat":    (0.15, 0.0, 0.7),     # durable memories gain relatively less
    "space":  (1.0, 0.05, 3.5),     # the spacing effect: recalling when nearly forgotten helps more
    "dspread":(0.6, 0.0, 2.0),      # how much facts differ in difficulty
    "noise":  (0.35, 0.05, 1.2),    # luck in how well a recall sticks
    "lapse":  (0.6, -3.5, 3.5),     # log durability after forgetting
    "keep":   (0.3, 0.0, 0.95),     # how much of the old durability survives a lapse
    "dlapse": (0.2, 0.0, 1.5),      # hard facts restart lower
}
NAMES = list(PARAMS)

def unpack(raw):
    """raw [K, P] -> dict of [K, 1, 1] tensors in natural units."""
    out = {}
    for i, n in enumerate(NAMES):
        _, lo, hi = PARAMS[n]; out[n] = (lo + (hi - lo) * torch.sigmoid(raw[:, i]))[:, None, None]
    return out

def start(K, jitter=0.5, seed=0):
    g = torch.Generator().manual_seed(seed); rows = []
    for n in NAMES:
        s, lo, hi = PARAMS[n]; p = (s - lo) / (hi - lo); rows.append(torch.full((K,), math.log(p / (1 - p))) + jitter * torch.randn(K, generator=g))
    return torch.stack(rows, 1)

def curve(t, logS, alpha):
    """Chance of recalling after t days. By definition 0.9 when t equals the durability S."""
    f = torch.exp(-torch.log(torch.tensor(0.9)) / alpha) - 1
    return torch.exp(-alpha * torch.log1p(f * t * torch.exp(-logS)))

def prior(P, first_pass, dw):
    """Spread over [K, D, S] right after the first encounter. first_pass: [B] in {0,1}."""
    g = GRID.to(first_pass.device)
    def bell(mu, sd):
        q = torch.exp(-0.5 * ((g - mu) / sd) ** 2) + 1e-12; return q / q.sum(-1, keepdim=True)
    hard = HARD[None, :, None]
    bp = bell(P["mu_p"] - 0.5 * P["dspread"] * hard, P["sd_p"]); bf = bell(P["mu_f"] - 0.5 * P["dspread"] * hard, P["sd_f"])
    # a first miss is also evidence that the fact is a hard one
    wp = dw * torch.tensor([1.2, 1.0, 0.8]); wf = dw * torch.tensor([0.7, 1.0, 1.3])
    bp = bp * (wp / wp.sum())[None, :, None]; bf = bf * (wf / wf.sum())[None, :, None]
    fp = first_pass[:, None, None, None]
    return fp * bp[None] + (1 - fp) * bf[None]

def move(b, target):
    """Push the mass of every cell to `target` (a log durability), sharing it between neighbours."""
    x = ((target - S_LO) / STEP).clamp(0, N_S - 1 - 1e-4); lo = x.floor(); w = x - lo; lo = lo.long()
    out = torch.zeros_like(b); lo = lo.expand_as(b); w = w.expand_as(b)
    out = out.scatter_add(-1, lo, b * (1 - w)); return out.scatter_add(-1, lo + 1, b * w)

def step(b, t, y, P, guess=0.0, slip=0.01):
    """One question. b [B,K,D,S] (each sums to 1), t [B] days since last seen, y [B] outcome.
    Returns chance of a right answer per kind of memory [B,K], and the new spread."""
    g = GRID[None, None, None, :]; tt = t[:, None, None, None]
    A = {k: v[None] for k, v in P.items()}
    R = curve(tt, g, A["alpha"]); pr = guess + (1 - guess - slip) * R
    p = (b * pr).sum((-1, -2))
    yy = y[:, None, None, None]; like = yy * pr + (1 - yy) * (1 - pr)
    post = b * like; post = post / post.sum((-1, -2), keepdim=True).clamp_min(1e-12)
    hard = HARD[None, None, :, None]
    boost = torch.exp(A["gain"] - A["dspread"] * hard - A["sat"] * g) * torch.expm1(A["space"] * (1 - R))
    up = g + torch.log1p(boost)
    down = torch.minimum(A["lapse"] - A["dlapse"] * hard + A["keep"] * g, g)
    target = yy * up + (1 - yy) * down
    new = sum(q * move(post, target + z * A["noise"]) for z, q in SPREAD)
    return p, new
