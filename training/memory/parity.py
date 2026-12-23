"""Writes a few made-up histories and what the fitting code says about them, so the app's copy of the maths can be checked against it.
usage: parity.py ../../src/engine/kinds.json ../../test/parity.json"""
import sys, os, json, torch
sys.path.insert(0, os.path.dirname(__file__)); import belief as B
J = json.load(open(sys.argv[1])); torch.set_default_dtype(torch.float64)
B.GRID = B.S_LO + B.STEP * torch.arange(B.N_S, dtype=torch.float64); B.HARD = B.HARD.double()
P = {k: torch.tensor([x[k] for x in J["kinds"]])[:, None, None] for k in B.NAMES}; dw = torch.tensor(J["difficulty"]); g = torch.Generator().manual_seed(3); out = []
for i in range(12):
    first = i % 2; b = B.prior(P, torch.tensor([float(first)]), dw); days = [round(float(10 ** (torch.rand(1, generator=g) * 4 - 1.5)), 4) for _ in range(6)]; ok = [int(torch.rand(1, generator=g) < 0.7) for _ in range(6)]; ps = []
    for t, y in zip(days, ok):
        p, b = B.step(b, torch.tensor([t]), torch.tensor([float(y)]), P); ps.append(p[0].tolist())
    out.append({"first": first, "days": days, "ok": ok, "p": ps})
json.dump(out, open(sys.argv[2], "w"))
