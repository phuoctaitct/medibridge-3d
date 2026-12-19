"""
Upgrade MediBridge 3D surface GLB models (male.glb, female.glb) to UV-mapped,
anatomically-posed MakeHuman/MPFB2 CC0 meshes + bake 1024x1024 PBR texture sets:
  1. Realistic Clinical Skin + Tailored Medical Apparel (male & female)
  2. Realistic Sculpted Ecorche Muscular Anatomy (striated fibers + white fascia/tendons)

Outputs:
  - web/public/models/male.glb (with POSITION, NORMAL, TEXCOORD_0)
  - web/public/models/female.glb (with POSITION, NORMAL, TEXCOORD_0)
  - web/public/textures/skin_male_albedo.jpg
  - web/public/textures/skin_female_albedo.jpg
  - web/public/textures/skin_normal.png
  - web/public/textures/skin_roughness.jpg
  - web/public/textures/muscle_albedo.jpg
  - web/public/textures/muscle_normal.png
  - web/public/textures/muscle_roughness.jpg
"""

import gzip
import hashlib
import json
import math
import os
import struct
from collections import defaultdict
import numpy as np
from PIL import Image, ImageFilter

ROOT = r"I:\My Drive\MediBridge 3D\MediBridge3D_Antigravity"
RAW_DIR = os.path.join(ROOT, "tools", "raw_3d")
MODEL_DIR = os.path.join(ROOT, "web", "public", "models")
TEX_DIR = os.path.join(ROOT, "web", "public", "textures")
os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)

TEX_SIZE = 1536


def expand_vg(vg_list):
    out = set()
    for item in vg_list:
        if isinstance(item, list):
            for i in range(item[0], item[1] + 1):
                out.add(i)
        else:
            out.add(int(item))
    return out


def load_obj_with_uv(path):
    verts, uvs = [], []
    faces_v, faces_vt = [], []
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            if line.startswith("v "):
                p = line.split()
                verts.append((float(p[1]), float(p[2]), float(p[3])))
            elif line.startswith("vt "):
                p = line.split()
                uvs.append((float(p[1]), float(p[2])))
            elif line.startswith("f "):
                parts = line.split()[1:]
                vi = [int(p.split("/")[0]) - 1 for p in parts]
                ti = [int(p.split("/")[1]) - 1 for p in parts]
                for i in range(1, len(vi) - 1):
                    faces_v.append((vi[0], vi[i], vi[i + 1]))
                    faces_vt.append((ti[0], ti[i], ti[i + 1]))
    return (
        np.array(verts, dtype=np.float32),
        np.array(uvs, dtype=np.float32),
        np.array(faces_v, dtype=np.int32),
        np.array(faces_vt, dtype=np.int32),
    )


def apply_target(verts, target_gz_path, weight=1.0):
    v = verts.copy()
    if not os.path.exists(target_gz_path):
        return v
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


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def relax_arms_natural_pose(verts, joints, angle_deg=23.0):
    """
    Gently lower MakeHuman's wide A-pose arms into a natural anatomical standing posture
    around the shoulder joints with smooth deltoid blending (zero creases).
    """
    v = verts.copy()
    rad = math.radians(angle_deg)
    y_pelvis = joints["pelvis_y"]
    y_shoulder = joints["shoulder_y"]

    for side in ("l", "r"):
        sh = joints[f"{side}_shoulder"]
        sgn = 1.0 if side == "l" else -1.0  # +X = left, -X = right
        # Lateral distance outward from shoulder center
        dx_out = (v[:, 0] - sh[0]) * sgn
        # Only affect vertices on the arm side above mid-thigh and lateral to torso
        arm_mask = (v[:, 0] * sgn > 0.125) & (v[:, 1] > y_pelvis - 0.25) & (v[:, 1] < y_shoulder + 0.14)
        w = smoothstep(-0.02, 0.085, dx_out) * smoothstep(y_pelvis - 0.25, y_pelvis - 0.10, v[:, 1])
        w = np.where(arm_mask, w, 0.0)
        # Rotate around Z axis centered at shoulder joint (inward/downward)
        theta = -sgn * rad * w
        c = np.cos(theta)
        s = np.sin(theta)
        rx = v[:, 0] - sh[0]
        ry = v[:, 1] - sh[1]
        v[:, 0] = sh[0] + rx * c - ry * s
        v[:, 1] = sh[1] + rx * s + ry * c
    return v


def compute_smooth_normals(verts, faces):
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


def classify_region(cx, cy, cz, joints, sex):
    y_head_bot = joints["neck_y"] + 0.045
    y_neck_bot = joints["shoulder_y"] + 0.052
    y_pelvis = joints["pelvis_y"]
    y_shoulder = joints["shoulder_y"]
    y_knee = joints["knee_y"]
    y_ankle = joints["ankle_y"]
    y_crotch = y_pelvis - 0.08
    torso_z = joints["torso_z"]
    is_front = cz >= (torso_z - 0.005)
    side = "r" if cx < 0 else "l"
    ax = abs(cx)

    if cy >= y_head_bot:
        return "head"
    if cy >= y_neck_bot and ax < 0.095:
        return "neck"

    sh = joints[f"{side}_shoulder"]
    el = joints[f"{side}_elbow"]
    ha = joints[f"{side}_hand"]
    torso_half_w = 0.168 if sex == "male" else 0.148
    if cy > y_crotch - 0.24 and ax > torso_half_w * 0.88:
        p = np.array([cx, cy, cz])

        def seg_dist(a, b, pt):
            ab = b - a
            t = np.clip(np.dot(pt - a, ab) / (np.dot(ab, ab) + 1e-9), 0.0, 1.0)
            return np.linalg.norm(pt - (a + t * ab)), t

        d_upper, t_upper = seg_dist(sh, el, p)
        d_lower, t_lower = seg_dist(el, ha, p)
        d_hand = np.linalg.norm(p - ha)
        if min(d_upper, d_lower, d_hand) < 0.125 and (ax > torso_half_w or cy < y_shoulder + 0.06):
            if np.linalg.norm(p - sh) < 0.085 and t_upper < 0.26:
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

    if cy >= y_shoulder - 0.03 and ax >= 0.105:
        return f"{side}_shoulder"

    if cy < y_crotch:
        if cy >= y_knee + 0.055:
            return f"{side}_thigh"
        elif cy >= y_knee - 0.055:
            return f"{side}_knee"
        elif cy >= y_ankle + 0.02:
            return f"{side}_leg"
        else:
            return f"{side}_foot"

    if cy < y_pelvis + 0.02:
        if is_front and ax < 0.075 and cy >= y_pelvis - 0.05:
            return "lower_abd"
        return f"{side}_hip"

    y_chest_bot = y_pelvis + (y_shoulder - y_pelvis) * 0.56
    y_umbilical = y_pelvis + (y_shoulder - y_pelvis) * 0.28
    y_epi_bot = y_pelvis + (y_shoulder - y_pelvis) * 0.41

    if is_front:
        if cy >= y_chest_bot:
            return "chest" if ax < 0.055 else f"{side}_chest"
        elif cy >= y_epi_bot:
            return "epigastrium" if ax < 0.055 else f"{side}_upper_abd"
        elif cy >= y_umbilical:
            return "umbilical" if ax < 0.055 else f"{side}_upper_abd"
        else:
            return "lower_abd" if ax < 0.055 else f"{side}_lower_abd"
    else:
        if cy >= y_chest_bot:
            return "upper_back"
        return "lower_back" if ax < 0.075 else f"{side}_flank"


