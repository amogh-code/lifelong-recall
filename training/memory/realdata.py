"""Two real review logs, used only for testing (both are CC BY-NC, so nothing we ship is fitted on them).

  duolingo  13 million Duolingo practice records, Settles & Meeder 2016
  maimemo   712,056 study-day records of 3,945 new MaiMemo users, September-November 2025
Each comes back as flat arrays of facts: who, first pass?, day of first sight, gaps, outcomes, dates.
"""
import numpy as np, pandas as pd

def maimemo(path, vague_is_pass=False, cap=12, share=1.0):
    d = pd.read_csv(path, sep="\t", usecols=["user_id", "card_id", "study_date", "repeat_long", "first_response_inday", "first_response_time_inday"])
    if share < 1: d = d[d.user_id.isin(set(pd.Series(d.user_id.unique()).sample(frac=share, random_state=0)))]
    d = d[d.first_response_inday.isin([1, 2, 3])].copy()          # 4 means "already mastered, never show again"
    d["u"] = d.user_id.astype("category").cat.codes; d["day"] = (pd.to_datetime(d.study_date) - pd.Timestamp("2025-09-01")).dt.days
    d["g"] = d.first_response_inday; d = d.sort_values(["u", "card_id", "day"]).drop_duplicates(["u", "card_id", "day"])
    return pack(d, "card_id", lambda g: (g == 1) | ((g == 2) & vague_is_pass), cap, need_first=True, gmap=np.array([0, 3, 2 if vague_is_pass else 1, 1]))

def duolingo(path, share=0.05, cap=20, seed=0):
    d = pd.read_csv(path, usecols=["timestamp", "delta", "user_id", "lexeme_id", "history_seen", "history_correct", "session_seen", "session_correct"])
    users = pd.Series(d.user_id.unique()).sample(frac=share, random_state=seed); d = d[d.user_id.isin(set(users))].copy()
    d["u"] = d.user_id.astype("category").cat.codes; d = d.sort_values(["u", "lexeme_id", "timestamp"])
    first = d.groupby(["u", "lexeme_id"]).history_seen.transform("first"); d = d[first <= 3].copy()     # words met recently enough to know their whole story
    d["day"] = d.timestamp / 86400.0; d["g"] = np.where(d.session_correct == d.session_seen, 3, 1)
    h = d.drop_duplicates(["u", "lexeme_id"]).copy()                    # turn what happened before the window into a first sighting
    h["day"] = h.day - h.delta / 86400.0; h["g"] = np.where(h.history_correct == h.history_seen, 3, 1)
    d = pd.concat([h, d]).sort_values(["u", "lexeme_id", "day"], kind="stable")
    return pack(d, "lexeme_id", lambda g: g == 3, cap, need_first=False, gmap=np.array([0, 1, 2, 3]))

def pack(d, key, passed, cap, need_first, gmap):
    """-> dict with u [N], first [N], n [N], dt/y/when/grade [N, cap]"""
    cid = d.groupby(["u", key], sort=False).ngroup().values; pos = d.groupby(["u", key], sort=False).cumcount().values
    keep = pos <= cap; d, cid, pos = d[keep], cid[keep], pos[keep]
    if need_first:
        ok = np.zeros(cid.max() + 1, bool); ok[cid[(pos == 0) & (d.repeat_long.values == 1)]] = True
        m = ok[cid]; d, cid, pos = d[m], cid[m], pos[m]
    N = cid.max() + 1; day = np.full((N, cap + 1), np.nan); g = np.zeros((N, cap + 1), int); u = np.zeros(N, int)
    day[cid, pos] = d.day.values; g[cid, pos] = d.g.values; u[cid] = d.u.values
    n = (g > 0).sum(1) - 1; m = n >= 1; day, g, u, n = day[m], g[m], u[m], n[m]
    y = passed(g).astype(np.float32); gm = gmap[g]
    return {"u": u, "first": y[:, 0], "gfirst": gm[:, 0], "n": n, "dt": np.nan_to_num(np.diff(day, axis=1), nan=1.0).astype(np.float32), "y": y[:, 1:], "g": gm[:, 1:], "when": day[:, 1:]}
