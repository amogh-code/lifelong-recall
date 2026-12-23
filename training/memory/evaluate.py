"""How well does each memory model call real people's answers before they give them?

Nothing is fitted here. Every model starts cold: published defaults for the others, our
fitted "kinds of memory" for ours. Ours may only learn from what that person did on earlier days.
usage: evaluate.py kinds.json maimemo|maimemo-vague|duolingo path
"""
import sys, os, json, time, numpy as np, torch
sys.path.insert(0, os.path.dirname(__file__))
import belief as B, realdata as D, baselines as X

torch.set_num_threads(int(os.environ.get("THREADS", "4")))
kinds, which, path = sys.argv[1:4]; J = json.load(open(kinds))

def params(J):
    P = {k: torch.tensor([x[k] for x in J["kinds"]])[:, None, None] for k in B.NAMES}
    return P, torch.tensor([x["weight"] for x in J["kinds"]]), torch.tensor(J["difficulty"])

def replay(d, J):
    """Run every fact's history once -> chance of recall before each review, per kind of memory [N, T, K]."""
    P, pi, dw = params(J); N, T = d["dt"].shape; pk = np.full((N, T, len(pi)), np.nan, np.float32); order = np.argsort(-d["n"], kind="stable")
    with torch.inference_mode():
        for a in range(0, N, 4096):
            idx = order[a:a + 4096]; n = d["n"][idx]; b = B.prior(P, torch.tensor(d["first"][idx]), dw); dt = torch.tensor(d["dt"][idx]); y = torch.tensor(d["y"][idx])
            for t in range(n.max()):
                m = int((n > t).sum()); p, b = B.step(b[:m], dt[:m, t], y[:m, t], P); pk[idx[:m], t] = p.numpy()
    return pk

def ours(d, J, pk, learn=True):
    pi = np.array([x["weight"] for x in J["kinds"]]); K = len(pi)
    ok = ~np.isnan(pk[..., 0]); i, t = np.nonzero(ok); u = d["u"][i]; when = np.floor(d["when"][i, t]); y = d["y"][i, t]; q = np.clip(pk[i, t], 1e-5, 1 - 1e-5)
    order = np.lexsort((when, u)); u, when, y, q = u[order], when[order], y[order], q[order]
    ll = np.where(y[:, None] > .5, np.log(q), np.log1p(-q)); lw = np.log(pi)
    newu = np.r_[True, u[1:] != u[:-1]]; newday = newu | np.r_[True, when[1:] != when[:-1]]
    cum = np.vstack([np.zeros((1, K)), np.cumsum(ll, 0)]); ds = np.maximum.accumulate(np.where(newday, np.arange(len(u)), 0)); us = np.maximum.accumulate(np.where(newu, np.arange(len(u)), 0))
    lp = lw + (cum[ds] - cum[us]) * learn; lp -= lp.max(1, keepdims=True); W = np.exp(lp); W /= W.sum(1, keepdims=True)
    return {"u": u, "y": y, "p": (W * q).sum(1), "seen": ds - us, "order": (i[order], t[order]), "W": W}     # seen = answers given before today

def auc(y, p):
    r = np.argsort(np.argsort(p, kind="stable"), kind="stable") + 1.0; a = y.sum(); b = len(y) - a; return (r[y > .5].sum() - a * (a + 1) / 2) / (a * b)
def loss(y, p): p = np.clip(p, 1e-5, 1 - 1e-5); return -(y * np.log(p) + (1 - y) * np.log1p(-p))
def calib(y, p):
    b = np.clip((p * 20).astype(int), 0, 19); n = np.bincount(b, minlength=20); e = np.abs(np.bincount(b, y, 20) - np.bincount(b, p, 20)); return e.sum() / n.sum()

if __name__ == "__main__":
    t0 = time.time(); d = D.duolingo(path, share=float(os.environ.get("SHARE", "0.05"))) if which == "duolingo" else D.maimemo(path, which.endswith("vague"), share=float(os.environ.get("SHARE", "1")))
    pk = replay(d, J); o = ours(d, J, pk); i, t = o["order"]; y, u, seen = o["y"], o["u"], o["seen"]
    preds = {"Ours": o["p"], "Ours, no learning about the person": ours(d, J, pk, False)["p"]}
    for name, f in (("FSRS-7 defaults", X.fsrs7), ("FSRS-6 defaults", X.fsrs6), ("SBD defaults", X.sbd)): preds[name] = f(d["gfirst"], np.maximum(d["dt"], 0.001), d["g"])[i, t]
    c = np.r_[0, np.cumsum(y)]; ds = np.arange(len(y)) - 0; us = np.maximum.accumulate(np.where(np.r_[True, u[1:] != u[:-1]], np.arange(len(u)), 0)); base = y.mean()
    preds["Running average"] = (c[us + seen] - c[us] + 8 * base) / (seen + 8)
    L = {k: loss(y, p) for k, p in preds.items()}; bands = [(0, 50), (50, 200), (200, 1000), (1000, 10**9)]
    print(f"{which}: {len(np.unique(u))} people, {len(y)} reviews, recalled {y.mean():.3f}  ({time.time()-t0:.0f}s)")
    print(f"{'':38s} {'log loss':>9s} {'AUC':>6s} {'calib':>6s}   " + " ".join(f"{a}-{b if b < 1e8 else ''}".rjust(9) for a, b in bands))
    res = {}
    for k, p in preds.items():
        row = [L[k][(seen >= a) & (seen < b)].mean() for a, b in bands]; res[k] = {"loss": float(L[k].mean()), "auc": float(auc(y, p)), "calib": float(calib(y, p)), "bands": [float(x) for x in row]}
        print(f"{k:38s} {L[k].mean():9.4f} {auc(y, p):6.3f} {calib(y, p):6.3f}   " + " ".join(f"{x:9.4f}" for x in row))
    uu, inv = np.unique(u, return_inverse=True); cnt = np.bincount(inv); rng = np.random.default_rng(0)
    for k in ("FSRS-7 defaults", "FSRS-6 defaults", "SBD defaults"):
        diff = np.bincount(inv, L[k] - L["Ours"]); bs = [diff[s].sum() / cnt[s].sum() for s in rng.integers(0, len(uu), (1000, len(uu)))]
        print(f"  {k} minus ours: {np.mean(bs):+.4f}  95% [{np.percentile(bs, 2.5):+.4f}, {np.percentile(bs, 97.5):+.4f}]"); res[k]["minus_ours"] = [float(np.mean(bs)), float(np.percentile(bs, 2.5)), float(np.percentile(bs, 97.5))]
    if len(sys.argv) > 4: json.dump({"people": len(uu), "reviews": len(y), "recalled": float(y.mean()), "models": res, "bands": bands}, open(sys.argv[4], "w"), indent=1)
