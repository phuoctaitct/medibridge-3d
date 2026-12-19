"""
Download curated BodyParts3D (DBCLS, CC BY-SA 2.1 Japan) anatomical STL meshes,
verify coordinate orientation, decimate cleanly via pure-NumPy spatial vertex
clustering for mobile WebGL performance, align to the MakeHuman surface envelope,
and export:
  - web/public/models/organs.glb
  - web/public/models/skeleton.glb
  - web/public/models/muscles.glb
  - web/public/models/ASSET_MANIFEST.json
"""

import hashlib
import json
import os
import struct
import urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np

ROOT = r"I:\My Drive\MediBridge 3D\MediBridge3D_Antigravity"
RAW_DIR = os.path.join(ROOT, "tools", "raw_3d")
STL_DIR = os.path.join(RAW_DIR, "bp3d_stl")
OUT_DIR = os.path.join(ROOT, "web", "public", "models")
os.makedirs(STL_DIR, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

BP3D_BASE = "https://raw.githubusercontent.com/Kevin-Mattheus-Moerman/BodyParts3D/main/assets/BodyParts3D_data/stl"

# Curated anatomical structures from BodyParts3D (FMA ID, node_id, vi, en, region_id, RGB linear, voxel_mm)
ORGANS = [
    ("FMA7274", "organ__heart", "Tim", "Heart", "l_chest", (0.58, 0.08, 0.10), 4.5),
    ("FMA7333", "organ__r_lung_upper", "Phổi phải (thùy trên)", "Right lung (upper)", "r_chest", (0.72, 0.36, 0.38), 5.0),
    ("FMA7383", "organ__r_lung_mid", "Phổi phải (thùy giữa)", "Right lung (middle)", "r_chest", (0.72, 0.36, 0.38), 5.0),
    ("FMA7337", "organ__r_lung_lower", "Phổi phải (thùy dưới)", "Right lung (lower)", "r_chest", (0.72, 0.36, 0.38), 5.0),
    ("FMA7370", "organ__l_lung_upper", "Phổi trái (thùy trên)", "Left lung (upper)", "l_chest", (0.72, 0.36, 0.38), 5.0),
    ("FMA7371", "organ__l_lung_lower", "Phổi trái (thùy dưới)", "Left lung (lower)", "l_chest", (0.72, 0.36, 0.38), 5.0),
    ("FMA7394", "organ__trachea", "Khí quản", "Trachea", "neck", (0.76, 0.64, 0.56), 4.0),
    ("FMA7197", "organ__liver", "Gan", "Liver", "r_upper_abd", (0.42, 0.11, 0.09), 5.5),
    ("FMA7202", "organ__gallbladder", "Túi mật", "Gallbladder", "r_upper_abd", (0.14, 0.40, 0.16), 3.0),
    ("FMA7148", "organ__stomach", "Dạ dày", "Stomach", "epigastrium", (0.68, 0.34, 0.28), 4.5),
    ("FMA7196", "organ__spleen", "Lách", "Spleen", "l_upper_abd", (0.36, 0.10, 0.22), 4.0),
    ("FMA7198nsn", "organ__pancreas", "Tụy", "Pancreas", "epigastrium", (0.74, 0.58, 0.30), 4.0),
    ("FMA7204", "organ__r_kidney", "Thận phải", "Right kidney", "r_flank", (0.45, 0.14, 0.12), 4.0),
    ("FMA7205", "organ__l_kidney", "Thận trái", "Left kidney", "l_flank", (0.45, 0.14, 0.12), 4.0),
    ("FMA14543nsn", "organ__colon", "Đại tràng", "Colon", "umbilical", (0.66, 0.42, 0.36), 6.0),
    ("FMA7206", "organ__duodenum", "Tá tràng", "Duodenum", "umbilical", (0.70, 0.46, 0.36), 4.0),
    ("FMA15900", "organ__bladder", "Bàng quang", "Urinary bladder", "lower_abd", (0.72, 0.48, 0.34), 4.0),
]

SKELETON = [
    ("FMA52734", "bone__frontal", "Xương trán", "Frontal bone", "head", (0.85, 0.80, 0.70), 5.0),
    ("FMA52748", "bone__mandible", "Xương hàm dưới", "Mandible", "head", (0.85, 0.80, 0.70), 4.0),
    ("FMA7487", "bone__sternum", "Xương ức", "Sternum", "chest", (0.86, 0.81, 0.72), 4.5),
    ("FMA13322", "bone__r_clavicle", "Xương đòn phải", "Right clavicle", "r_shoulder", (0.86, 0.81, 0.72), 4.0),
    ("FMA13323", "bone__l_clavicle", "Xương đòn trái", "Left clavicle", "l_shoulder", (0.86, 0.81, 0.72), 4.0),
    ("FMA7857", "bone__r_rib1", "Xương sườn phải 1", "Right rib 1", "r_chest", (0.84, 0.79, 0.69), 5.0),
    ("FMA7957", "bone__r_rib4", "Xương sườn phải 4", "Right rib 4", "r_chest", (0.84, 0.79, 0.69), 5.5),
    ("FMA8066", "bone__r_rib5", "Xương sườn phải 5", "Right rib 5", "r_chest", (0.84, 0.79, 0.69), 5.5),
    ("FMA8283", "bone__r_rib8", "Xương sườn phải 8", "Right rib 8", "r_upper_abd", (0.84, 0.79, 0.69), 5.5),
    ("FMA7987", "bone__l_rib1", "Xương sườn trái 1", "Left rib 1", "l_chest", (0.84, 0.79, 0.69), 5.0),
    ("FMA8148", "bone__l_rib4", "Xương sườn trái 4", "Left rib 4", "l_chest", (0.84, 0.79, 0.69), 5.5),
    ("FMA8093", "bone__l_rib5", "Xương sườn trái 5", "Left rib 5", "l_chest", (0.84, 0.79, 0.69), 5.5),
    ("FMA8310", "bone__l_rib8", "Xương sườn trái 8", "Left rib 8", "l_upper_abd", (0.84, 0.79, 0.69), 5.5),
    ("FMA12522", "bone__c4", "Đốt sống cổ C4", "Cervical vertebra C4", "neck", (0.83, 0.78, 0.68), 4.0),
    ("FMA9165", "bone__t1", "Đốt sống ngực T1", "Thoracic vertebra T1", "upper_back", (0.83, 0.78, 0.68), 4.0),
    ("FMA9922", "bone__t5", "Đốt sống ngực T5", "Thoracic vertebra T5", "upper_back", (0.83, 0.78, 0.68), 4.5),
    ("FMA9991", "bone__t8", "Đốt sống ngực T8", "Thoracic vertebra T8", "upper_back", (0.83, 0.78, 0.68), 4.5),
    ("FMA10059", "bone__t11", "Đốt sống ngực T11", "Thoracic vertebra T11", "upper_back", (0.83, 0.78, 0.68), 4.5),
    ("FMA13072", "bone__l1", "Đốt sống thắt lưng L1", "Lumbar vertebra L1", "lower_back", (0.83, 0.78, 0.68), 4.5),
    ("FMA13075", "bone__l4", "Đốt sống thắt lưng L4", "Lumbar vertebra L4", "lower_back", (0.83, 0.78, 0.68), 4.5),
    ("FMA13076", "bone__l5", "Đốt sống thắt lưng L5", "Lumbar vertebra L5", "lower_back", (0.83, 0.78, 0.68), 4.5),
    ("FMA16587", "bone__l_hip", "Xương chậu trái", "Left hip bone", "l_hip", (0.85, 0.80, 0.70), 5.5),
    ("FMA23131", "bone__l_humerus", "Xương cánh tay trái", "Left humerus", "l_arm", (0.86, 0.81, 0.72), 5.5),
    ("FMA23465", "bone__l_radius", "Xương quay trái", "Left radius", "l_forearm", (0.86, 0.81, 0.72), 4.5),
    ("FMA23468", "bone__l_ulna", "Xương trụ trái", "Left ulna", "l_forearm", (0.86, 0.81, 0.72), 4.5),
    ("FMA24474", "bone__r_femur", "Xương đùi phải", "Right femur", "r_thigh", (0.86, 0.81, 0.72), 6.0),
    ("FMA24475", "bone__l_femur", "Xương đùi trái", "Left femur", "l_thigh", (0.86, 0.81, 0.72), 6.0),
    ("FMA24478", "bone__l_tibia", "Xương chày trái", "Left tibia", "l_leg", (0.86, 0.81, 0.72), 5.5),
    ("FMA24480", "bone__r_fibula", "Xương mác phải", "Right fibula", "r_leg", (0.86, 0.81, 0.72), 5.0),
    ("FMA24481", "bone__l_fibula", "Xương mác trái", "Left fibula", "l_leg", (0.86, 0.81, 0.72), 5.0),
]

MUSCLES = [
    ("FMA45874", "muscle__r_pec_abd", "Cơ ngực lớn phải", "Right pectoralis major", "r_chest", (0.62, 0.17, 0.14), 5.0),
    ("FMA45875", "muscle__l_pec_abd", "Cơ ngực lớn trái", "Left pectoralis major", "l_chest", (0.62, 0.17, 0.14), 5.0),
    ("FMA34690", "muscle__r_pec_clav", "Cơ ngực lớn phải (phần đòn)", "Right pectoralis major (clavicular)", "r_chest", (0.64, 0.19, 0.15), 5.0),
    ("FMA34691", "muscle__l_pec_clav", "Cơ ngực lớn trái (phần đòn)", "Left pectoralis major (clavicular)", "l_chest", (0.64, 0.19, 0.15), 5.0),
    ("FMA34682", "muscle__r_deltoid", "Cơ delta phải", "Right deltoid", "r_shoulder", (0.66, 0.21, 0.17), 6.0),
    ("FMA34683", "muscle__l_deltoid", "Cơ delta trái", "Left deltoid", "l_shoulder", (0.66, 0.21, 0.17), 6.0),
    ("FMA13409", "muscle__l_scm", "Cơ ức đòn chũm trái", "Left sternocleidomastoid", "neck", (0.63, 0.19, 0.16), 5.5),
    ("FMA13378", "muscle__l_rectus_abd", "Cơ thẳng bụng trái", "Left rectus abdominis", "l_upper_abd", (0.60, 0.16, 0.13), 8.0),
    ("FMA37686", "muscle__r_biceps", "Cơ nhị đầu cánh tay phải", "Right biceps brachii", "r_arm", (0.64, 0.18, 0.15), 6.0),
    ("FMA37687", "muscle__l_biceps", "Cơ nhị đầu cánh tay trái", "Left biceps brachii", "l_arm", (0.64, 0.18, 0.15), 6.0),
    ("FMA33586", "muscle__r_trap", "Cơ thang phải", "Right trapezius", "upper_back", (0.58, 0.15, 0.13), 7.0),
    ("FMA33587", "muscle__l_trap", "Cơ thang trái", "Left trapezius", "upper_back", (0.58, 0.15, 0.13), 7.0),
    ("FMA22328", "muscle__r_glute", "Cơ mông lớn phải", "Right gluteus maximus", "r_hip", (0.59, 0.16, 0.14), 6.5),
    ("FMA22329", "muscle__l_glute", "Cơ mông lớn trái", "Left gluteus maximus", "l_hip", (0.59, 0.16, 0.14), 6.5),
    ("FMA38929", "muscle__l_quad", "Cơ thẳng đùi trái", "Left rectus femoris", "l_thigh", (0.62, 0.18, 0.15), 7.5),
    ("FMA45960", "muscle__r_gastroc", "Cơ bụng chân phải", "Right gastrocnemius", "r_leg", (0.61, 0.17, 0.14), 7.0),
    ("FMA45961", "muscle__l_gastroc", "Cơ bụng chân trái", "Left gastrocnemius", "l_leg", (0.61, 0.17, 0.14), 7.0),
]

# Also check if right hip / right humerus / right tibia / right rectus abdominis / right rectus femoris exist in bp3d_stl_raw.json
def check_extra_bilaterals():
    stls = json.load(open(os.path.join(RAW_DIR, "bp3d_stl_raw.json"), encoding="utf-8-sig"))
    have = {s["file"][:-4] for s in stls}
    parts = {}
    with open(os.path.join(RAW_DIR, "bp3d_parts_list_e.txt"), encoding="utf-8") as f:
        for line in f:
            p = line.strip().split("\t")
            if len(p) >= 2:
                parts[p[0]] = p[1]
    by_name = {v.lower(): k for k, v in parts.items() if k in have}
    extras = [
        ("SKELETON", "right hip bone", "bone__r_hip", "Xương chậu phải", "Right hip bone", "r_hip", (0.85, 0.80, 0.70), 5.5),
        ("SKELETON", "right humerus", "bone__r_humerus", "Xương cánh tay phải", "Right humerus", "r_arm", (0.86, 0.81, 0.72), 5.5),
        ("SKELETON", "right radius", "bone__r_radius", "Xương quay phải", "Right radius", "r_forearm", (0.86, 0.81, 0.72), 4.5),
        ("SKELETON", "right ulna", "bone__r_ulna", "Xương trụ phải", "Right ulna", "r_forearm", (0.86, 0.81, 0.72), 4.5),
        ("SKELETON", "right tibia", "bone__r_tibia", "Xương chày phải", "Right tibia", "r_leg", (0.86, 0.81, 0.72), 5.5),
        ("SKELETON", "occipital bone", "bone__occipital", "Xương chẩm", "Occipital bone", "head", (0.85, 0.80, 0.70), 5.0),
        ("SKELETON", "left parietal bone", "bone__l_parietal", "Xương đỉnh trái", "Left parietal bone", "head", (0.85, 0.80, 0.70), 5.0),
        ("SKELETON", "right parietal bone", "bone__r_parietal", "Xương đỉnh phải", "Right parietal bone", "head", (0.85, 0.80, 0.70), 5.0),
        ("SKELETON", "sacrum", "bone__sacrum", "Xương cùng", "Sacrum", "lower_back", (0.84, 0.79, 0.69), 5.0),
        ("MUSCLES", "right rectus abdominis", "muscle__r_rectus_abd", "Cơ thẳng bụng phải", "Right rectus abdominis", "r_upper_abd", (0.60, 0.16, 0.13), 8.0),
        ("MUSCLES", "right rectus femoris", "muscle__r_quad", "Cơ thẳng đùi phải", "Right rectus femoris", "r_thigh", (0.62, 0.18, 0.15), 7.5),
        ("MUSCLES", "right sternocleidomastoid", "muscle__r_scm", "Cơ ức đòn chũm phải", "Right sternocleidomastoid", "neck", (0.63, 0.19, 0.16), 5.5),
    ]
    for grp, key, nid, vi, en, rid, col, vox in extras:
        if key in by_name:
            target = SKELETON if grp == "SKELETON" else MUSCLES
            target.append((by_name[key], nid, vi, en, rid, col, vox))


def download_stl(fma_code):
    out_path = os.path.join(STL_DIR, f"{fma_code}.stl")
    if os.path.exists(out_path) and os.path.getsize(out_path) > 100:
        return out_path
    url = f"{BP3D_BASE}/{fma_code}.stl"
    req = urllib.request.Request(url, headers={"User-Agent": "MediBridge3D-Builder"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read()
    with open(out_path, "wb") as f:
        f.write(data)
    return out_path


def parse_stl(path):
    """Parse binary or ASCII STL into (N, 3, 3) float32 triangle array."""
    with open(path, "rb") as f:
        data = f.read()
    if len(data) >= 84:
        n_tris = struct.unpack_from("<I", data, 80)[0]
        if 84 + n_tris * 50 == len(data):
            dt = np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("attr", "<u2")])
            arr = np.frombuffer(data, dtype=dt, offset=84, count=n_tris)
            return arr["v"].astype(np.float32)
    # Fallback ASCII STL
    verts = []
    for line in data.decode("utf-8", errors="ignore").splitlines():
        s = line.strip()
        if s.startswith("vertex "):
            p = s.split()
            verts.append((float(p[1]), float(p[2]), float(p[3])))
    arr = np.array(verts, dtype=np.float32)
    return arr.reshape(-1, 3, 3)


def decimate_voxel(tris, voxel_size):
    """Fast pure-NumPy vertex-grid clustering decimation."""
    pts = tris.reshape(-1, 3)
    q = np.floor(pts / voxel_size).astype(np.int64)
    # Hash 3D grid cells uniquely
    _, inv, counts = np.unique(q, axis=0, return_inverse=True, return_counts=True)
    n_cells = len(counts)
    avg_v = np.zeros((n_cells, 3), dtype=np.float64)
    for k in range(3):
        np.add.at(avg_v[:, k], inv, pts[:, k])
    avg_v = (avg_v / counts[:, None]).astype(np.float32)
    new_faces = inv.reshape(-1, 3)
    # Drop degenerate triangles
    valid = (new_faces[:, 0] != new_faces[:, 1]) & (new_faces[:, 1] != new_faces[:, 2]) & (new_faces[:, 0] != new_faces[:, 2])
    new_faces = new_faces[valid]
    if len(new_faces) == 0:
        return avg_v, np.zeros((0, 3), dtype=np.int32)
    # Remove unused vertices
    u, inv2 = np.unique(new_faces.reshape(-1), return_inverse=True)
    return avg_v[u], inv2.reshape(-1, 3).astype(np.int32)


def compute_normals(verts, faces):
    normals = np.zeros_like(verts, dtype=np.float64)
    v0 = verts[faces[:, 0]]
    v1 = verts[faces[:, 1]]
    v2 = verts[faces[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    for k in range(3):
        np.add.at(normals, faces[:, k], fn)
    l = np.linalg.norm(normals, axis=1, keepdims=True)
    l = np.where(l < 1e-12, 1.0, l)
    return (normals / l).astype(np.float32)


def pack_layer_glb(nodes_data, out_path, layer_name):
    buffer_chunks = []
    buffer_views = []
    accessors = []
    meshes = []
    nodes = []
    byte_offset = 0

    def add_bv(data_bytes, target=None):
        nonlocal byte_offset
        pad = (4 - (len(data_bytes) % 4)) % 4
        padded = data_bytes + b"\x00" * pad
        bv = {"buffer": 0, "byteOffset": byte_offset, "byteLength": len(data_bytes)}
        if target is not None:
            bv["target"] = target
        idx = len(buffer_views)
        buffer_views.append(bv)
        buffer_chunks.append(padded)
        byte_offset += len(padded)
        return idx

    materials = [
        {
            "name": f"AnatMat_{layer_name}",
            "pbrMetallicRoughness": {
                "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                "metallicFactor": 0.05,
                "roughnessFactor": 0.48 if layer_name != "skeleton" else 0.65,
            },
            "doubleSided": True,
        }
    ]

    for node_name, pos, norm, col, idx, extras in nodes_data:
        pos = np.ascontiguousarray(pos, dtype=np.float32)
        norm = np.ascontiguousarray(norm, dtype=np.float32)
        col = np.ascontiguousarray(col, dtype=np.float32)
        idx = np.ascontiguousarray(idx, dtype=np.uint32)

        bv_pos = add_bv(pos.tobytes(), 34962)
        bv_norm = add_bv(norm.tobytes(), 34962)
        bv_col = add_bv(col.tobytes(), 34962)
        bv_idx = add_bv(idx.tobytes(), 34963)

        acc_pos = len(accessors)
        accessors.append({
            "bufferView": bv_pos, "componentType": 5126, "count": int(len(pos)), "type": "VEC3",
            "min": [float(x) for x in pos.min(axis=0)], "max": [float(x) for x in pos.max(axis=0)],
        })
        acc_norm = len(accessors)
        accessors.append({"bufferView": bv_norm, "componentType": 5126, "count": int(len(norm)), "type": "VEC3"})
        acc_col = len(accessors)
        accessors.append({"bufferView": bv_col, "componentType": 5126, "count": int(len(col)), "type": "VEC3"})
        acc_idx = len(accessors)
        accessors.append({
            "bufferView": bv_idx, "componentType": 5125, "count": int(len(idx)), "type": "SCALAR",
            "min": [int(idx.min())], "max": [int(idx.max())],
        })

        mesh_idx = len(meshes)
        meshes.append({
            "name": node_name,
            "primitives": [{"attributes": {"POSITION": acc_pos, "NORMAL": acc_norm, "COLOR_0": acc_col}, "indices": acc_idx, "material": 0, "mode": 4}],
        })
        nodes.append({"name": node_name, "mesh": mesh_idx, "extras": extras})

    bin_blob = b"".join(buffer_chunks)
    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "MediBridge3D-AssetBuilder (BodyParts3D DBCLS)",
            "copyright": "BodyParts3D, Copyright (c) 2008 Life Science Integrated Database Center (DBCLS), licensed under CC BY-SA 2.1 Japan",
        },
        "scene": 0,
        "scenes": [{"name": f"MediBridge_{layer_name}", "nodes": list(range(len(nodes)))}],
        "nodes": nodes, "meshes": meshes, "materials": materials,
        "accessors": accessors, "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_blob)}],
    }
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_pad = (4 - (len(json_bytes) % 4)) % 4
    json_chunk = json_bytes + b" " * json_pad
    total_len = 12 + 8 + len(json_chunk) + 8 + len(bin_blob)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_chunk), 0x4E4F534A))
        f.write(json_chunk)
        f.write(struct.pack("<II", len(bin_blob), 0x004E4942))
        f.write(bin_blob)
    sha = hashlib.sha256(open(out_path, "rb").read()).hexdigest()
    return total_len, sha