def rasterize_uv_atlas(verts, normals, uvs, body_faces_v, body_faces_vt, eye_faces_v, eye_faces_vt, size=TEX_SIZE):
    """
    Rasterize body & eye triangles into a (size, size) UV atlas storing
    exact 3D anatomical coordinates (x, y, z), surface normals (nx, ny, nz),
    and mask (1=body, 2=eye) for seam-free procedural PBR painting.
    """
    pos_map = np.zeros((size, size, 3), dtype=np.float32)
    nrm_map = np.zeros((size, size, 3), dtype=np.float32)
    mask_map = np.zeros((size, size), dtype=np.uint8)

    def draw_tris(fv, ft, mask_val):
        for i in range(len(fv)):
            i0, i1, i2 = fv[i]
            t0, t1, t2 = ft[i]
            # glTF / image pixel coords: u -> x, (1 - v) -> y
            u0, v0 = uvs[t0, 0] * (size - 1), (1.0 - uvs[t0, 1]) * (size - 1)
            u1, v1 = uvs[t1, 0] * (size - 1), (1.0 - uvs[t1, 1]) * (size - 1)
            u2, v2 = uvs[t2, 0] * (size - 1), (1.0 - uvs[t2, 1]) * (size - 1)

            x_min = max(0, int(math.floor(min(u0, u1, u2))))
            x_max = min(size - 1, int(math.ceil(max(u0, u1, u2))))
            y_min = max(0, int(math.floor(min(v0, v1, v2))))
            y_max = min(size - 1, int(math.ceil(max(v0, v1, v2))))
            if x_max < x_min or y_max < y_min:
                continue

            denom = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2)
            if abs(denom) < 1e-8:
                continue
            inv_d = 1.0 / denom

            xs = np.arange(x_min, x_max + 1, dtype=np.float32)[None, :]
            ys = np.arange(y_min, y_max + 1, dtype=np.float32)[:, None]

            w0 = ((v1 - v2) * (xs - u2) + (u2 - u1) * (ys - v2)) * inv_d
            w1 = ((v2 - v0) * (xs - u2) + (u0 - u2) * (ys - v2)) * inv_d
            w2 = 1.0 - w0 - w1

            inside = (w0 >= -0.002) & (w1 >= -0.002) & (w2 >= -0.002)
            if not np.any(inside):
                continue

            p0, p1, p2 = verts[i0], verts[i1], verts[i2]
            n0, n1, n2 = normals[i0], normals[i1], normals[i2]

            sub_pos = pos_map[y_min : y_max + 1, x_min : x_max + 1]
            sub_nrm = nrm_map[y_min : y_max + 1, x_min : x_max + 1]
            sub_msk = mask_map[y_min : y_max + 1, x_min : x_max + 1]

            w0i, w1i, w2i = w0[inside, None], w1[inside, None], w2[inside, None]
            sub_pos[inside] = w0i * p0 + w1i * p1 + w2i * p2
            sub_nrm[inside] = w0i * n0 + w1i * n1 + w2i * n2
            sub_msk[inside] = mask_val

    draw_tris(body_faces_v, body_faces_vt, 1)
    draw_tris(eye_faces_v, eye_faces_vt, 2)

    # Dilate UV islands by 6 pixels to prevent dark UV seam bleeding on mipmaps
    for _ in range(6):
        empty = mask_map == 0
        if not np.any(empty):
            break
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            shifted_m = np.roll(mask_map, shift=(dy, dx), axis=(0, 1))
            fill = empty & (shifted_m > 0)
            if np.any(fill):
                pos_map[fill] = np.roll(pos_map, shift=(dy, dx), axis=(0, 1))[fill]
                nrm_map[fill] = np.roll(nrm_map, shift=(dy, dx), axis=(0, 1))[fill]
                mask_map[fill] = shifted_m[fill]
                empty = mask_map == 0

    return pos_map, nrm_map, mask_map


