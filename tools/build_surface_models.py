"""
Build optimized clinical 3D human surface GLB models (male.glb, female.glb)
from official MakeHuman / MPFB2 CC0 1.0 Universal assets:
  - base.obj
  - asian-male-young.target.gz
  - asian-female-young.target.gz
  - basemesh_vertex_groups.json

Every clinical body region (36 regions matching MediBridge 3D data contract)
is exported as a named mesh node (`region__<id>`) with smooth, seamless
normals computed across the unified body surface before partitioning, plus
modest clinical apparel coloring (grey shorts; grey sports top for female)
and subtle anatomical/hair/facial vertex coloring.
"""

import gzip
import hashlib
import json
import math
import os
import struct
from collections import defaultdict
import numpy as np

ROOT = r"I:\My Drive\MediBridge 3D\MediBridge3D_Antigravity"
RAW_DIR = os.path.join(ROOT, "tools", "raw_3d")
OUT_DIR = os.path.join(ROOT, "web", "public", "models")
os.makedirs(OUT_DIR, exist_ok=True)


def expand_vg(vg_list):
    out = set()
    for item in vg_list:
        if isinstance(item, list):
            for i in range(item[0], item[1] + 1):
                out.add(i)
        else:
            out.add(int(item))
    return out


def load_obj(path):
    verts = []
    faces = []  # list of tuples of 0-based vertex indices (triangulated)
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            if line.startswith("v "):
                parts = line.split()
                verts.append((float(parts[1]), float(parts[2]), float(parts[3])))
            elif line.startswith("f "):
                parts = line.split()[1:]
                idxs = [int(p.split("/")[0]) - 1 for p in parts]
                for i in range(1, len(idxs) - 1):
                    faces.append((idxs[0], idxs[i], idxs[i + 1]))
    return np.array(verts, dtype=np.float32), np.array(faces, dtype=np.int32)


