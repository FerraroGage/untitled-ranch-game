"""Download Poly Haven assets in parallel. Usage: fetch_ph.py OUT kind:id[:res] ...
kind = model | texture | hdri | modeltex (a model's textures only) | alpha (a model's cut-out picture)"""
import hashlib, json, pathlib, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
UA = {"User-Agent": "game-asset-fetcher/1.0"}
out = pathlib.Path(sys.argv[1]).resolve()
def get(u):
    assert u.startswith(("https://api.polyhaven.com/", "https://dl.polyhaven.org/")), u
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120).read()
def put(rel, info):
    p = (out / rel).resolve(); assert p.is_relative_to(out)
    if p.exists() and p.stat().st_size == info["size"]: return
    d = get(info["url"])
    if info.get("md5") and hashlib.md5(d).hexdigest() != info["md5"]: raise RuntimeError("bad md5 " + rel)
    p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(d)
def one(spec):
    kind, id_, *r = spec.split(":"); res = r[0] if r else "1k"
    try:
        info = json.loads(get(f"https://api.polyhaven.com/info/{id_}")); f = json.loads(get(f"https://api.polyhaven.com/files/{id_}"))
        jobs = []
        if kind == "texture":
            for k, n in {"Diffuse": "color", "nor_gl": "normal", "arm": "arm", "Displacement": "height"}.items():
                if k in f: jobs.append((f"textures/{id_}/{n}.jpg", f[k][res]["jpg"]))
        elif kind == "alpha": jobs += [(f"alpha/{id_}{k[len('Alpha'):].lower() if k.startswith('Alpha') else '_' + k}_{res}.png", f[k][res]["png"]) for k in f if "alpha" in k.lower() and res in f[k] and "png" in f[k][res]]
        elif kind == "hdri": jobs.append((f"hdri/{id_}.hdr", f["hdri"][res]["hdr"]))
        else:
            m = f["gltf"][res]["gltf"]
            if kind == "model": jobs.append((f"models/{id_}/{id_}.gltf", m))
            for rel, p in m.get("include", {}).items():
                if kind == "model" or not rel.endswith(".bin"): jobs.append((f"models/{id_}/{rel}", p))
        for j in jobs: put(*j)
        return dict(name=info.get("name", id_), author=", ".join(info.get("authors", {})), license="CC0", link=f"https://polyhaven.com/a/{id_}", id=id_)
    except Exception as e: print("FAIL", spec, repr(e)); return None
with ThreadPoolExecutor(8) as ex: res = [r for r in ex.map(one, sys.argv[2:]) if r]
c = out / "credits.json"; old = json.loads(c.read_text("utf-8")) if c.exists() else {}
for r in res: old[r["id"]] = r
c.write_text(json.dumps(old, indent=1, ensure_ascii=False), "utf-8"); print("ok", len(res), "of", len(sys.argv) - 2)
