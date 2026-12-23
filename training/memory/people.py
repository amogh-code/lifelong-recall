"""Turn 9,999 published FSRS-6 fits into simulated review histories.

The Open Spaced Repetition project fitted its FSRS-6 model to the real review logs of ten
thousand Anki users and published every user's 21 numbers (github.com/open-spaced-repetition/
srs-benchmark). The raw logs are gated; the fits are not. We replay each person's fit to get
histories to learn from, and never look at the two real datasets we test on.
"""
import json, numpy as np

def load(path):
    rows = [json.loads(l) for l in open(path)]
    W = np.array([r["parameters"]["0"] for r in rows], np.float64); n = np.array([r["size"] for r in rows])
    return W[n > 800]

def simulate(W, cards, steps, seed=0):
    """-> first [U,C] pass?, dt [U,C,T] days, y [U,C,T] pass?"""
    rng = np.random.default_rng(seed); U = len(W); w = W[:, None, :]; sh = (U, cards)
    # first encounter: missed 35%, hard 10%, fine 45%, easy 10%
    g = rng.choice([1, 2, 3, 4], p=[.35, .10, .45, .10], size=sh)
    S = np.take_along_axis(W, g - 1, 1); D = np.clip(w[..., 4] - np.exp(w[..., 5] * (g - 1)) + 1, 1, 10)
    D04 = np.clip(w[..., 4] - np.exp(w[..., 5] * 3) + 1, 1, 10)
    decay = -w[..., 20]; fac = 0.9 ** (1 / decay) - 1
    first = (g > 1).astype(np.float32); dts, ys = [], []
    for _ in range(steps):
        near = S * np.exp(rng.normal(0.1, 1.1, sh)); wide = np.exp(rng.uniform(np.log(0.8), np.log(700), sh))
        dt = np.clip(np.where(rng.random(sh) < 0.7, near, wide), 0.7, 3000).round(); dt = np.maximum(dt, 1)
        R = (1 + fac * dt / S) ** decay; y = rng.random(sh) < R
        g = np.where(y, rng.choice([2, 3, 4], p=[.10, .80, .10], size=sh), 1)
        hard = np.where(g == 2, w[..., 15], 1.0); easy = np.where(g == 4, w[..., 16], 1.0)
        up = S * (1 + np.exp(w[..., 8]) * (11 - D) * S ** (-w[..., 9]) * np.expm1(w[..., 10] * (1 - R)) * hard * easy)
        dn = w[..., 11] * D ** (-w[..., 12]) * ((S + 1) ** w[..., 13] - 1) * np.exp(w[..., 14] * (1 - R))
        dn = np.minimum(dn, S / np.exp(w[..., 17] * w[..., 18]))
        S = np.clip(np.where(y, up, dn), 0.001, 36500)
        dD = -w[..., 6] * (g - 3); D = D + dD * (10 - D) / 9; D = np.clip(w[..., 7] * D04 + (1 - w[..., 7]) * D, 1, 10)
        dts.append(dt); ys.append(y)
    return first, np.stack(dts, -1).astype(np.float32), np.stack(ys, -1).astype(np.float32)
