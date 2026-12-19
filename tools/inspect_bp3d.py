import json
import os
import urllib.request

raw = r"I:\My Drive\MediBridge 3D\MediBridge3D_Antigravity\tools\raw_3d"
parts = {}
with open(os.path.join(raw, "bp3d_parts_list_e.txt"), encoding="utf-8") as f:
    for line in f:
        p = line.strip().split("\t")
        if len(p) >= 2:
            parts[p[0]] = p[1]

req = urllib.request.Request(
    "https://api.github.com/repos/Kevin-Mattheus-Moerman/BodyParts3D/contents/assets/BodyParts3D_data/stl",
    headers={"User-Agent": "MediBridge3D-Builder"},
)
with urllib.request.urlopen(req) as resp:
    files = json.loads(resp.read().decode())

with open(os.path.join(raw, "bp3d_stl_index.json"), "w", encoding="utf-8") as out:
    json.dump(
        [
            {"code": f["name"][:-4], "file": f["name"], "size": f["size"], "label": parts.get(f["name"][:-4], "")}
            for f in files
            if f["name"].endswith(".stl")
        ],
        out,
        indent=2,
    )

stl_map = {f["name"][:-4]: (f["name"], f["size"]) for f in files if f["name"].endswith(".stl")}
terms = [
    "heart", "ventricle", "stomach", "spleen", "kidney", "bladder", "upper lobe",
    "gallbladder", "small intestine", "duodenum", "appendix", "trachea", "esophagus",
    "frontal bone", "parietal", "occipital", "temporal bone", "hip bone", "sacrum",
    "manubrium", "patella", "rectus femoris", "vastus", "biceps femoris", "sternocostal part of",
    "brain", "cerebr", "liver", "pancreas", "colon"
]
for code, (fname, size) in sorted(stl_map.items()):
    name = parts.get(code, "").lower()
    if any(t in name for t in terms) and len(name) < 52:
        print(f"{code:14s} | {parts.get(code, '?'):52s} | {size//1024:5d} KB")
