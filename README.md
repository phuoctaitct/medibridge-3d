# MediBridge 3D — AI-Assisted Bilingual Clinical Communication (CTUMP)

**Ứng dụng đào tạo giao tiếp y khoa Việt–Anh tích hợp mô hình giải phẫu cơ thể người 3D chân thực, xoay 360° và tương tác trực tiếp theo từng vùng giải phẫu.**

> **Cảnh báo an toàn / Safety Notice:** Đây là bản mẫu phục vụ nghiên cứu và đào tạo sinh viên y khoa quốc tế tại Trường Đại học Y Dược Cần Thơ (CTUMP). **Không sử dụng với bệnh nhân thật** trước khi được hội đồng chuyên môn, bảo mật và cơ sở y tế có thẩm quyền phê duyệt. Không thu thập thông tin định danh (tên, CCCD, SĐT, mã bệnh án).

## Cấu trúc dự án
- `web/` — **Ứng dụng chính React + TypeScript + Vite + Three.js / React Three Fiber / Drei + PWA**:
  - Mô hình cơ thể người 3D thật (GLB): `male.glb` & `female.glb` (từ MakeHuman/MPFB2 CC0) với 36 vùng giải phẫu có ID ổn định, xoay 360°, phóng to/thu nhỏ, tách kéo-xoay khỏi chạm-chọn, đánh dấu nhiều điểm đau ở tọa độ local, vẽ hướng lan đau 3D.
  - Lớp giải phẫu 3D thật từ **BodyParts3D (DBCLS, CC BY-SA 2.1 Japan)**: `muscles.glb` (Cơ), `skeleton.glb` (Xương), `organs.glb` (Nội tạng) với độ mờ da điều chỉnh được.
  - Dự phòng 2D tự động (`BodyMap2D`) sử dụng `assets/body-map.png` khi tắt 3D hoặc khi WebGL/GLB gặp lỗi (ghi rõ `"3D model not loaded"`).
  - 12 thẻ triệu chứng từ `assets/symptoms.png` với phát âm tiếng Việt và các lựa chọn rõ ràng (`Không có triệu chứng khác`, `Chưa xác định`, `Không chắc`, `Không muốn trả lời`).
  - Thư viện **108 câu hỏi bệnh song ngữ Việt–Anh** (10 nhóm lâm sàng, gắn nhãn `DRAFT`), hỗ trợ tìm kiếm, lọc nhóm, phát âm TTS cục bộ (`vi-VN` / `en-IN`), đối chiếu hai chiều kèm bộ kiểm tra an toàn phủ định/bên phải-trái/con số-đơn vị/chưa rõ.
  - **Chế độ Mô phỏng Đào tạo** (4 tình huống bệnh nhân ảo + bảng kiểm rubric) & **Thống kê giả lập** (100% dữ liệu mô phỏng trong bộ nhớ).
  - **Offline-first PWA**: cache tài nguyên tĩnh (ảnh, mô hình GLB, câu song ngữ), không cache `/api/`.
- `index.html`, `app.js`, `data.js`, `style.css`, `tests/` — **Bản mẫu tĩnh ban đầu** được bảo toàn nguyên vẹn.
- `tools/` — Script tái lập mô hình 3D GLB từ nguồn mở chính thức (`build_surface_models.py`, `build_anatomy_layers.py`).
- `docs/` — Tài liệu đặc tả (`ANTIGRAVITY_PROMPT.md`), kiến trúc (`ARCHITECTURE.md`), nguồn tài nguyên (`ASSET_SOURCES.md`), và báo cáo kiểm thử (`TEST_REPORT.md`).

## Chạy cục bộ (Localhost)
### 1. Chạy phiên bản React + TypeScript + 3D đầy đủ (`web/`)
```powershell
cd "web"
npm install
npm run dev
# Mở trình duyệt tại http://localhost:4312
```

### 2. Build production & kiểm thử
```powershell
cd "web"
npm run test      # Chạy unit/integration tests (Vitest)
npm run build     # Kiểm tra TypeScript & build PWA bundle
npm run test:e2e  # Kiểm thử trình duyệt thật (Playwright + Chrome)
```

### 3. Chạy bản mẫu tĩnh gốc (không cần npm)
```powershell
python -m http.server 4312
node tests/logic.cjs
```

## Tài liệu & Chứng từ kỹ thuật
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Kiến trúc mô-đun, hệ tọa độ 3D, bảo mật & lộ trình lâm sàng.
- [docs/ASSET_SOURCES.md](docs/ASSET_SOURCES.md) — Nguồn gốc, giấy phép CC0 / CC BY-SA 2.1 JP và ghi công tài nguyên.
- [web/public/models/ASSET_MANIFEST.json](web/public/models/ASSET_MANIFEST.json) — SHA-256, số đa giác và trạng thái kiểm định từng GLB.
- [docs/TEST_REPORT.md](docs/TEST_REPORT.md) — Báo cáo kết quả chạy thử, kiểm thử trình duyệt thật và các điều kiện còn thiếu trước khi thử lâm sàng.
- [.env.example](.env.example) — Mẫu biến môi trường (tách riêng khóa máy chủ, không chứa key thật).
