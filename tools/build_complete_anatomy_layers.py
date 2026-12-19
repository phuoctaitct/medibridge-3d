"""
Build COMPLETE, symmetrical, bilateral BodyParts3D (DBCLS, CC BY-SA 2.1 Japan)
anatomical 3D GLB layers aligned to MakeHuman surface models:
  - skeleton.glb : 80 bilateral bones (full cranium, full spine C1-L5+sacrum,
                   all 12 rib pairs, sternum, clavicles, scapulae, pelvis,
                   humeri, radii, ulnae, femora, patellae, tibiae, fibulae)
  - organs.glb   : 24 visceral & neuro structures (cerebrum, cerebellum, heart,
                   vena cavae, 5 lung lobes, trachea, esophagus, liver,
                   gallbladder, stomach, spleen, pancreas, L/R kidneys,
                   duodenum, jejunum, ileum, colon, rectum, urinary bladder)
  - muscles.glb  : 36 bilateral major superficial muscles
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

BONE_COL = (0.88, 0.84, 0.74)
BONE_SPINE = (0.85, 0.80, 0.70)
BONE_RIB = (0.86, 0.82, 0.72)

ORGANS = [
    ("FMA61822", "organ__brain", "Đại não", "Cerebral hemispheres", "head", (0.78, 0.62, 0.60), 7.0),
    ("FMA67944", "organ__cerebellum", "Tiểu não", "Cerebellum", "head", (0.72, 0.54, 0.52), 7.0),
    ("FMA7274", "organ__heart", "Tim", "Heart", "l_chest", (0.62, 0.09, 0.12), 5.5),
    ("FMA4720", "organ__svc", "Tĩnh mạch chủ trên", "Superior vena cava", "chest", (0.16, 0.30, 0.64), 4.0),
    ("FMA10951", "organ__ivc", "Tĩnh mạch chủ dưới", "Inferior vena cava", "epigastrium", (0.16, 0.30, 0.64), 4.5),
    ("FMA7333", "organ__r_lung_upper", "Phổi phải (thùy trên)", "Right lung (upper lobe)", "r_chest", (0.76, 0.42, 0.44), 6.0),
    ("FMA7383", "organ__r_lung_mid", "Phổi phải (thùy giữa)", "Right lung (middle lobe)", "r_chest", (0.76, 0.42, 0.44), 6.0),
    ("FMA7337", "organ__r_lung_lower", "Phổi phải (thùy dưới)", "Right lung (lower lobe)", "r_chest", (0.76, 0.42, 0.44), 6.5),
    ("FMA7370", "organ__l_lung_upper", "Phổi trái (thùy trên)", "Left lung (upper lobe)", "l_chest", (0.76, 0.42, 0.44), 6.0),
    ("FMA7371", "organ__l_lung_lower", "Phổi trái (thùy dưới)", "Left lung (lower lobe)", "l_chest", (0.76, 0.42, 0.44), 6.5),
    ("FMA7394", "organ__trachea", "Khí quản", "Trachea", "neck", (0.78, 0.68, 0.60), 4.5),
    ("FMA7131", "organ__esophagus", "Thực quản", "Esophagus", "chest", (0.72, 0.46, 0.42), 4.5),
    ("FMA7197", "organ__liver", "Gan", "Liver", "r_upper_abd", (0.46, 0.12, 0.10), 6.0),
    ("FMA7202", "organ__gallbladder", "Túi mật", "Gallbladder", "r_upper_abd", (0.16, 0.46, 0.18), 3.5),
    ("FMA7148", "organ__stomach", "Dạ dày", "Stomach", "epigastrium", (0.72, 0.36, 0.30), 5.0),
    ("FMA7196", "organ__spleen", "Lách", "Spleen", "l_upper_abd", (0.40, 0.12, 0.26), 4.5),
    ("FMA7198nsn", "organ__pancreas", "Tụy", "Pancreas", "epigastrium", (0.78, 0.62, 0.32), 4.5),
    ("FMA7204", "organ__r_kidney", "Thận phải", "Right kidney", "r_flank", (0.48, 0.16, 0.14), 4.5),
    ("FMA7205", "organ__l_kidney", "Thận trái", "Left kidney", "l_flank", (0.48, 0.16, 0.14), 4.5),
    ("FMA7206", "organ__duodenum", "Tá tràng", "Duodenum", "umbilical", (0.74, 0.48, 0.38), 4.5),
    ("FMA7207", "organ__jejunum", "Hỗng tràng (ruột non)", "Jejunum (small intestine)", "umbilical", (0.76, 0.50, 0.44), 6.5),
    ("FMA7208", "organ__ileum", "Hồi tràng (ruột non)", "Ileum (small intestine)", "r_lower_abd", (0.76, 0.50, 0.44), 6.5),
    ("FMA14543nsn", "organ__colon", "Đại tràng", "Colon (large intestine)", "umbilical", (0.68, 0.44, 0.38), 6.5),
    ("FMA14544", "organ__rectum", "Trực tràng", "Rectum", "lower_abd", (0.66, 0.40, 0.35), 4.5),
    ("FMA15900", "organ__bladder", "Bàng quang", "Urinary bladder", "lower_abd", (0.74, 0.50, 0.36), 4.5),
]

SKELETON = [
    # Complete Cranium & Face
    ("FMA52734", "bone__frontal", "Xương trán", "Frontal bone", "head", BONE_COL, 6.0),
    ("FMA52735", "bone__occipital", "Xương chẩm", "Occipital bone", "head", BONE_COL, 6.0),
    ("FMA52789", "bone__l_parietal", "Xương đỉnh trái", "Left parietal bone", "head", BONE_COL, 6.0),
    ("FMA52788", "bone__r_parietal", "Xương đỉnh phải", "Right parietal bone", "head", BONE_COL, 6.0),
    ("FMA52739", "bone__l_temporal", "Xương thái dương trái", "Left temporal bone", "head", BONE_COL, 5.5),
    ("FMA52738", "bone__r_temporal", "Xương thái dương phải", "Right temporal bone", "head", BONE_COL, 5.5),
    ("FMA52736", "bone__sphenoid", "Xương bướm", "Sphenoid bone", "head", BONE_COL, 6.0),
    ("FMA53650", "bone__l_maxilla", "Xương hàm trên trái", "Left maxilla", "head", BONE_COL, 5.5),
    ("FMA53649", "bone__r_maxilla", "Xương hàm trên phải", "Right maxilla", "head", BONE_COL, 5.5),
    ("FMA52748", "bone__mandible", "Xương hàm dưới", "Mandible", "head", BONE_COL, 5.5),
    # Sternum
    ("FMA7487", "bone__sternum", "Thân xương ức", "Body of sternum", "chest", BONE_COL, 5.5),
    ("FMA7488", "bone__xiphoid", "Mỏm kiếm xương ức", "Xiphoid process", "epigastrium", BONE_COL, 4.5),
    # Complete Spine (C1-C7, T1-T12, L1-L5, Sacrum)
    ("FMA12519", "bone__c1", "Đốt sống cổ C1", "Cervical vertebra C1 (Atlas)", "neck", BONE_SPINE, 5.0),
    ("FMA12520", "bone__c2", "Đốt sống cổ C2", "Cervical vertebra C2 (Axis)", "neck", BONE_SPINE, 5.0),
    ("FMA12521", "bone__c3", "Đốt sống cổ C3", "Cervical vertebra C3", "neck", BONE_SPINE, 5.0),
    ("FMA12522", "bone__c4", "Đốt sống cổ C4", "Cervical vertebra C4", "neck", BONE_SPINE, 5.0),
    ("FMA12523", "bone__c5", "Đốt sống cổ C5", "Cervical vertebra C5", "neck", BONE_SPINE, 5.0),
    ("FMA12524", "bone__c6", "Đốt sống cổ C6", "Cervical vertebra C6", "neck", BONE_SPINE, 5.0),
    ("FMA12525", "bone__c7", "Đốt sống cổ C7", "Cervical vertebra C7", "neck", BONE_SPINE, 5.0),
    ("FMA9165", "bone__t1", "Đốt sống ngực T1", "Thoracic vertebra T1", "upper_back", BONE_SPINE, 5.5),
    ("FMA9187", "bone__t2", "Đốt sống ngực T2", "Thoracic vertebra T2", "upper_back", BONE_SPINE, 5.5),
    ("FMA9209", "bone__t3", "Đốt sống ngực T3", "Thoracic vertebra T3", "upper_back", BONE_SPINE, 5.5),
    ("FMA9248", "bone__t4", "Đốt sống ngực T4", "Thoracic vertebra T4", "upper_back", BONE_SPINE, 5.5),
    ("FMA9922", "bone__t5", "Đốt sống ngực T5", "Thoracic vertebra T5", "upper_back", BONE_SPINE, 5.5),
    ("FMA9945", "bone__t6", "Đốt sống ngực T6", "Thoracic vertebra T6", "upper_back", BONE_SPINE, 5.5),
    ("FMA9968", "bone__t7", "Đốt sống ngực T7", "Thoracic vertebra T7", "upper_back", BONE_SPINE, 5.5),
    ("FMA9991", "bone__t8", "Đốt sống ngực T8", "Thoracic vertebra T8", "upper_back", BONE_SPINE, 5.5),
    ("FMA10014", "bone__t9", "Đốt sống ngực T9", "Thoracic vertebra T9", "upper_back", BONE_SPINE, 5.5),
    ("FMA10037", "bone__t10", "Đốt sống ngực T10", "Thoracic vertebra T10", "upper_back", BONE_SPINE, 5.5),
    ("FMA10059", "bone__t11", "Đốt sống ngực T11", "Thoracic vertebra T11", "upper_back", BONE_SPINE, 5.5),
    ("FMA10081", "bone__t12", "Đốt sống ngực T12", "Thoracic vertebra T12", "upper_back", BONE_SPINE, 5.5),
    ("FMA13072", "bone__l1", "Đốt sống thắt lưng L1", "Lumbar vertebra L1", "lower_back", BONE_SPINE, 5.5),
    ("FMA13073", "bone__l2", "Đốt sống thắt lưng L2", "Lumbar vertebra L2", "lower_back", BONE_SPINE, 5.5),
    ("FMA13074", "bone__l3", "Đốt sống thắt lưng L3", "Lumbar vertebra L3", "lower_back", BONE_SPINE, 5.5),
    ("FMA13075", "bone__l4", "Đốt sống thắt lưng L4", "Lumbar vertebra L4", "lower_back", BONE_SPINE, 5.5),
    ("FMA13076", "bone__l5", "Đốt sống thắt lưng L5", "Lumbar vertebra L5", "lower_back", BONE_SPINE, 5.5),
    ("FMA16202", "bone__sacrum", "Xương cùng", "Sacrum", "lower_back", BONE_SPINE, 6.5),
    # Complete 12 Rib Pairs (Left 1-12, Right 1-12)
    ("FMA7987", "bone__l_rib1", "Xương sườn trái 1", "Left rib 1", "l_chest", BONE_RIB, 6.5),
    ("FMA8012", "bone__l_rib2", "Xương sườn trái 2", "Left rib 2", "l_chest", BONE_RIB, 7.0),
    ("FMA8039", "bone__l_rib3", "Xương sườn trái 3", "Left rib 3", "l_chest", BONE_RIB, 7.5),
    ("FMA8148", "bone__l_rib4", "Xương sườn trái 4", "Left rib 4", "l_chest", BONE_RIB, 7.5),
    ("FMA8093", "bone__l_rib5", "Xương sườn trái 5", "Left rib 5", "l_chest", BONE_RIB, 7.5),
    ("FMA8202", "bone__l_rib6", "Xương sườn trái 6", "Left rib 6", "l_chest", BONE_RIB, 7.5),
    ("FMA8256", "bone__l_rib7", "Xương sườn trái 7", "Left rib 7", "l_upper_abd", BONE_RIB, 7.5),
    ("FMA8310", "bone__l_rib8", "Xương sườn trái 8", "Left rib 8", "l_upper_abd", BONE_RIB, 7.5),
    ("FMA8391", "bone__l_rib9", "Xương sườn trái 9", "Left rib 9", "l_upper_abd", BONE_RIB, 7.5),
    ("FMA8472", "bone__l_rib10", "Xương sườn trái 10", "Left rib 10", "l_upper_abd", BONE_RIB, 7.0),
    ("FMA8532", "bone__l_rib11", "Xương sườn trái 11", "Left rib 11", "l_flank", BONE_RIB, 6.5),
    ("FMA8534", "bone__l_rib12", "Xương sườn trái 12", "Left rib 12", "l_flank", BONE_RIB, 6.0),
    ("FMA7857", "bone__r_rib1", "Xương sườn phải 1", "Right rib 1", "r_chest", BONE_RIB, 6.5),
    ("FMA7882", "bone__r_rib2", "Xương sườn phải 2", "Right rib 2", "r_chest", BONE_RIB, 7.0),
    ("FMA7909", "bone__r_rib3", "Xương sườn phải 3", "Right rib 3", "r_chest", BONE_RIB, 7.5),
    ("FMA7957", "bone__r_rib4", "Xương sườn phải 4", "Right rib 4", "r_chest", BONE_RIB, 7.5),
    ("FMA8066", "bone__r_rib5", "Xương sườn phải 5", "Right rib 5", "r_chest", BONE_RIB, 7.5),
    ("FMA8175", "bone__r_rib6", "Xương sườn phải 6", "Right rib 6", "r_chest", BONE_RIB, 7.5),
    ("FMA8229", "bone__r_rib7", "Xương sườn phải 7", "Right rib 7", "r_upper_abd", BONE_RIB, 7.5),
    ("FMA8283", "bone__r_rib8", "Xương sườn phải 8", "Right rib 8", "r_upper_abd", BONE_RIB, 7.5),
    ("FMA8364", "bone__r_rib9", "Xương sườn phải 9", "Right rib 9", "r_upper_abd", BONE_RIB, 7.5),
    ("FMA8445", "bone__r_rib10", "Xương sườn phải 10", "Right rib 10", "r_upper_abd", BONE_RIB, 7.0),
    ("FMA8531", "bone__r_rib11", "Xương sườn phải 11", "Right rib 11", "r_flank", BONE_RIB, 6.5),
    ("FMA8533", "bone__r_rib12", "Xương sườn phải 12", "Right rib 12", "r_flank", BONE_RIB, 6.0),
    # Shoulder & Pelvic Girdles + Complete Bilateral Limbs
    ("FMA13322", "bone__r_clavicle", "Xương đòn phải", "Right clavicle", "r_shoulder", BONE_COL, 5.0),
    ("FMA13323", "bone__l_clavicle", "Xương đòn trái", "Left clavicle", "l_shoulder", BONE_COL, 5.0),
    ("FMA13395", "bone__r_scapula", "Xương bả vai phải", "Right scapula", "upper_back", BONE_COL, 8.0),
    ("FMA13396", "bone__l_scapula", "Xương bả vai trái", "Left scapula", "upper_back", BONE_COL, 8.0),
    ("FMA16586", "bone__r_hip", "Xương chậu phải", "Right hip bone", "r_hip", BONE_COL, 6.5),
    ("FMA16587", "bone__l_hip", "Xương chậu trái", "Left hip bone", "l_hip", BONE_COL, 6.5),
    ("FMA23130", "bone__r_humerus", "Xương cánh tay phải", "Right humerus", "r_arm", BONE_COL, 6.5),
    ("FMA23131", "bone__l_humerus", "Xương cánh tay trái", "Left humerus", "l_arm", BONE_COL, 6.5),
    ("FMA23464", "bone__r_radius", "Xương quay phải", "Right radius", "r_forearm", BONE_COL, 5.0),
    ("FMA23465", "bone__l_radius", "Xương quay trái", "Left radius", "l_forearm", BONE_COL, 5.0),
    ("FMA23467", "bone__r_ulna", "Xương trụ phải", "Right ulna", "r_forearm", BONE_COL, 5.0),
    ("FMA23468", "bone__l_ulna", "Xương trụ trái", "Left ulna", "l_forearm", BONE_COL, 5.0),
    ("FMA24474", "bone__r_femur", "Xương đùi phải", "Right femur", "r_thigh", BONE_COL, 6.5),
    ("FMA24475", "bone__l_femur", "Xương đùi trái", "Left femur", "l_thigh", BONE_COL, 6.5),
    ("FMA24486", "bone__r_patella", "Xương bánh chè phải", "Right patella", "r_knee", BONE_COL, 4.0),
    ("FMA24487", "bone__l_patella", "Xương bánh chè trái", "Left patella", "l_knee", BONE_COL, 4.0),
    ("FMA24477", "bone__r_tibia", "Xương chày phải", "Right tibia", "r_leg", BONE_COL, 6.0),
    ("FMA24478", "bone__l_tibia", "Xương chày trái", "Left tibia", "l_leg", BONE_COL, 6.0),
    ("FMA24480", "bone__r_fibula", "Xương mác phải", "Right fibula", "r_leg", BONE_COL, 5.5),
    ("FMA24481", "bone__l_fibula", "Xương mác trái", "Left fibula", "l_leg", BONE_COL, 5.5),
]

MUSCLES = [
    ("FMA45874", "muscle__r_pec_abd", "Cơ ngực lớn phải", "Right pectoralis major", "r_chest", (0.64, 0.18, 0.15), 5.5),
    ("FMA45875", "muscle__l_pec_abd", "Cơ ngực lớn trái", "Left pectoralis major", "l_chest", (0.64, 0.18, 0.15), 5.5),
    ("FMA34690", "muscle__r_pec_clav", "Cơ ngực lớn phải (đòn)", "Right pectoralis major (clav.)", "r_chest", (0.66, 0.20, 0.16), 5.5),
    ("FMA34691", "muscle__l_pec_clav", "Cơ ngực lớn trái (đòn)", "Left pectoralis major (clav.)", "l_chest", (0.66, 0.20, 0.16), 5.5),
    ("FMA34682", "muscle__r_deltoid", "Cơ delta phải", "Right deltoid", "r_shoulder", (0.68, 0.22, 0.18), 6.5),
    ("FMA34683", "muscle__l_deltoid", "Cơ delta trái", "Left deltoid", "l_shoulder", (0.68, 0.22, 0.18), 6.5),
    ("FMA13408", "muscle__r_scm", "Cơ ức đòn chũm phải", "Right sternocleidomastoid", "neck", (0.65, 0.20, 0.16), 6.5),
    ("FMA13409", "muscle__l_scm", "Cơ ức đòn chũm trái", "Left sternocleidomastoid", "neck", (0.65, 0.20, 0.16), 6.5),
    ("FMA13377", "muscle__r_rectus_abd", "Cơ thẳng bụng phải", "Right rectus abdominis", "r_upper_abd", (0.62, 0.17, 0.14), 9.0),
    ("FMA13378", "muscle__l_rectus_abd", "Cơ thẳng bụng trái", "Left rectus abdominis", "l_upper_abd", (0.62, 0.17, 0.14), 9.0),
    ("FMA37686", "muscle__r_biceps", "Cơ nhị đầu cánh tay phải", "Right biceps brachii", "r_arm", (0.66, 0.19, 0.16), 6.5),
    ("FMA37687", "muscle__l_biceps", "Cơ nhị đầu cánh tay trái", "Left biceps brachii", "l_arm", (0.66, 0.19, 0.16), 6.5),
    ("FMA37699", "muscle__r_triceps", "Cơ tam đầu cánh tay phải", "Right triceps brachii", "r_arm", (0.60, 0.16, 0.13), 7.0),
    ("FMA37700", "muscle__l_triceps", "Cơ tam đầu cánh tay trái", "Left triceps brachii", "l_arm", (0.60, 0.16, 0.13), 7.0),
    ("FMA33586", "muscle__r_trap", "Cơ thang phải", "Right trapezius", "upper_back", (0.60, 0.16, 0.14), 7.5),
    ("FMA33587", "muscle__l_trap", "Cơ thang trái", "Left trapezius", "upper_back", (0.60, 0.16, 0.14), 7.5),
    ("FMA13358", "muscle__r_lat", "Cơ lưng rộng phải", "Right latissimus dorsi", "r_flank", (0.58, 0.15, 0.13), 10.5),
    ("FMA13359", "muscle__l_lat", "Cơ lưng rộng trái", "Left latissimus dorsi", "l_flank", (0.58, 0.15, 0.13), 10.5),
    ("FMA22328", "muscle__r_glute", "Cơ mông lớn phải", "Right gluteus maximus", "r_hip", (0.61, 0.17, 0.14), 7.0),
    ("FMA22329", "muscle__l_glute", "Cơ mông lớn trái", "Left gluteus maximus", "l_hip", (0.61, 0.17, 0.14), 7.0),
    ("FMA38928", "muscle__r_rf", "Cơ thẳng đùi phải", "Right rectus femoris", "r_thigh", (0.64, 0.19, 0.15), 8.5),
    ("FMA38929", "muscle__l_rf", "Cơ thẳng đùi trái", "Left rectus femoris", "l_thigh", (0.64, 0.19, 0.15), 8.5),
    ("FMA38930", "muscle__r_vl", "Cơ rộng ngoài đùi phải", "Right vastus lateralis", "r_thigh", (0.61, 0.17, 0.14), 9.0),
    ("FMA38931", "muscle__l_vl", "Cơ rộng ngoài đùi trái", "Left vastus lateralis", "l_thigh", (0.61, 0.17, 0.14), 9.0),
    ("FMA38932", "muscle__r_vm", "Cơ rộng trong đùi phải", "Right vastus medialis", "r_thigh", (0.63, 0.18, 0.15), 8.5),
    ("FMA38933", "muscle__l_vm", "Cơ rộng trong đùi trái", "Left vastus medialis", "l_thigh", (0.63, 0.18, 0.15), 8.5),
    ("FMA45960", "muscle__r_gastroc", "Cơ bụng chân phải", "Right gastrocnemius", "r_leg", (0.62, 0.17, 0.14), 7.5),
    ("FMA45961", "muscle__l_gastroc", "Cơ bụng chân trái", "Left gastrocnemius", "l_leg", (0.62, 0.17, 0.14), 7.5),
    ("FMA22544", "muscle__r_tib_ant", "Cơ chày trước phải", "Right tibialis anterior", "r_leg", (0.64, 0.19, 0.15), 7.5),
    ("FMA22545", "muscle__l_tib_ant", "Cơ chày trước trái", "Left tibialis anterior", "l_leg", (0.64, 0.19, 0.15), 7.5),
]


def download_stl(fma_code):
    out_path = os.path.join(STL_DIR, f"{fma_code}.stl")
    if os.path.exists(out_path) and os.path.getsize(out_path) > 100:
        return out_path
    url = f"{BP3D_BASE}/{fma_code}.stl"
    req = urllib.request.Request(url, headers={"User-Agent": "MediBridge3D-Builder"})
    with urllib.request.urlopen(req, timeout=45) as resp:
        data = resp.read()
    with open(out_path, "wb") as f:
        f.write(data)
    return out_path


def parse_stl(path):
    with open(path, "rb") as f:
        data = f.read()
    if len(data) >= 84:
        n_tris = struct.unpack_from("<I", data, 80)[0]
        if 84 + n_tris * 50 == len(data):
            dt = np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("attr", "<u2")])
            arr = np.frombuffer(data, dtype=dt, offset=84, count=n_tris)
            return arr["v"].astype(np.float32)
    verts = []
    for line in data.decode("utf-8", errors="ignore").splitlines():
        s = line.strip()
        if s.startswith("vertex "):
            p = s.split()
            verts.append((float(p[1]), float(p[2]), float(p[3])))
    return np.array(verts, dtype=np.float32).reshape(-1, 3, 3)


def decimate_voxel(tris, voxel_size):
    pts = tris.reshape(-1, 3)
    q = np.floor(pts / voxel_size).astype(np.int64)
    _, inv, counts = np.unique(q, axis=0, return_inverse=True, return_counts=True)
    n_cells = len(counts)
    avg_v = np.zeros((n_cells, 3), dtype=np.float64)
    for k in range(3):
        np.add.at(avg_v[:, k], inv, pts[:, k])
    avg_v = (avg_v / counts[:, None]).astype(np.float32)
    new_faces = inv.reshape(-1, 3)
    valid = (new_faces[:, 0] != new_faces[:, 1]) & (new_faces[:, 1] != new_faces[:, 2]) & (new_faces[:, 0] != new_faces[:, 2])
    new_faces = new_faces[valid]
    if len(new_faces) == 0:
        return avg_v, np.zeros((0, 3), dtype=np.int32)
    u, inv2 = np.unique(new_faces.reshape(-1), return_inverse=True)
    return avg_v[u], inv2.reshape(-1, 3).astype(np.int32)


def compute_normals(verts, faces):
    normals = np.zeros_like(verts, dtype=np.float64)
    v0, v1, v2 = verts[faces[:, 0]], verts[faces[:, 1]], verts[faces[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    for k in range(3):
        np.add.at(normals, faces[:, k], fn)
    l = np.linalg.norm(normals, axis=1, keepdims=True)
    l = np.where(l < 1e-12, 1.0, l)
    return (normals / l).astype(np.float32)


def pack_layer_glb(nodes_data, out_path, layer_name):
    buffer_chunks, buffer_views, accessors, meshes, nodes = [], [], [], [], []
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

    materials = [{
        "name": f"AnatMat_{layer_name}",
        "pbrMetallicRoughness": {
            "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
            "metallicFactor": 0.04,
            "roughnessFactor": 0.44 if layer_name != "skeleton" else 0.58,
        },
        "doubleSided": True,
    }]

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
            "generator": "MediBridge3D-CompleteAnatomyBuilder (BodyParts3D DBCLS)",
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
    all_items = ORGANS + SKELETON + MUSCLES
    codes = sorted(set(item[0] for item in all_items))
    print(f"Ensuring {len(codes)} complete bilateral BodyParts3D STLs are downloaded...")
    with ThreadPoolExecutor(max_workers=8) as ex:
        list(ex.map(download_stl, codes))

    surf_meta = json.load(open(os.path.join(RAW_DIR, "surface_meta.json"), encoding="utf-8"))
    male_h = surf_meta["male"]["heightMeters"]
    male_ankle_y = surf_meta["male"]["joints"]["ankle_y"]
    male_torso_z = surf_meta["male"]["joints"]["torso_z"]

    # Verified BodyParts3D -> Three.js mapping: X=+axis0, Y=+axis2, Z=-axis1 (mm -> m)
    def bp_to_raw_three(pts_mm):
        out = np.empty_like(pts_mm, dtype=np.float32)
        out[:, 0] = pts_mm[:, 0] * 0.001
        out[:, 1] = pts_mm[:, 2] * 0.001
        out[:, 2] = -pts_mm[:, 1] * 0.001
        return out

    fr_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA52734.stl")).reshape(-1, 3))
    tib_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA24478.stl")).reshape(-1, 3))
    st_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA7487.stl")).reshape(-1, 3))
    l5_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA13076.stl")).reshape(-1, 3))
    rk_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA7204.stl")).reshape(-1, 3))
    lk_t = bp_to_raw_three(parse_stl(os.path.join(STL_DIR, "FMA7205.stl")).reshape(-1, 3))

    bp_top_y = float(fr_t[:, 1].max())
    bp_bot_y = float(tib_t[:, 1].min())
    target_top_y = male_h - 0.028
    target_bot_y = male_ankle_y + 0.015
    fit_scale = (target_top_y - target_bot_y) / max(bp_top_y - bp_bot_y, 0.5)
    bp_mid_x = 0.5 * (float(rk_t[:, 0].mean()) + float(lk_t[:, 0].mean()))
    bp_mid_z = 0.5 * (float(st_t[:, 2].mean()) + float(l5_t[:, 2].mean()))

    def transform_pts(pts_mm):
        p = bp_to_raw_three(pts_mm)
        p[:, 0] = (p[:, 0] - bp_mid_x) * fit_scale
        p[:, 1] = (p[:, 1] - bp_bot_y) * fit_scale + target_bot_y
        p[:, 2] = (p[:, 2] - bp_mid_z) * fit_scale + male_torso_z + 0.018
        return p

    layer_manifest = {}
    for layer_name, items in [("organs", ORGANS), ("skeleton", SKELETON), ("muscles", MUSCLES)]:
        nodes_data, included = [], []
        total_tris = total_verts = 0
        for fma, node_id, vi, en, rid, rgb, vox_mm in items:
            stl_path = os.path.join(STL_DIR, f"{fma}.stl")
            tris = parse_stl(stl_path)
            verts_mm, faces = decimate_voxel(tris, vox_mm)
            if len(faces) == 0:
                continue
            pos = transform_pts(verts_mm)
            norm = compute_normals(pos, faces)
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
        print(f"  -> {layer_name}.glb: {len(nodes_data)} structures, {total_tris} tris, {sz/1024:.1f} KB, sha={sha[:12]}...")
        layer_manifest[layer_name] = {
            "file": f"models/{layer_name}.glb",
            "structures": len(nodes_data),
            "triangles": total_tris,
            "vertices": total_verts,
            "sizeBytes": sz,
            "sha256": sha,
            "items": included,
        }

    manifest_path = os.path.join(OUT_DIR, "ASSET_MANIFEST.json")
    manifest = json.load(open(manifest_path, encoding="utf-8"))
    manifest["layers"] = layer_manifest
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
    print("COMPLETE BILATERAL ANATOMY LAYERS BUILT SUCCESSFULLY!")


if __name__ == "__main__":
    main()
