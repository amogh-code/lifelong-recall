"""Published models we compare against, with the default numbers their authors ship.

Re-implemented from the formulas in github.com/open-spaced-repetition/srs-benchmark
(FSRS-6, FSRS-7, SBD) so all of them see exactly the same histories as ours.
Every function takes gfirst [N], dt [N,T], g [N,T] (1 again, 2 hard, 3 good, 4 easy)
and returns the predicted chance of recall before each review, [N,T].
"""
import numpy as np

F6 = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542]

def fsrs6(gf, dt, g, w=F6):
    w = np.array(w); N, T = dt.shape; S = w[np.clip(gf, 1, 4) - 1].astype(float); D = np.clip(w[4] - np.exp(w[5] * (gf - 1)) + 1, 1, 10); D4 = np.clip(w[4] - np.exp(w[5] * 3) + 1, 1, 10)
    dec = -w[20]; fac = 0.9 ** (1 / dec) - 1; P = np.zeros((N, T))
    for t in range(T):
        R = (1 + fac * dt[:, t] / S) ** dec; P[:, t] = R; r = np.maximum(g[:, t], 1); ok = r > 1
        up = S * (1 + np.exp(w[8]) * (11 - D) * S ** -w[9] * np.expm1(w[10] * (1 - R)) * np.where(r == 2, w[15], 1) * np.where(r == 4, w[16], 1))
        dn = np.minimum(w[11] * D ** -w[12] * ((S + 1) ** w[13] - 1) * np.exp(w[14] * (1 - R)), S / np.exp(w[17] * w[18]))
        same = dt[:, t] < 1; sinc = np.exp(w[17] * (r - 3 + w[18])) * S ** -w[19]; sm = S * np.where(ok, np.maximum(sinc, 1), sinc)
        S = np.clip(np.where(same, sm, np.where(ok, up, dn)), 0.001, 36500)
        D = np.clip(w[7] * D4 + (1 - w[7]) * (D - w[6] * (r - 3) * (10 - D) / 9), 1, 10)
    return P

F7 = [0.1104, 2.2395, 3.9221, 11.7841, 6.1686, 0.6457, 3.6807, 1.9795, 0.0, 1.3826, 0.7024, 0.5999, 0.8146, 0.6398, 1.0, 1.3207, 0.6707, 3.8668, 0.4416, 0.0934, 1.8631, 0.6162, 1.0869, 0.1567, 0.0801, 0.2421, 0.9464, 0.1433, 0.7145, 0.0, 0.5667, 0.3734, 0.5333, 0.3048]

def fsrs7(gf, dt, g, w=F7):
    w = np.array(w); N, T = dt.shape; P = np.zeros((N, T)); initD = lambda r: w[4] - np.exp(w[5] * (r - 1)) + 1
    S = w[np.clip(gf, 1, 4) - 1].astype(float); Z = 0.8 * S; D = np.clip(initD(gf), 1, 10); cl = lambda s: np.clip(s, 0.0001, 36500)
    def r1(t, z):
        d = -np.clip(w[23] * z ** (w[33] - 0.3), 0.01, 0.95); f = np.exp(np.minimum(np.log(w[25]) / d, 60)) - 1; return (t / z * f + 1) ** d
    def nxt(s, D, R, r, k):
        dn = np.minimum(s, w[k + 3] * ((s + 1) ** w[k + 4] - 1) * np.exp((1 - R) * w[k + 5]))
        up = np.maximum(dn, s * (1 + np.exp(w[k] - 1.5) * (11 - D) * s ** -w[k + 1] * np.expm1((1 - R) * w[k + 2]) * np.where(r == 2, w[k + 6], 1) * np.where(r == 4, w[k + 7], 1)))
        return np.where(r > 1, up, dn)
    for t in range(T):
        d = dt[:, t]; a = r1(d, Z); d2 = -np.clip(w[24], 0.01, 0.95); b = (d / S * (w[26] ** (1 / d2) - 1) * np.exp((D - 5) * (w[32] - 0.3)) + 1) ** d2
        w1 = w[27] * Z ** -w[29]; w2 = w[28] * S ** w[30] * np.exp((D - 5) * (w[31] - 0.5)); R = (w1 * a + w2 * b) / (w1 + w2) * (1 - 2e-5) + 1e-5; P[:, t] = R
        r = np.maximum(g[:, t], 1); nS = nxt(S, D, R, r, 7); nZ = nxt(Z, D, a, r, 15); nZ = np.where(r == 1, np.minimum(nZ, 0.8 * nS), nZ)
        dd = -w[6] * (r - 3); dd = np.where(r == 1, dd * (R + 0.1), dd); D = np.clip(0.01 * initD(4) + 0.99 * (D + dd * (10 - D) / 9), 1, 10); S, Z = cl(nS), cl(nZ)
    return P

SB = [-2.803101, 1.386926, 1.739235, -1.819954, 0.529839, -0.886052, -1.393709]

def sbd(gf, dt, g, w=SB):
    lo, hi, rho = w[0], w[1], (w[1] - w[0]) / 3; N, T = dt.shape; P = np.zeros((N, T)); ls = lo + (hi - lo) * (gf - 1) / 3; gi = gf - 1.0; n = np.maximum(0, (3 - gf) / 2)
    beta = lambda n: np.exp(w[3] + w[4] * np.log(np.exp(w[6]) + n))
    for t in range(T):
        la = np.logaddexp(np.log(np.maximum(dt[:, t], 1e-9)) / w[2], 0.5 * (2 * w[5] / w[2] - gi * rho + ls)); R = np.clip(np.exp(-beta(n) * np.logaddexp(0, la - ls)), 1e-6, 1 - 1e-6); P[:, t] = R
        r = np.maximum(g[:, t], 1); s = np.exp(ls); sn = np.where(r > 1.5, s * np.exp(np.clip(-np.log(R) / beta(n), -30, 30)), s * np.exp(w[4] * np.log(np.maximum(1 - R, 1e-9))))
        ls = np.clip(np.log(np.maximum(sn, 1e-9)), -6.9078, 10.505); n = np.clip(n + np.maximum(0, (3 - r) / 2), 0, 50); gi = r - 1.0
    return P
