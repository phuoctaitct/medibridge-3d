# Tài nguyên hình ảnh và mô hình 3D — MediBridge 3D

## 1. Ảnh 2D bàn giao ban đầu (sử dụng tại chỗ — giữ nguyên gốc)
- `assets/body-map.png` (bản sao tại `web/public/assets/body-map.png`): ảnh 1536×1024, 4 ô ngang bằng nhau (nam trước, nam sau, nữ trước, nữ sau). Dùng làm bản đồ dự phòng 2D (`BodyMap2D.tsx`) khi người dùng chuyển chế độ 2D hoặc khi WebGL/GLB không tải được.
- `assets/symptoms.png` (bản sao tại `web/public/assets/symptoms.png`): ảnh 1448×1086, lưới 4 cột × 3 hàng đúng thứ tự 12 triệu chứng: đau đầu, đau ngực, đau bụng, khó thở; sốt, buồn nôn, chóng mặt, ho; đau họng, đau lưng, đau gối, mệt mỏi.
- Không hotlink, không thay thế bằng SVG sơ sài, không dùng ảnh bệnh nhân thật.

## 2. Mô hình 3D thật đã tích hợp (GLB/glTF 2.0 cục bộ trong `web/public/models/`)
Toàn bộ metadata, đường dẫn nguồn, số lượng tam giác và mã băm SHA-256 được ghi đầy đủ trong `web/public/models/ASSET_MANIFEST.json` và tái lập qua các script `tools/build_surface_models.py` & `tools/build_anatomy_layers.py`.

### 2.1. Bề mặt cơ thể người Nam & Nữ (MakeHuman / MPFB2 — CC0 1.0 Universal)
- **Nguồn chính thức:** https://github.com/makehumancommunity/mpfb2
- **Tệp nguồn:** `src/mpfb/data/3dobjs/base.obj`, `asian-male-young.target.gz`, `asian-female-young.target.gz`, `basemesh_vertex_groups.json`
- **Giấy phép:** CC0 1.0 Universal (theo mục C & D trong `LICENSE.md` của MPFB2/MakeHuman).
- **Tệp GLB tối ưu đã xuất:**
  - `web/public/models/male.glb` — 36/36 vùng giải phẫu (`region__<id>`), 27.036 tam giác, 871.3 KB, trang phục y tế kín đáo (quần đùi xám), chuẩn tọa độ `-X = Phải BN`, `+X = Trái BN`, `+Z = Trước`, `+Y = Trên`.
  - `web/public/models/female.glb` — 36/36 vùng giải phẫu (`region__<id>`), 27.036 tam giác, 864.8 KB, trang phục y tế kín đáo (áo thể thao + quần đùi xám).
- **Trạng thái kiểm định:** `DRAFT` — cần giảng viên giải phẫu & lâm sàng kiểm tra độ chính xác ranh giới các vùng trước khi dùng thật.

### 2.2. Các lớp giải phẫu Cơ, Xương, Nội tạng (BodyParts3D / DBCLS — CC BY-SA 2.1 Japan)
- **Nguồn chính thức:** http://lifesciencedb.jp/bp3d/ (kho lưu trữ STL chuẩn hóa: https://github.com/Kevin-Mattheus-Moerman/BodyParts3D)
- **Giấy phép & Ghi công bắt buộc:** `BodyParts3D, Copyright (c) 2008 Life Science Integrated Database Center (DBCLS), licensed under CC BY-SA 2.1 Japan`. Lưu ý điều kiện Share-Alike khi phân phối các tệp GLB phái sinh.
- **Tệp GLB tối ưu đã xuất (tự động giảm đa giác & căn chỉnh đồng trục với MakeHuman):**
  - `web/public/models/organs.glb` — 17 cấu trúc nội tạng (tim, 5 thùy phổi, khí quản, gan, túi mật, dạ dày, lách, tụy, thận phải/trái, đại tràng, tá tràng, bàng quang), 68.268 tam giác, 1.93 MB.
  - `web/public/models/skeleton.glb` — 39 cấu trúc xương (sọ/trán/chẩm/đỉnh/hàm dưới, xương ức, xương đòn, xương sườn, đốt sống cổ/ngực/thắt lưng, xương cùng, xương chậu, xương chi trên & chi dưới), 66.654 tam giác, 1.91 MB.
  - `web/public/models/muscles.glb` — 20 nhóm cơ nông chủ yếu (cơ ngực lớn, cơ delta, cơ ức đòn chũm, cơ thẳng bụng, cơ nhị đầu cánh tay, cơ thang, cơ mông lớn, cơ thẳng đùi, cơ bụng chân), 43.946 tam giác, 1.11 MB.
- **Ghi chú:** Do nguồn BodyParts3D là bộ giải phẫu nam chuẩn, khi chuyển sang mô hình nữ hệ thống áp dụng tỷ lệ thu phóng nội bộ tương ứng để hiển thị giáo dục; không tuyên bố độ chính xác phẫu thuật hay chẩn đoán.

## 3. Tài liệu tham chiếu bổ sung
- Z-Anatomy (CC BY-SA 4.0): https://github.com/Z-Anatomy/Models-of-human-anatomy — tham khảo đối chiếu thuật ngữ TA2 cho giai đoạn kiểm duyệt sau.
- OpenStax Anatomical Terminology: https://openstax.org/books/anatomy-and-physiology/pages/1-6-anatomical-terminology