def apply_target(verts, target_gz_path, weight=1.0):
    v = verts.copy()
    with gzip.open(target_gz_path, "rt", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split()
            idx = int(parts[0])
            if 0 <= idx < len(v):
                v[idx, 0] += float(parts[1]) * weight
                v[idx, 1] += float(parts[2]) * weight
                v[idx, 2] += float(parts[3]) * weight
    return v


def compute_smooth_normals(verts, faces):
    normals = np.zeros_like(verts, dtype=np.float64)
    v0 = verts[faces[:, 0]]
    v1 = verts[faces[:, 1]]
    v2 = verts[faces[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    for k in range(3):
        np.add.at(normals, faces[:, k], fn)
    lengths = np.linalg.norm(normals, axis=1, keepdims=True)
    lengths = np.where(lengths < 1e-12, 1.0, lengths)
    normals = (normals / lengths).astype(np.float32)
    return normals


def classify_region(cx, cy, cz, joints, sex):
    """
    Classify a triangle centroid (cx, cy, cz) in normalized meters (feet at y=0)
    into one of the 36 stable clinical region IDs.
    Coordinate convention (verified from MakeHuman vertex groups):
      -X = Patient RIGHT (r_*), +X = Patient LEFT (l_*)
      +Z = Anterior (front), -Z = Posterior (back)
      +Y = Superior (up)
    """
    y_head_bot = joints["neck_y"] + 0.045
    y_neck_bot = joints["shoulder_y"] + 0.055
    y_pelvis = joints["pelvis_y"]
    y_shoulder = joints["shoulder_y"]
    y_knee = joints["knee_y"]
    y_ankle = joints["ankle_y"]
    y_crotch = y_pelvis - 0.08
    torso_z = joints["torso_z"]
    is_front = cz >= (torso_z - 0.005)
    side = "r" if cx < 0 else "l"
    ax = abs(cx)

    # 1. Head
    if cy >= y_head_bot:
        return "head"

    # 2. Neck
    if cy >= y_neck_bot and ax < 0.095:
        return "neck"

    # 3. Upper limbs (shoulder, upper arm, elbow, forearm, hand)
    # Use distance along arm vector from shoulder joint to hand joint
    sh = joints[f"{side}_shoulder"]
    el = joints[f"{side}_elbow"]
    ha = joints[f"{side}_hand"]
    # Check if vertex is laterally outside torso wall
    torso_half_w = 0.175 if sex == "male" else 0.155
    if cy > y_crotch - 0.12 and ax > torso_half_w * 0.88:
        # Project onto shoulder->elbow and elbow->hand segments
        p = np.array([cx, cy, cz])
        # Distance to arm axis
        def seg_dist(a, b, pt):
            ab = b - a
            t = np.clip(np.dot(pt - a, ab) / (np.dot(ab, ab) + 1e-9), 0.0, 1.0)
            proj = a + t * ab
            return np.linalg.norm(pt - proj), t

        d_upper, t_upper = seg_dist(sh, el, p)
        d_lower, t_lower = seg_dist(el, ha, p)
        d_hand = np.linalg.norm(p - ha)
        if min(d_upper, d_lower, d_hand) < 0.125 and (ax > torso_half_w or cy < y_shoulder + 0.06):
            # If close to shoulder joint
            if np.linalg.norm(p - sh) < 0.088 and t_upper < 0.28:
                return f"{side}_shoulder"
            if d_upper <= d_lower:
                if t_upper < 0.22:
                    return f"{side}_shoulder"
                elif t_upper > 0.80:
                    return f"{side}_elbow"
                else:
                    return f"{side}_arm"
            else:
                if t_lower < 0.18:
                    return f"{side}_elbow"
                elif t_lower > 0.80 or d_hand < 0.095:
                    return f"{side}_hand"
                else:
                    return f"{side}_forearm"

    # Also catch top of shoulders near clavicle
    if cy >= y_shoulder - 0.03 and ax >= 0.105:
        return f"{side}_shoulder"

    # 4. Lower limbs (below crotch / pelvis)
    if cy < y_crotch:
        if cy >= y_knee + 0.055:
            return f"{side}_thigh"
        elif cy >= y_knee - 0.055:
            return f"{side}_knee"
        elif cy >= y_ankle + 0.02:
            return f"{side}_leg"
        else:
            return f"{side}_foot"

    # 5. Hip / Pelvis band
    if cy < y_pelvis + 0.02:
        if is_front and ax < 0.075 and cy >= y_pelvis - 0.05:
            return "lower_abd"
        return f"{side}_hip"

    # 6. Torso (Front vs Back)
    y_chest_bot = y_pelvis + (y_shoulder - y_pelvis) * 0.56
    y_umbilical = y_pelvis + (y_shoulder - y_pelvis) * 0.28
    y_epi_bot = y_pelvis + (y_shoulder - y_pelvis) * 0.41

    if is_front:
        if cy >= y_chest_bot:
            if ax < 0.055:
                return "chest"
            return f"{side}_chest"
        elif cy >= y_epi_bot:
            if ax < 0.055:
                return "epigastrium"
            return f"{side}_upper_abd"
        elif cy >= y_umbilical:
            if ax < 0.055:
                return "umbilical"
            return f"{side}_upper_abd"
        else:
            if ax < 0.055:
                return "lower_abd"
            return f"{side}_lower_abd"
    else:
        # Posterior torso
        if cy >= y_chest_bot:
            return "upper_back"
        else:
            if ax < 0.075:
                return "lower_back"
            return f"{side}_flank"


def compute_vertex_color(x, y, z, joints, sex, is_eye=False):
    """
    Generate realistic clinical skin tones + modest medical grey athletic shorts
    (and grey sports top for female, matching assets/body-map.png) + dark hair cap.
    Returns linear RGB tuple (r, g, b) in [0, 1].
    """
    if is_eye:
        return (0.14, 0.11, 0.09)

    y_pelvis = joints["pelvis_y"]
    y_shoulder = joints["shoulder_y"]
    y_head = joints["head_y"]
    torso_z = joints["torso_z"]
    ax = abs(x)

    # Warm Southeast Asian clinical skin tone (sRGB ~ #d6aa8c -> linear)
    skin = np.array([0.66, 0.43, 0.30], dtype=np.float32) if sex == "male" else np.array([0.72, 0.49, 0.36], dtype=np.float32)

    # Modest clinical grey athletic shorts (covers pelvis + upper thighs cleanly)
    shorts_top = y_pelvis + (0.045 if sex == "male" else 0.035)
    shorts_bot = y_pelvis - 0.175
    if shorts_bot <= y <= shorts_top and ax < 0.21:
        # Subtle waistband darker trim
        if y > shorts_top - 0.025:
            return (0.28, 0.32, 0.37)
        return (0.37, 0.41, 0.47)

    # Modest clinical grey sports bra for female model
    if sex == "female":
        bra_bot = y_pelvis + (y_shoulder - y_pelvis) * 0.50
        bra_top = y_shoulder - 0.045
        # Main chest band (front and back) + shoulder straps
        if bra_bot <= y <= bra_top and ax < 0.165:
            # Scoop neckline in front center
            if z > torso_z and ax < 0.055 and y > bra_top - 0.055:
                pass
            else:
                return (0.37, 0.41, 0.47)
        # Shoulder straps
        if bra_top <= y <= y_shoulder + 0.055 and 0.055 <= ax <= 0.105:
            return (0.37, 0.41, 0.47)

    # Hair cap on top/back of cranium (avoiding face)
    if y > y_head + 0.035 and (z < torso_z + 0.045 or y > y_head + 0.095):
        return (0.035, 0.030, 0.028)
    if y > y_head - 0.02 and z < torso_z - 0.025:
        return (0.035, 0.030, 0.028)

    # Subtle ambient shading variation for anatomical clarity
    shade = 0.96 + 0.04 * math.sin(y * 10.0)
    return tuple((skin * shade).tolist())


def pack_glb(nodes_data, out_path):
    """
    Write a valid binary glTF 2.0 (.glb) file with multiple named Mesh nodes,
    each having POSITION, NORMAL, COLOR_0 (RGB float32), and uint32 indices.
    """
    buffer_chunks = []
    buffer_views = []
    accessors = []
    meshes = []
    nodes = []

    byte_offset = 0

    def add_buffer_view(data_bytes, target=None):
        nonlocal byte_offset
        pad = (4 - (len(data_bytes) % 4)) % 4
        padded = data_bytes + b"\x00" * pad
        bv = {
            "buffer": 0,
            "byteOffset": byte_offset,
            "byteLength": len(data_bytes),
        }
        if target is not None:
            bv["target"] = target
        bv_idx = len(buffer_views)
        buffer_views.append(bv)
        buffer_chunks.append(padded)
        byte_offset += len(padded)
        return bv_idx

    # Shared PBR material (clinical matte skin/apparel using vertex colors)
    materials = [
        {
            "name": "ClinicalSurfaceMat",
            "pbrMetallicRoughness": {
                "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                "metallicFactor": 0.02,
                "roughnessFactor": 0.62,
            },
            "doubleSided": False,
        }
    ]

    for node_name, pos, norm, col, idx, extras in nodes_data:
        pos = np.ascontiguousarray(pos, dtype=np.float32)
        norm = np.ascontiguousarray(norm, dtype=np.float32)
        col = np.ascontiguousarray(col, dtype=np.float32)
        idx = np.ascontiguousarray(idx, dtype=np.uint32)

        bv_pos = add_buffer_view(pos.tobytes(), 34962)
        bv_norm = add_buffer_view(norm.tobytes(), 34962)
        bv_col = add_buffer_view(col.tobytes(), 34962)
        bv_idx = add_buffer_view(idx.tobytes(), 34963)

        acc_pos = len(accessors)
        accessors.append({
            "bufferView": bv_pos,
            "componentType": 5126,
            "count": int(len(pos)),
            "type": "VEC3",
            "min": [float(x) for x in pos.min(axis=0)],
            "max": [float(x) for x in pos.max(axis=0)],
        })
        acc_norm = len(accessors)
        accessors.append({
            "bufferView": bv_norm,
            "componentType": 5126,
            "count": int(len(norm)),
            "type": "VEC3",
        })
        acc_col = len(accessors)
        accessors.append({
            "bufferView": bv_col,
            "componentType": 5126,
            "count": int(len(col)),
            "type": "VEC3",
        })
        acc_idx = len(accessors)
        accessors.append({
            "bufferView": bv_idx,
            "componentType": 5125,
            "count": int(len(idx)),
            "type": "SCALAR",
            "min": [int(idx.min())],
            "max": [int(idx.max())],
        })

        mesh_idx = len(meshes)
        meshes.append({
            "name": node_name,
            "primitives": [
                {
                    "attributes": {
                        "POSITION": acc_pos,
                        "NORMAL": acc_norm,
                        "COLOR_0": acc_col,
                    },
                    "indices": acc_idx,
                    "material": 0,
                    "mode": 4,
                }
            ],
        })
        nodes.append({
            "name": node_name,
            "mesh": mesh_idx,
            "extras": extras,
        })

    bin_blob = b"".join(buffer_chunks)
    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "MediBridge3D-AssetBuilder (MakeHuman/MPFB2 CC0)",
            "copyright": "Derived from MakeHuman / MPFB2 base mesh (CC0 1.0 Universal)",
        },
        "scene": 0,
        "scenes": [{"name": "MediBridgeBody", "nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_blob)}],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_pad = (4 - (len(json_bytes) % 4)) % 4
    json_chunk = json_bytes + b" " * json_pad

    total_len = 12 + 8 + len(json_chunk) + 8 + len(bin_blob)
    header = struct.pack("<III", 0x46546C67, 2, total_len)
    chunk0_hdr = struct.pack("<II", len(json_chunk), 0x4E4F534A)
    chunk1_hdr = struct.pack("<II", len(bin_blob), 0x004E4942)

    with open(out_path, "wb") as f:
        f.write(header)
        f.write(chunk0_hdr)
        f.write(json_chunk)
        f.write(chunk1_hdr)
        f.write(bin_blob)

    sha = hashlib.sha256(open(out_path, "rb").read()).hexdigest()
    return total_len, sha


def build_model(sex, target_file, out_name):
    print(f"Building {out_name} ({sex})...")
    base_verts, all_faces = load_obj(os.path.join(RAW_DIR, "base.obj"))
    verts = apply_target(base_verts, os.path.join(RAW_DIR, target_file), weight=1.0)

    with open(os.path.join(RAW_DIR, "basemesh_vertex_groups.json"), "r", encoding="utf-8") as f:
        vg = json.load(f)

    body_set = expand_vg(vg["body"])
    l_eye_set = expand_vg(vg["helper-l-eye"])
    r_eye_set = expand_vg(vg["helper-r-eye"])
    keep_set = body_set | l_eye_set | r_eye_set

    # Filter faces belonging purely to body or eyes
    body_faces = []
    eye_faces = []
    for f0, f1, f2 in all_faces:
        if f0 in body_set and f1 in body_set and f2 in body_set:
            body_faces.append((f0, f1, f2))
        elif (f0 in l_eye_set and f1 in l_eye_set and f2 in l_eye_set) or (
            f0 in r_eye_set and f1 in r_eye_set and f2 in r_eye_set
        ):
            eye_faces.append((f0, f1, f2))

    body_faces = np.array(body_faces, dtype=np.int32)
    eye_faces = np.array(eye_faces, dtype=np.int32)

    # Convert decimeters -> meters, ground feet at y = 0, center x = 0, torso z = 0
    body_idx_list = sorted(body_set)
    scale = 0.1
    verts = verts * scale

    min_y = verts[body_idx_list, 1].min()
    verts[:, 1] -= min_y

    def joint_center(name):
        idxs = list(expand_vg(vg[name]))
        return verts[idxs].mean(axis=0)

    pelvis_c = joint_center("joint-pelvis")
    verts[:, 0] -= pelvis_c[0]
    verts[:, 2] -= pelvis_c[2]

    joints = {
        "head_y": float(joint_center("joint-head")[1]),
        "neck_y": float(joint_center("joint-neck")[1]),
        "shoulder_y": float(0.5 * (joint_center("joint-l-shoulder")[1] + joint_center("joint-r-shoulder")[1])),
        "pelvis_y": float(joint_center("joint-pelvis")[1]),
        "knee_y": float(0.5 * (joint_center("joint-l-knee")[1] + joint_center("joint-r-knee")[1])),
        "ankle_y": float(0.5 * (joint_center("joint-l-ankle")[1] + joint_center("joint-r-ankle")[1])),
        "torso_z": float(joint_center("joint-spine-2")[2]),
        "l_shoulder": joint_center("joint-l-shoulder"),
        "r_shoulder": joint_center("joint-r-shoulder"),
        "l_elbow": joint_center("joint-l-elbow"),
        "r_elbow": joint_center("joint-r-elbow"),
        "l_hand": joint_center("joint-l-hand"),
        "r_hand": joint_center("joint-r-hand"),
    }

    # Compute smooth normals on the UNIFIED body surface so region boundaries have zero seams
    all_kept_faces = np.vstack([body_faces, eye_faces])
    smooth_normals = compute_smooth_normals(verts, all_kept_faces)

    # Partition body faces by clinical region ID
    region_faces = defaultdict(list)
    for tri in body_faces:
        c = verts[list(tri)].mean(axis=0)
        rid = classify_region(float(c[0]), float(c[1]), float(c[2]), joints, sex)
        region_faces[rid].append(tri)

    # Eyes belong to head region
    for tri in eye_faces:
        region_faces["head"].append(tri)

    # Build GLB nodes
    nodes_data = []
    total_tris = 0
    total_verts = 0
    region_summary = {}

    for rid in sorted(region_faces.keys()):
        tris = np.array(region_faces[rid], dtype=np.int32)
        unique_v, inv = np.unique(tris.reshape(-1), return_inverse=True)
        pos = verts[unique_v]
        norm = smooth_normals[unique_v]
        col = np.array(
            [
                compute_vertex_color(
                    float(verts[vi, 0]),
                    float(verts[vi, 1]),
                    float(verts[vi, 2]),
                    joints,
                    sex,
                    is_eye=(vi in l_eye_set or vi in r_eye_set),
                )
                for vi in unique_v
            ],
            dtype=np.float32,
        )
        idx = inv.astype(np.uint32)
        lat = "right" if rid.startswith("r_") else ("left" if rid.startswith("l_") else "midline")
        nodes_data.append((
            f"region__{rid}",
            pos,
            norm,
            col,
            idx,
            {"regionId": rid, "laterality": lat, "sex": sex},
        ))
        total_tris += len(tris)
        total_verts += len(unique_v)
        region_summary[rid] = {
            "triangles": int(len(tris)),
            "centroid": [round(float(x), 4) for x in pos.mean(axis=0)],
        }

    out_path = os.path.join(OUT_DIR, out_name)
    size_bytes, sha = pack_glb(nodes_data, out_path)
    bbox_min = verts[body_idx_list].min(axis=0)
    bbox_max = verts[body_idx_list].max(axis=0)
    print(
        f"  -> {out_name}: {len(region_faces)}/36 regions, {total_tris} tris, {total_verts} verts, "
        f"{size_bytes/1024:.1f} KB, height={bbox_max[1]-bbox_min[1]:.3f}m, sha256={sha[:12]}..."
    )
    missing = set([
        "head", "neck", "r_shoulder", "l_shoulder", "chest", "r_chest", "l_chest",
        "epigastrium", "r_upper_abd", "l_upper_abd", "umbilical", "r_lower_abd",
        "l_lower_abd", "lower_abd", "r_arm", "l_arm", "r_elbow", "l_elbow",
        "r_forearm", "l_forearm", "r_hand", "l_hand", "upper_back", "r_flank",
        "l_flank", "lower_back", "r_hip", "l_hip", "r_thigh", "l_thigh",
        "r_knee", "l_knee", "r_leg", "l_leg", "r_foot", "l_foot"
    ]) - set(region_faces.keys())
    if missing:
        print(f"  WARNING missing regions: {missing}")
    return {
        "file": f"models/{out_name}",
        "sex": sex,
        "regions": len(region_faces),
        "triangles": total_tris,
        "vertices": total_verts,
        "sizeBytes": size_bytes,
        "sha256": sha,
        "heightMeters": round(float(bbox_max[1] - bbox_min[1]), 4),
        "bboxMin": [round(float(x), 4) for x in bbox_min],
        "bboxMax": [round(float(x), 4) for x in bbox_max],
        "joints": {k: (round(v, 4) if isinstance(v, float) else [round(float(x), 4) for x in v]) for k, v in joints.items()},
        "regionCentroids": {k: v["centroid"] for k, v in region_summary.items()},
    }


if __name__ == "__main__":
    male_meta = build_model("male", "asian-male-young.target.gz", "male.glb")
    female_meta = build_model("female", "asian-female-young.target.gz", "female.glb")
    with open(os.path.join(RAW_DIR, "surface_meta.json"), "w", encoding="utf-8") as f:
        json.dump({"male": male_meta, "female": female_meta}, f, indent=2)
    print("Surface models built successfully.")