def main():
    check_extra_bilaterals()
    all_items = ORGANS + SKELETON + MUSCLES
    codes = sorted(set(item[0] for item in all_items))
    print(f"Downloading {len(codes)} BodyParts3D STL meshes in parallel...")
    with ThreadPoolExecutor(max_workers=6) as ex:
        list(ex.map(download_stl, codes))

    # Calibrate BodyParts3D coordinate system using known anatomical landmarks:
    # Frontal bone (superior/anterior), Right & Left kidneys (right vs left X), Sternum (anterior Z), Femurs (inferior)
    def mean_pt(code):
        t = parse_stl(os.path.join(STL_DIR, f"{code}.stl"))
        return t.reshape(-1, 3).mean(axis=0), t.reshape(-1, 3).min(axis=0), t.reshape(-1, 3).max(axis=0)

    rk_m, _, _ = mean_pt("FMA7204")  # right kidney
    lk_m, _, _ = mean_pt("FMA7205")  # left kidney
    fr_m, _, fr_max = mean_pt("FMA52734")  # frontal bone
    st_m, _, _ = mean_pt("FMA7487")  # sternum
    l5_m, _, _ = mean_pt("FMA13076")  # L5 vertebra (posterior)
    rf_m, rf_min, _ = mean_pt("FMA24474")  # right femur
    tibia_m, tib_min, _ = mean_pt("FMA24478")  # left tibia

    print(f"BP3D raw landmarks (mm):")
    print(f"  right kidney: {rk_m.round(1)}, left kidney: {lk_m.round(1)}")
    print(f"  frontal bone: {fr_m.round(1)}, max: {fr_max.round(1)}")
    print(f"  sternum: {st_m.round(1)}, L5 vertebra: {l5_m.round(1)}")
    print(f"  left tibia min: {tib_min.round(1)}")

    # In BodyParts3D (DICOM/FMA anatomical mm):
    # Check axes dynamically:
    # Superior axis = axis where frontal >> tibia
    diff_si = fr_m - tibia_m
    up_axis = int(np.argmax(np.abs(diff_si)))
    up_sign = 1.0 if diff_si[up_axis] > 0 else -1.0

    # Left-Right axis = axis where left kidney differs most from right kidney
    diff_lr = lk_m - rk_m
    lr_axis = int(np.argmax(np.abs(diff_lr)))
    # In MakeHuman: Patient Left = +X, Patient Right = -X
    lr_sign = 1.0 if diff_lr[lr_axis] > 0 else -1.0

    # Anterior-Posterior axis = remaining axis
    ap_axis = ({0, 1, 2} - {up_axis, lr_axis}).pop()
    # Anterior (+Z in MakeHuman): sternum is anterior to L5 vertebra
    ap_sign = 1.0 if (st_m[ap_axis] - l5_m[ap_axis]) > 0 else -1.0
    print(f"Detected BP3D axes -> Three.js: X=({lr_sign:+.0f}*axis{lr_axis}), Y=({up_sign:+.0f}*axis{up_axis}), Z=({ap_sign:+.0f}*axis{ap_axis})")

    # Load MakeHuman male surface metadata for exact vertical & depth alignment
    surf_meta = json.load(open(os.path.join(RAW_DIR, "surface_meta.json"), encoding="utf-8"))
    male_h = surf_meta["male"]["heightMeters"]
    male_head_y = surf_meta["male"]["joints"]["head_y"]
    male_ankle_y = surf_meta["male"]["joints"]["ankle_y"]
    male_torso_z = surf_meta["male"]["joints"]["torso_z"]

    def bp_to_raw_three(pts_mm):
        out = np.empty_like(pts_mm, dtype=np.float32)
        out[:, 0] = pts_mm[:, lr_axis] * lr_sign * 0.001
        out[:, 1] = pts_mm[:, up_axis] * up_sign * 0.001
        out[:, 2] = pts_mm[:, ap_axis] * ap_sign * 0.001
        return out

    # Compute transform scale/offset from frontal bone top & tibia bottom to MakeHuman male
    fr_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA52734.stl")).reshape(-1, 3))
    tib_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA24478.stl")).reshape(-1, 3))
    st_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA7487.stl")).reshape(-1, 3))
    l5_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA13076.stl")).reshape(-1, 3))
    rk_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA7204.stl")).reshape(-1, 3))
    lk_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA7205.stl")).reshape(-1, 3))

    bp_top_y = float(fr_t[:, 1].max())
    bp_bot_y = float(tib_t[:, 1].min())
    target_top_y = male_h - 0.025
    target_bot_y = male_ankle_y + 0.015
    fit_scale = (target_top_y - target_bot_y) / max(bp_top_y - bp_bot_y, 0.5)
    # Center X using kidneys midpoint, Z using sternum+L5 midpoint
    bp_mid_x = 0.5 * (float(rk_t[:, 0].mean()) + float(lk_t[:, 0].mean()))
    bp_mid_z = 0.5 * (float(st_t[:, 2].mean()) + float(l5_t[:, 2].mean()))

    def transform_pts(pts_mm):
        p = bp_to_raw_three(pts_mm)
        p[:, 0] = (p[:, 0] - bp_mid_x) * fit_scale
        p[:, 1] = (p[:, 1] - bp_bot_y) * fit_scale + target_bot_y
        p[:, 2] = (p[:, 2] - bp_mid_z) * fit_scale + male_torso_z + 0.015
        return p

    layer_manifest = {}
    for layer_name, items in [("organs", ORGANS), ("skeleton", SKELETON), ("muscles", MUSCLES)]:
        nodes_data = []
        total_tris = 0
        total_verts = 0
        included = []
        for fma, node_id, vi, en, rid, rgb, vox_mm in items:
            stl_path = os.path.join(STL_DIR, f"{fma}.stl")
            tris = parse_stl(stl_path)
            verts_mm, faces = decimate_voxel(tris, vox_mm)
            if len(faces) == 0:
                continue
            pos = transform_pts(verts_mm)
            norm = compute_normals(pos, faces)
            # Slight subtle shading variation
            col = np.tile(np.array(rgb, dtype=np.float32), (len(pos), 1))
            lat = "right" if rid.startswith("r_") else ("left" if rid.startswith("l_") else "midline")
            nodes_data.append((
                node_id, pos, norm, col, faces.reshape(-1).astype(np.uint32),
                {"fmaId": fma, "vi": vi, "en": en, "regionId": rid, "laterality": lat, "layer": layer_name},
            ))
            total_tris += len(faces)
            total_verts += len(pos)
            included.append({"fmaId": fma, "node": node_id, "vi": vi, "en": en, "regionId": rid})

        out_path = os.path.join(OUT_DIR, f"{layer_name}.glb")
        sz, sha = pack_layer_glb(nodes_data, out_path, layer_name)
        print(f"  -> {layer_name}.glb: {len(nodes_data)} structures, {total_tris} tris, {sz/1024:.1f} KB, sha256={sha[:12]}...")
        layer_manifest[layer_name] = {
            "file": f"models/{layer_name}.glb",
            "structures": len(nodes_data),
            "triangles": total_tris,
            "vertices": total_verts,
            "sizeBytes": sz,
            "sha256": sha,
            "items": included,
        }

    manifest = {
        "generatedAt": "2026-12-17",
        "reviewStatus": "DRAFT — awaiting clinical & anatomy faculty review before any clinical use",
        "sources": [
            {
                "id": "makehuman-mpfb2",
                "name": "MakeHuman / MPFB2 Base Mesh & Asian Adult Morph Targets",
                "url": "https://github.com/makehumancommunity/mpfb2",
                "license": "CC0 1.0 Universal (bundled assets & outputs per MPFB2 LICENSE.md Sections C & D)",
                "author": "MakeHuman Team (makehumancommunity.org)",
                "filesUsed": [
                    "src/mpfb/data/3dobjs/base.obj",
                    "src/mpfb/data/targets/macrodetails/asian-male-young.target.gz",
                    "src/mpfb/data/targets/macrodetails/asian-female-young.target.gz",
                    "src/mpfb/data/mesh_metadata/basemesh_vertex_groups.json",
                ],
            },
            {
                "id": "bodyparts3d",
                "name": "BodyParts3D (Anatomography)",
                "url": "https://github.com/Kevin-Mattheus-Moerman/BodyParts3D",
                "upstreamUrl": "http://lifesciencedb.jp/bp3d/",
                "license": "CC BY-SA 2.1 Japan",
                "attribution": "BodyParts3D, Copyright (c) 2008 Life Science Integrated Database Center (DBCLS), licensed under CC BY-SA 2.1 Japan",
                "note": "Decimated and coordinate-aligned subsets for educational visualization of organs, skeleton, and major superficial muscles.",
            },
        ],
        "surfaces": surf_meta,
        "layers": layer_manifest,
    }
    manifest_path = os.path.join(OUT_DIR, "ASSET_MANIFEST.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
    print(f"Wrote {manifest_path}")


if __name__ == "__main__":
    main()