def height_to_normal_map(height, strength=3.0):
    """Convert a float32 heightfield (H, W) into an OpenGL tangent-space RGB normal map."""
    gx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    gy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    nx = -gx * strength
    ny = gy * strength
    nz = np.ones_like(height)
    l = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    rgb = np.stack([(nx / l) * 0.5 + 0.5, (ny / l) * 0.5 + 0.5, (nz / l) * 0.5 + 0.5], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def bake_skin_textures(pos_map, nrm_map, mask_map, joints, sex):
    """
    Bake lifelike Southeast Asian clinical skin + realistic facial features + hair +
    tailored medical grey apparel (shorts; sports bra for female) + micro-pore normal & roughness.
    """
    H, W, _ = pos_map.shape
    x = pos_map[:, :, 0]
    y = pos_map[:, :, 1]
    z = pos_map[:, :, 2]
    ax = np.abs(x)
    ny = nrm_map[:, :, 1]
    nz = nrm_map[:, :, 2]

    y_pelvis = joints["pelvis_y"]
    y_shoulder = joints["shoulder_y"]
    y_head = joints["head_y"]
    y_neck = joints["neck_y"]
    y_knee = joints["knee_y"]
    torso_z = joints["torso_z"]
    eye_l = joints["l_eye"]
    eye_r = joints["r_eye"]
    mouth = joints["mouth"]

    # Smooth organic multi-frequency skin micro-variation (deterministic)
    rng = np.random.default_rng(42 if sex == "male" else 77)
    fine_noise = rng.normal(0.0, 1.0, (H, W)).astype(np.float32)
    fine_img = Image.fromarray(np.clip(fine_noise * 40 + 128, 0, 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(radius=1.2)
    )
    med_img = Image.fromarray(np.clip(fine_noise * 60 + 128, 0, 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(radius=6.0)
    )
    n_fine = (np.asarray(fine_img, dtype=np.float32) - 128.0) / 128.0
    n_med = (np.asarray(med_img, dtype=np.float32) - 128.0) / 128.0

    # Base warm natural Southeast Asian clinical skin (sRGB)
    base_skin = np.array([0.84, 0.67, 0.56], dtype=np.float32) if sex == "male" else np.array([0.88, 0.72, 0.62], dtype=np.float32)
    albedo = np.ones((H, W, 3), dtype=np.float32) * base_skin[None, None, :]
    roughness = np.full((H, W), 0.52, dtype=np.float32)
    height = n_fine * 0.08

    # Subtle subsurface warmth & natural shading (cheeks, ears, knuckles, knees, clavicles)
    albedo[:, :, 0] += n_med * 0.025 + n_fine * 0.012
    albedo[:, :, 1] += n_med * 0.018 + n_fine * 0.010
    albedo[:, :, 2] += n_med * 0.014 + n_fine * 0.009

    # Subtle anatomical soft-occlusion shading (clavicle, sternum, linea alba, umbilicus, knees, spine)
    ao = np.ones((H, W), dtype=np.float32)
    # Clavicle hollow & sternal notch
    ao -= 0.055 * np.exp(-((y - (y_shoulder + 0.015)) / 0.022) ** 2) * smoothstep(0.01, 0.09, ax) * (1 - smoothstep(0.11, 0.17, ax)) * smoothstep(torso_z, torso_z + 0.04, z)
    ao -= 0.065 * np.exp(-((ax / 0.020) ** 2 + ((y - (y_shoulder + 0.015)) / 0.016) ** 2)) * smoothstep(torso_z + 0.01, torso_z + 0.05, z)
    # Midline subtle sternum & linea alba
    ao -= 0.040 * np.exp(-(ax / 0.014) ** 2) * smoothstep(y_pelvis + 0.04, y_pelvis + 0.12, y) * (1 - smoothstep(y_shoulder - 0.04, y_shoulder, y)) * smoothstep(torso_z, torso_z + 0.04, z)
    # Natural umbilicus (navel) landmark — clinically essential reference for abdominal quadrants!
    umb_y = y_pelvis + (y_shoulder - y_pelvis) * 0.275
    umb_m = np.exp(-((ax / 0.0085) ** 2 + ((y - umb_y) / 0.0095) ** 2)) * smoothstep(torso_z + 0.05, torso_z + 0.10, z)
    ao -= 0.24 * umb_m
    height -= umb_m * 0.45
    # Posterior spinal furrow
    ao -= 0.07 * np.exp(-(ax / 0.016) ** 2) * smoothstep(y_pelvis - 0.02, y_pelvis + 0.08, y) * (1 - smoothstep(y_shoulder + 0.02, y_shoulder + 0.08, y)) * smoothstep(torso_z, torso_z - 0.04, z)
    # Subtle pectoral lower shadow (male)
    if sex == "male":
        pec_y = y_pelvis + (y_shoulder - y_pelvis) * 0.62
        ao -= 0.050 * np.exp(-((y - pec_y) / 0.022) ** 2) * smoothstep(0.015, 0.045, ax) * (1 - smoothstep(0.10, 0.145, ax)) * smoothstep(torso_z + 0.02, torso_z + 0.07, z)
    # Neck shadow under chin & subtle nose-wing contour
    ao -= 0.085 * np.exp(-((y - (y_neck + 0.03)) / 0.025) ** 2) * (1 - smoothstep(0.045, 0.075, ax)) * smoothstep(torso_z, torso_z + 0.05, z)
    nose_y = 0.5 * (eye_l[1] + mouth[1]) - 0.004
    ao -= 0.065 * np.exp(-(((ax - 0.014) / 0.008) ** 2 + ((y - nose_y) / 0.007) ** 2)) * smoothstep(torso_z + 0.08, torso_z + 0.13, z)
    # Knee cap subtle contour
    ao -= 0.04 * np.exp(-((y - (y_knee - 0.02)) / 0.025) ** 2) * smoothstep(0.03, 0.13, ax)
    albedo *= np.clip(ao, 0.72, 1.04)[:, :, None]

    # Soft rosy cheek & ear warmth
    cheek_d = np.sqrt((ax - 0.042) ** 2 + (y - (eye_l[1] - 0.024)) ** 2)
    cheek_w = np.exp(-(cheek_d / 0.030) ** 2) * smoothstep(torso_z + 0.04, torso_z + 0.09, z)
    albedo[:, :, 0] += cheek_w * 0.048
    albedo[:, :, 1] -= cheek_w * 0.012
    albedo[:, :, 2] -= cheek_w * 0.010

    # Natural Lips around mouth center (softer tapered cupid's bow contour)
    mouth_dx = ax / 0.024
    mouth_dy = (y - mouth[1]) / (0.0085 * np.clip(1.0 - (ax / 0.028) ** 2, 0.15, 1.0))
    lip_mask = np.exp(-(mouth_dx ** 2 + mouth_dy ** 2) * 1.55) * smoothstep(torso_z + 0.06, torso_z + 0.11, z)
    lip_col = np.array([0.76, 0.48, 0.45], dtype=np.float32) if sex == "female" else np.array([0.74, 0.50, 0.47], dtype=np.float32)
    albedo = albedo * (1 - lip_mask[:, :, None] * 0.62) + lip_col[None, None, :] * (lip_mask[:, :, None] * 0.62)
    roughness = roughness * (1 - lip_mask * 0.32) + 0.32 * (lip_mask * 0.32)

    # Soft, naturally arched eyebrows with tapered ends (no harsh bars)
    brow_t = np.clip((ax - 0.013) / 0.036, 0.0, 1.0)
    brow_arch = 0.0055 * np.sin(brow_t * math.pi) - 0.0025 * (brow_t ** 2)
    brow_y = eye_l[1] + 0.019 + brow_arch
    brow_thick = 0.0038 * (1.0 - 0.55 * brow_t)
    brow_hair = 0.72 + 0.28 * np.sin(x * 850.0 + y * 300.0)
    brow_m = (
        np.exp(-((y - brow_y) / (brow_thick + 1e-4)) ** 2)
        * smoothstep(0.011, 0.016, ax)
        * (1 - smoothstep(0.043, 0.052, ax))
        * smoothstep(torso_z + 0.06, torso_z + 0.10, z)
        * brow_hair
    )
    brow_col = np.array([0.16, 0.13, 0.11], dtype=np.float32)
    albedo = albedo * (1 - brow_m[:, :, None] * 0.66) + brow_col[None, None, :] * (brow_m[:, :, None] * 0.66)

    # Subtle upper lash line / eye socket shading
    for ec in (eye_l, eye_r):
        ed = np.sqrt((x - ec[0]) ** 2 + (y - ec[1]) ** 2)
        socket = np.exp(-(ed / 0.017) ** 2) * smoothstep(torso_z + 0.06, torso_z + 0.10, z) * (mask_map == 1)
        albedo *= (1.0 - socket * 0.16)[:, :, None]

    # Realistic Eyes (sclera + dark iris + pupil on eye helper mesh)
    is_eye = mask_map == 2
    if np.any(is_eye):
        d_el = np.sqrt((x - eye_l[0]) ** 2 + (y - eye_l[1]) ** 2)
        d_er = np.sqrt((x - eye_r[0]) ** 2 + (y - eye_r[1]) ** 2)
        d_e = np.minimum(d_el, d_er)
        sclera = np.array([0.92, 0.90, 0.88], dtype=np.float32)
        iris = np.array([0.14, 0.09, 0.06], dtype=np.float32)
        pupil = np.array([0.02, 0.02, 0.02], dtype=np.float32)
        iris_m = 1.0 - smoothstep(0.0052, 0.0068, d_e)
        pupil_m = 1.0 - smoothstep(0.0022, 0.0032, d_e)
        eye_col = sclera[None, None, :] * (1 - iris_m[:, :, None]) + iris[None, None, :] * iris_m[:, :, None]
        eye_col = eye_col * (1 - pupil_m[:, :, None]) + pupil[None, None, :] * pupil_m[:, :, None]
        albedo = np.where(is_eye[:, :, None], eye_col, albedo)
        roughness = np.where(is_eye, 0.10, roughness)

    # Natural Dark Hair with fine directional strand sheen (cranium top & back, clean forehead hairline)
    hairline_y = eye_l[1] + 0.058 + 0.012 * np.cos(ax * 22.0)
    hair_top = smoothstep(hairline_y - 0.008, hairline_y + 0.010, y) * (1 - smoothstep(torso_z + 0.085, torso_z + 0.115, z))
    hair_back = smoothstep(y_head - 0.045, y_head - 0.020, y) * (1 - smoothstep(torso_z - 0.01, torso_z + 0.025, z))
    hair_m = np.clip(np.maximum(hair_top, hair_back), 0.0, 1.0) * smoothstep(y_neck + 0.04, y_neck + 0.06, y)
    strands = 0.5 + 0.5 * np.sin((x * 360.0 + z * 240.0 + n_med * 3.0))
    hair_col = np.stack(
        [0.085 + 0.035 * strands, 0.075 + 0.030 * strands, 0.072 + 0.028 * strands], axis=-1
    )
    albedo = albedo * (1 - hair_m[:, :, None]) + hair_col * hair_m[:, :, None]
    roughness = roughness * (1 - hair_m) + 0.42 * hair_m
    height = height + hair_m * strands * 0.15

    # Tailored Clinical Grey Athletic Shorts (smooth contour + fabric weave + waistband trim)
    shorts_top = y_pelvis + (0.048 if sex == "male" else 0.036)
    shorts_bot = y_pelvis - 0.172
    # Exclude arms!
    on_torso_legs = (ax < 0.215) & (y < y_shoulder)
    shorts_m = (
        on_torso_legs
        * smoothstep(shorts_bot - 0.006, shorts_bot + 0.006, y)
        * (1 - smoothstep(shorts_top - 0.006, shorts_top + 0.006, y))
    )
    # Fine woven cotton/jersey texture
    weave = 0.5 * np.sin(x * 900.0) * np.sin(y * 900.0)
    band_m = shorts_m * smoothstep(shorts_top - 0.026, shorts_top - 0.020, y)
    shorts_col = np.array([0.62, 0.65, 0.69], dtype=np.float32) + weave[:, :, None] * 0.015
    band_col = np.array([0.50, 0.54, 0.59], dtype=np.float32) + weave[:, :, None] * 0.012
    garment_col = shorts_col * (1 - band_m[:, :, None]) + band_col * band_m[:, :, None]
    # Subtle seam crease along leg hem & waistband
    seam_h = (
        np.exp(-((y - (shorts_top - 0.024)) / 0.003) ** 2)
        + np.exp(-((y - (shorts_bot + 0.006)) / 0.003) ** 2)
    ) * shorts_m
    albedo = albedo * (1 - shorts_m[:, :, None]) + garment_col * shorts_m[:, :, None]
    roughness = roughness * (1 - shorts_m) + 0.84 * shorts_m
    height = height + shorts_m * (0.28 + weave * 0.06 - seam_h * 0.18)

    # Tailored Clinical Grey Sports Bra for Female (clean modest coverage matching assets/body-map.png)
    if sex == "female":
        bra_bot = y_pelvis + (y_shoulder - y_pelvis) * 0.49
        bra_top = y_shoulder - 0.042
        torso_w = ax < 0.158
        # Front scoop neckline
        front_scoop = (z > torso_z) & (ax < 0.062) & (y > bra_top - 0.052 + (ax / 0.062) ** 2 * 0.048)
        back_scoop = (z <= torso_z) & (ax < 0.056) & (y > bra_top - 0.030 + (ax / 0.056) ** 2 * 0.028)
        bra_body = (
            torso_w
            * smoothstep(bra_bot - 0.005, bra_bot + 0.005, y)
            * (1 - smoothstep(bra_top - 0.005, bra_top + 0.005, y))
            * (~front_scoop)
            * (~back_scoop)
        )
        # Clean shoulder straps
        straps = (
            smoothstep(bra_top - 0.02, bra_top, y)
            * (1 - smoothstep(y_shoulder + 0.048, y_shoulder + 0.062, y))
            * smoothstep(0.052, 0.058, ax)
            * (1 - smoothstep(0.094, 0.100, ax))
        )
        bra_m = np.clip(np.maximum(bra_body, straps), 0.0, 1.0)
        bra_band = bra_m * (1 - smoothstep(bra_bot + 0.018, bra_bot + 0.024, y))
        bra_col = shorts_col * (1 - bra_band[:, :, None]) + band_col * bra_band[:, :, None]
        albedo = albedo * (1 - bra_m[:, :, None]) + bra_col * bra_m[:, :, None]
        roughness = roughness * (1 - bra_m) + 0.84 * bra_m
        height = height + bra_m * (0.26 + weave * 0.06)

    albedo_u8 = np.clip(albedo * 255.0, 0, 255).astype(np.uint8)
    rough_u8 = np.clip(roughness * 255.0, 0, 255).astype(np.uint8)
    norm_u8 = height_to_normal_map(height, strength=2.6)
    return albedo_u8, norm_u8, rough_u8


def bake_ecorche_muscle_textures(pos_map, nrm_map, mask_map, joints):
    """
    Bake a high-resolution sculpted Ecorche Muscular Anatomy PBR texture set
    (albedo + relief normal + sheen roughness) directly inspired by classical
    full-body muscular atlases (striated muscle bellies + pearlescent white
    fascia/aponeuroses/tendons, front & back).
    """
    H, W, _ = pos_map.shape
    x = pos_map[:, :, 0]
    y = pos_map[:, :, 1]
    z = pos_map[:, :, 2]
    ax = np.abs(x)
    nz = nrm_map[:, :, 2]

    y_pelvis = joints["pelvis_y"]
    y_shoulder = joints["shoulder_y"]
    y_head = joints["head_y"]
    y_neck = joints["neck_y"]
    y_knee = joints["knee_y"]
    y_ankle = joints["ankle_y"]
    torso_z = joints["torso_z"]
    eye_l = joints["l_eye"]
    eye_r = joints["r_eye"]

    is_front = z >= (torso_z - 0.005)
    is_back = ~is_front

    # Palette: rich anatomical crimson-terracotta muscle vs deep fascial groove vs pearlescent ivory tendon
    c_muscle_hi = np.array([0.82, 0.37, 0.27], dtype=np.float32)
    c_muscle_mid = np.array([0.66, 0.23, 0.17], dtype=np.float32)
    c_muscle_deep = np.array([0.38, 0.11, 0.09], dtype=np.float32)
    c_fascia = np.array([0.92, 0.89, 0.85], dtype=np.float32)
    c_tendon_warm = np.array([0.84, 0.76, 0.69], dtype=np.float32)

    # 1. Compute anatomically oriented muscle fiber striations
    # Default longitudinal fibers (limbs, rectus abdominis, back erectors)
    fiber_coord = x * 290.0 + z * 240.0
    # Pectoralis major fan fibers radiating from lateral shoulder to sternum
    pec_band = is_front & (y > y_pelvis + 0.22) & (y < y_shoulder + 0.02) & (ax < 0.165)
    pec_angle = np.arctan2(y - (y_shoulder - 0.07), ax - 0.17)
    fiber_coord = np.where(pec_band, pec_angle * 48.0, fiber_coord)
    # External obliques diagonal fibers
    oblique_band = is_front & (y > y_pelvis + 0.02) & (y < y_pelvis + 0.23) & (ax > 0.072) & (ax < 0.165)
    fiber_coord = np.where(oblique_band, (ax * 0.85 + y * 0.55) * 320.0, fiber_coord)
    # Posterior trapezius & latissimus dorsi sweeping diagonal fibers
    trap_band = is_back & (y > y_pelvis + 0.18) & (y < y_shoulder + 0.06) & (ax < 0.175)
    fiber_coord = np.where(trap_band, (ax * 0.65 - (y - y_shoulder) * 0.78) * 300.0, fiber_coord)
    # Gluteus maximus sweeping curved fibers
    glute_band = is_back & (y > y_pelvis - 0.14) & (y < y_pelvis + 0.06) & (ax < 0.185)
    fiber_coord = np.where(glute_band, (ax * 0.7 + y * 0.7) * 280.0, fiber_coord)

    # Multi-harmonic fiber striation pattern (finer, silkier anatomical fascicle bundles)
    striation = (
        0.46 * np.sin(fiber_coord * 1.15)
        + 0.30 * np.sin(fiber_coord * 2.45 + 0.7)
        + 0.24 * np.sin(fiber_coord * 5.2 + 1.4)
    )
    striation_01 = np.clip(striation * 0.5 + 0.5, 0.0, 1.0)
    # Feather noise so tendon-to-muscle boundaries look organic, never geometric
    feather = 0.08 * np.sin(x * 180.0 + y * 140.0) + 0.05 * np.cos(z * 210.0 - y * 190.0)

    # 2. Anatomical muscle belly sculpting (height & separation grooves)
    belly = np.full((H, W), 0.55, dtype=np.float32)
    groove = np.zeros((H, W), dtype=np.float32)

    # Pectoralis major twin pads
    pec_y = y_pelvis + (y_shoulder - y_pelvis) * 0.72
    pec_pad = np.exp(-(((ax - 0.082) / 0.062) ** 2 + ((y - pec_y) / 0.062) ** 2)) * is_front
    belly += pec_pad * 0.45
    # Lower pec crease
    groove += np.exp(-((y - (pec_y - 0.056)) / 0.008) ** 2) * smoothstep(0.015, 0.04, ax) * (1 - smoothstep(0.11, 0.15, ax)) * is_front * 0.75

    # Rectus abdominis (6-pack segmented blocks + tendinous intersections)
    ab_region = is_front * (1 - smoothstep(0.058, 0.072, ax)) * smoothstep(y_pelvis + 0.01, y_pelvis + 0.04, y) * (1 - smoothstep(pec_y - 0.06, pec_y - 0.03, y))
    ab_segs = np.sin((y - (y_pelvis + 0.02)) * 42.0) ** 2
    belly += ab_region * (0.28 * ab_segs * np.exp(-((ax - 0.034) / 0.025) ** 2))
    # Horizontal tendinous intersections & semilunaris lateral border
    ab_horiz = np.exp(-((np.cos((y - (y_pelvis + 0.02)) * 42.0)) / 0.22) ** 2) * ab_region
    semilunaris = np.exp(-((ax - 0.066) / 0.007) ** 2) * smoothstep(y_pelvis + 0.01, y_pelvis + 0.04, y) * (1 - smoothstep(pec_y - 0.06, pec_y - 0.03, y)) * is_front
    groove += np.clip(semilunaris * 0.7, 0.0, 1.0)

    # Quadriceps heads separation (anterior thighs)
    thigh_m = smoothstep(y_knee + 0.05, y_knee + 0.10, y) * (1 - smoothstep(y_pelvis - 0.10, y_pelvis - 0.04, y))
    quad_groove = (
        np.exp(-((ax - 0.088) / 0.007) ** 2) + np.exp(-((ax - 0.125) / 0.007) ** 2)
    ) * thigh_m * is_front
    groove += quad_groove * 0.55

    # Gluteus maximus contour & cleft (posterior)
    glute_cleft = np.exp(-(ax / 0.012) ** 2) * smoothstep(y_pelvis - 0.14, y_pelvis - 0.09, y) * (1 - smoothstep(y_pelvis + 0.02, y_pelvis + 0.06, y)) * is_back
    glute_fold = np.exp(-((y - (y_pelvis - 0.135)) / 0.010) ** 2) * smoothstep(0.02, 0.06, ax) * (1 - smoothstep(0.13, 0.17, ax)) * is_back
    groove += (glute_cleft * 0.9 + glute_fold * 0.7)

    # 3. Pearlescent White Fascia, Aponeuroses & Tendons (iconic look from user's reference image!)
    fascia = np.zeros((H, W), dtype=np.float32)

    # (a) Cranial Galea Aponeurotica (white skull cap on top/back of head)
    fascia = np.maximum(
        fascia,
        smoothstep(y_head + 0.052, y_head + 0.078, y) * (1 - smoothstep(torso_z + 0.075, torso_z + 0.105, z)) * 0.95,
    )
    # (b) Anterior Sternum + Linea Alba + Abdominal tendinous bands + Pelvic V-aponeurosis
    linea_alba = np.exp(-(ax / 0.011) ** 2) * smoothstep(y_pelvis - 0.07, y_pelvis - 0.02, y) * (1 - smoothstep(y_shoulder - 0.02, y_shoulder + 0.02, y)) * is_front
    pelvic_v = (
        smoothstep(y_pelvis - 0.10, y_pelvis - 0.05, y)
        * (1 - smoothstep(y_pelvis + 0.01, y_pelvis + 0.05, y))
        * (1 - smoothstep(0.045 + (y - (y_pelvis - 0.08)) * 0.55, 0.075 + (y - (y_pelvis - 0.08)) * 0.55, ax))
        * is_front
    )
    clavicle_band = np.exp(-((y - (y_shoulder + 0.015)) / 0.012) ** 2) * (1 - smoothstep(0.12, 0.165, ax)) * is_front
    fascia = np.maximum(fascia, np.clip(linea_alba * 0.88 + ab_horiz * 0.55 + pelvic_v * 0.88 + clavicle_band * 0.75, 0.0, 0.95))

    # (c) Posterior Spine & Iconic White Thoracolumbar Fascia Diamond!
    spine_ridge = np.exp(-(ax / 0.013) ** 2) * smoothstep(y_pelvis - 0.06, y_pelvis, y) * (1 - smoothstep(y_neck + 0.02, y_neck + 0.06, y)) * is_back
    tl_w = 0.065 * np.exp(-((y - (y_pelvis + 0.06)) / 0.10) ** 2) + 0.015
    tl_fascia = np.exp(-((ax / tl_w) ** 2)) * smoothstep(y_pelvis - 0.05, y_pelvis + 0.01, y) * (1 - smoothstep(y_pelvis + 0.17, y_pelvis + 0.23, y)) * is_back
    scap_spine = np.exp(-((y - (y_shoulder - 0.035)) / 0.014) ** 2) * smoothstep(0.03, 0.06, ax) * (1 - smoothstep(0.12, 0.16, ax)) * is_back
    fascia = np.maximum(fascia, np.clip(spine_ridge * 0.92 + tl_fascia * 0.88 + scap_spine * 0.65, 0.0, 0.96))

    # (d) Patellar Tendon / Knee Aponeurosis & Anterior Tibial Shin Crest
    patella = np.exp(-(((ax - 0.095) / 0.032) ** 2 + ((y - (y_knee - 0.005)) / 0.048) ** 2)) * is_front
    shin_tibia = np.exp(-(((ax - 0.088) / 0.016) ** 2)) * smoothstep(y_ankle + 0.03, y_ankle + 0.07, y) * (1 - smoothstep(y_knee - 0.04, y_knee, y)) * is_front
    fascia = np.maximum(fascia, np.clip(patella * 0.90 + shin_tibia * 0.80, 0.0, 0.92))

    # (e) Achilles Tendon (posterior lower leg) & Ankle/Wrist Retinacula
    achilles = np.exp(-(((ax - 0.088) / 0.017) ** 2)) * smoothstep(y_ankle - 0.02, y_ankle + 0.03, y) * (1 - smoothstep(y_ankle + 0.16, y_ankle + 0.23, y)) * is_back
    ankle_band = np.exp(-((y - (y_ankle + 0.012)) / 0.015) ** 2)
    wrist_y = joints["l_hand"][1] + 0.065
    wrist_band = np.exp(-((y - wrist_y) / 0.014) ** 2) * smoothstep(0.19, 0.23, ax)
    elbow_y = joints["l_elbow"][1]
    elbow_tendon = np.exp(-((y - elbow_y) / 0.022) ** 2) * smoothstep(0.18, 0.23, ax) * 0.65
    fascia = np.maximum(fascia, np.clip(achilles * 0.92 + ankle_band * 0.78 + wrist_band * 0.82 + elbow_tendon, 0.0, 0.94))

    # Compose muscle color from striation + belly + grooves + pearlescent fascia
    m_col = (
        c_muscle_mid[None, None, :] * (1 - striation_01[:, :, None])
        + c_muscle_hi[None, None, :] * striation_01[:, :, None]
    )
    # Deepen crevices
    groove_c = np.clip(groove, 0.0, 1.0)
    m_col = m_col * (1 - groove_c[:, :, None] * 0.65) + c_muscle_deep[None, None, :] * (groove_c[:, :, None] * 0.65)
    # Blend warm tendon transition into bright ivory fascia with organic feathered edges
    fascia_org = np.clip(fascia + feather * smoothstep(0.08, 0.45, fascia), 0.0, 1.0)
    tendon_edge = smoothstep(0.16, 0.52, fascia_org)
    fascia_core = smoothstep(0.46, 0.84, fascia_org)
    albedo = m_col * (1 - tendon_edge[:, :, None]) + c_tendon_warm[None, None, :] * tendon_edge[:, :, None]
    albedo = albedo * (1 - fascia_core[:, :, None]) + c_fascia[None, None, :] * fascia_core[:, :, None]
    # Subtle spinous process bumps along posterior midline vertebra line
    spinous = (
        np.exp(-(ax / 0.008) ** 2)
        * (np.sin(y * 190.0) ** 4)
        * smoothstep(y_pelvis, y_pelvis + 0.05, y)
        * (1 - smoothstep(y_neck, y_neck + 0.04, y))
        * is_back
    )
    albedo = albedo * (1 - spinous[:, :, None] * 0.18) + np.array([0.96, 0.94, 0.90], dtype=np.float32)[None, None, :] * (spinous[:, :, None] * 0.18)

    # Eyes stay realistic dark anatomical eyes
    is_eye = mask_map == 2
    if np.any(is_eye):
        d_el = np.sqrt((x - eye_l[0]) ** 2 + (y - eye_l[1]) ** 2)
        d_er = np.sqrt((x - eye_r[0]) ** 2 + (y - eye_r[1]) ** 2)
        d_e = np.minimum(d_el, d_er)
        iris_m = 1.0 - smoothstep(0.0052, 0.0068, d_e)
        eye_col = np.array([0.88, 0.86, 0.84], dtype=np.float32) * (1 - iris_m[:, :, None]) + np.array([0.12, 0.08, 0.06], dtype=np.float32) * iris_m[:, :, None]
        albedo = np.where(is_eye[:, :, None], eye_col, albedo)

    # Heightfield for tactile 3D muscle fiber relief normal map
    height = belly * 0.45 + striation_01 * (1.0 - fascia * 0.7) * 0.35 - groove_c * 0.50 + fascia_core * 0.12
    # Slightly glossy wet-satin muscle sheen, smoother pearlescent tendons
    roughness = 0.40 * (1 - fascia_core) + 0.28 * fascia_core + (1 - striation_01) * 0.08
    roughness = np.where(is_eye, 0.10, roughness)

    albedo_u8 = np.clip(albedo * 255.0, 0, 255).astype(np.uint8)
    rough_u8 = np.clip(roughness * 255.0, 0, 255).astype(np.uint8)
    norm_u8 = height_to_normal_map(height, strength=4.2)
    return albedo_u8, norm_u8, rough_u8


def pack_uv_glb(nodes_data, out_path):
    """Export binary glTF 2.0 (.glb) with POSITION, NORMAL, TEXCOORD_0, and uint32 indices."""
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
            "name": "ClinicalPBRSurface",
            "pbrMetallicRoughness": {
                "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                "metallicFactor": 0.0,
                "roughnessFactor": 0.55,
            },
            "doubleSided": False,
        }
    ]

    for node_name, pos, norm, uv, idx, extras in nodes_data:
        pos = np.ascontiguousarray(pos, dtype=np.float32)
        norm = np.ascontiguousarray(norm, dtype=np.float32)
        uv = np.ascontiguousarray(uv, dtype=np.float32)
        idx = np.ascontiguousarray(idx, dtype=np.uint32)

        bv_pos = add_bv(pos.tobytes(), 34962)
        bv_norm = add_bv(norm.tobytes(), 34962)
        bv_uv = add_bv(uv.tobytes(), 34962)
        bv_idx = add_bv(idx.tobytes(), 34963)

        acc_pos = len(accessors)
        accessors.append({
            "bufferView": bv_pos, "componentType": 5126, "count": int(len(pos)), "type": "VEC3",
            "min": [float(x) for x in pos.min(axis=0)], "max": [float(x) for x in pos.max(axis=0)],
        })
        acc_norm = len(accessors)
        accessors.append({"bufferView": bv_norm, "componentType": 5126, "count": int(len(norm)), "type": "VEC3"})
        acc_uv = len(accessors)
        accessors.append({"bufferView": bv_uv, "componentType": 5126, "count": int(len(uv)), "type": "VEC2"})
        acc_idx = len(accessors)
        accessors.append({
            "bufferView": bv_idx, "componentType": 5125, "count": int(len(idx)), "type": "SCALAR",
            "min": [int(idx.min())], "max": [int(idx.max())],
        })

        mesh_idx = len(meshes)
        meshes.append({
            "name": node_name,
            "primitives": [
                {
                    "attributes": {"POSITION": acc_pos, "NORMAL": acc_norm, "TEXCOORD_0": acc_uv},
                    "indices": acc_idx,
                    "material": 0,
                    "mode": 4,
                }
            ],
        })
        nodes.append({"name": node_name, "mesh": mesh_idx, "extras": extras})

    bin_blob = b"".join(buffer_chunks)
    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "MediBridge3D-PBR-Builder (MakeHuman/MPFB2 CC0)",
            "copyright": "Derived from MakeHuman / MPFB2 base mesh (CC0 1.0 Universal)",
        },
        "scene": 0,
        "scenes": [{"name": "MediBridgeBody", "nodes": list(range(len(nodes)))}],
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


def build_sex(sex, target_file, out_glb, bake_muscle=False):
    print(f"Building UV-mapped PBR {out_glb} ({sex})...")
    base_v, uvs, faces_v, faces_vt = load_obj_with_uv(os.path.join(RAW_DIR, "base.obj"))
    verts = apply_target(base_v, os.path.join(RAW_DIR, target_file), weight=1.0)
    if sex == "male":
        # Subtle athletic muscle definition (38% blend) for crisp anatomical landmarks
        verts = apply_target(verts, os.path.join(RAW_DIR, "universal-male-maxmuscle.target.gz"), weight=0.38)

    with open(os.path.join(RAW_DIR, "basemesh_vertex_groups.json"), "r", encoding="utf-8") as f:
        vg = json.load(f)

    body_set = expand_vg(vg["body"])
    l_eye_set = expand_vg(vg["helper-l-eye"])
    r_eye_set = expand_vg(vg["helper-r-eye"])

    body_fv, body_ft = [], []
    eye_fv, eye_ft = [], []
    for fv, ft in zip(faces_v, faces_vt):
        f0, f1, f2 = int(fv[0]), int(fv[1]), int(fv[2])
        if f0 in body_set and f1 in body_set and f2 in body_set:
            body_fv.append(fv)
            body_ft.append(ft)
        elif (f0 in l_eye_set and f1 in l_eye_set and f2 in l_eye_set) or (
            f0 in r_eye_set and f1 in r_eye_set and f2 in r_eye_set
        ):
            eye_fv.append(fv)
            eye_ft.append(ft)

    body_fv = np.array(body_fv, dtype=np.int32)
    body_ft = np.array(body_ft, dtype=np.int32)
    eye_fv = np.array(eye_fv, dtype=np.int32)
    eye_ft = np.array(eye_ft, dtype=np.int32)

    body_idx_list = sorted(body_set)
    verts = verts * 0.1
    verts[:, 1] -= verts[body_idx_list, 1].min()

    def jc(name):
        return verts[list(expand_vg(vg[name]))].mean(axis=0)

    pelvis_c = jc("joint-pelvis")
    verts[:, 0] -= pelvis_c[0]
    verts[:, 2] -= pelvis_c[2]

    joints_pre = {
        "pelvis_y": float(jc("joint-pelvis")[1]),
        "shoulder_y": float(0.5 * (jc("joint-l-shoulder")[1] + jc("joint-r-shoulder")[1])),
        "l_shoulder": jc("joint-l-shoulder"),
        "r_shoulder": jc("joint-r-shoulder"),
    }
    # Apply natural anatomical standing posture (arms comfortably lowered beside hips)
    verts = relax_arms_natural_pose(verts, joints_pre, angle_deg=24.0)

    joints = {
        "head_y": float(jc("joint-head")[1]),
        "neck_y": float(jc("joint-neck")[1]),
        "shoulder_y": float(0.5 * (jc("joint-l-shoulder")[1] + jc("joint-r-shoulder")[1])),
        "pelvis_y": float(jc("joint-pelvis")[1]),
        "knee_y": float(0.5 * (jc("joint-l-knee")[1] + jc("joint-r-knee")[1])),
        "ankle_y": float(0.5 * (jc("joint-l-ankle")[1] + jc("joint-r-ankle")[1])),
        "torso_z": float(jc("joint-spine-2")[2]),
        "l_shoulder": jc("joint-l-shoulder"),
        "r_shoulder": jc("joint-r-shoulder"),
        "l_elbow": jc("joint-l-elbow"),
        "r_elbow": jc("joint-r-elbow"),
        "l_hand": jc("joint-l-hand"),
        "r_hand": jc("joint-r-hand"),
        "l_eye": jc("helper-l-eye"),
        "r_eye": jc("helper-r-eye"),
        "mouth": jc("joint-mouth"),
    }

    all_fv = np.vstack([body_fv, eye_fv])
    smooth_normals = compute_smooth_normals(verts, all_fv)

    # Rasterize UV atlas & bake high-res PBR textures
    print(f"  Rasterizing {TEX_SIZE}x{TEX_SIZE} UV position atlas for {sex}...")
    pos_map, nrm_map, mask_map = rasterize_uv_atlas(verts, smooth_normals, uvs, body_fv, body_ft, eye_fv, eye_ft, TEX_SIZE)

    print(f"  Baking realistic skin + apparel PBR textures for {sex}...")
    skin_alb, skin_nrm, skin_rgh = bake_skin_textures(pos_map, nrm_map, mask_map, joints, sex)
    Image.fromarray(skin_alb).save(os.path.join(TEX_DIR, f"skin_{sex}_albedo.jpg"), quality=92, optimize=True)
    if sex == "male":
        Image.fromarray(skin_nrm).save(os.path.join(TEX_DIR, "skin_normal.png"), optimize=True)
        Image.fromarray(skin_rgh).save(os.path.join(TEX_DIR, "skin_roughness.jpg"), quality=88, optimize=True)

    if bake_muscle:
        print("  Baking sculpted 1024x1024 Ecorche Muscle + Fascia PBR textures...")
        m_alb, m_nrm, m_rgh = bake_ecorche_muscle_textures(pos_map, nrm_map, mask_map, joints)
        Image.fromarray(m_alb).save(os.path.join(TEX_DIR, "muscle_albedo.jpg"), quality=93, optimize=True)
        Image.fromarray(m_nrm).save(os.path.join(TEX_DIR, "muscle_normal.png"), optimize=True)
        Image.fromarray(m_rgh).save(os.path.join(TEX_DIR, "muscle_roughness.jpg"), quality=88, optimize=True)

    # Partition faces by clinical region ID preserving exact (v, vt) UV seams
    region_tris = defaultdict(list)
    for fv, ft in zip(body_fv, body_ft):
        c = verts[list(fv)].mean(axis=0)
        rid = classify_region(float(c[0]), float(c[1]), float(c[2]), joints, sex)
        region_tris[rid].append((fv, ft))
    for fv, ft in zip(eye_fv, eye_ft):
        region_tris["head"].append((fv, ft))

    nodes_data = []
    total_tris = 0
    for rid in sorted(region_tris.keys()):
        pair_to_idx = {}
        pos_list, nrm_list, uv_list, idx_list = [], [], [], []
        for fv, ft in region_tris[rid]:
            for k in range(3):
                key = (int(fv[k]), int(ft[k]))
                vi = pair_to_idx.get(key)
                if vi is None:
                    vi = len(pos_list)
                    pair_to_idx[key] = vi
                    pos_list.append(verts[key[0]])
                    nrm_list.append(smooth_normals[key[0]])
                    # glTF UV origin is top-left -> flip V (1 - v_obj)
                    uv_list.append((uvs[key[1], 0], 1.0 - uvs[key[1], 1]))
                idx_list.append(vi)
            total_tris += 1
        lat = "right" if rid.startswith("r_") else ("left" if rid.startswith("l_") else "midline")
        nodes_data.append((
            f"region__{rid}",
            np.array(pos_list, dtype=np.float32),
            np.array(nrm_list, dtype=np.float32),
            np.array(uv_list, dtype=np.float32),
            np.array(idx_list, dtype=np.uint32),
            {"regionId": rid, "laterality": lat, "sex": sex},
        ))

    out_path = os.path.join(MODEL_DIR, out_glb)
    sz, sha = pack_uv_glb(nodes_data, out_path)
    print(f"  -> {out_glb}: {len(region_tris)}/36 regions, {total_tris} tris, {sz/1024:.1f} KB, sha={sha[:12]}...")
    return {"file": f"models/{out_glb}", "regions": len(region_tris), "triangles": total_tris, "sizeBytes": sz, "sha256": sha}


if __name__ == "__main__":
    m_meta = build_sex("male", "asian-male-young.target.gz", "male.glb", bake_muscle=True)
    f_meta = build_sex("female", "asian-female-young.target.gz", "female.glb", bake_muscle=False)

    # Update ASSET_MANIFEST.json with upgraded UV-mapped GLB hashes and PBR textures
    manifest_path = os.path.join(MODEL_DIR, "ASSET_MANIFEST.json")
    if os.path.exists(manifest_path):
        manifest = json.load(open(manifest_path, encoding="utf-8"))
        manifest["surfaces"]["male"].update(m_meta)
        manifest["surfaces"]["female"].update(f_meta)
        manifest["textures"] = [
            "textures/skin_male_albedo.jpg",
            "textures/skin_female_albedo.jpg",
            "textures/skin_normal.png",
            "textures/skin_roughness.jpg",
            "textures/muscle_albedo.jpg",
            "textures/muscle_normal.png",
            "textures/muscle_roughness.jpg",
        ]
        with open(manifest_path, "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2, ensure_ascii=False)
    print("ALL PBR TEXTURES AND UV-MAPPED GLB MODELS BUILT SUCCESSFULLY!")
