# Báo cáo kiểm thử MediBridge 3D — 17/12/2026

## 1. Tóm tắt kết quả chạy thực tế

| Hạng mục kiểm thử | Lệnh thực thi | Kết quả | Chi tiết xác minh |
| --- | --- | --- | --- |
| Bản mẫu tĩnh gốc (Logic + Mock DOM) | `node tests/logic.cjs` | **PASS** | 36 vùng, 12 triệu chứng, 16 câu mẫu, NRS 0 vs unknown, laterality trước/sau, reset. |
| Bản mẫu tĩnh gốc (Playwright Chrome thật) | `node tests/smoke.cjs` | **PASS** | Không lỗi JS/request, click đúng `r_lower_abd` & `r_flank`, mobile 390px không tràn ngang. |
| Unit & Integration Tests (React/TS) | `npx vitest run` (`web/`) | **PASS (9/9)** | 36 vùng, 12 ảnh triệu chứng, 108 câu mẫu (10 nhóm, `DRAFT`), xác thực header glTF 2.0 nhị phân của 5 tệp `.glb`, NRS 0 vs Unknown, kiểm thử lỗi dịch phủ định/laterality/liều-đơn vị/chưa rõ, cảnh báo an toàn không chẩn đoán, rubric mô phỏng. |
| TypeScript Strict Check | `npx tsc --noEmit` (`web/`) | **PASS (0 lỗi)** | Kiểm tra chặt toàn bộ `src/`. |
| Vite Production + PWA Build | `npx vite build` (`web/`) | **PASS** | 637 modules, tạo `dist/sw.js`, `dist/manifest.webmanifest`, precache 23 tài nguyên tĩnh (11.34 MiB gồm 5 GLB & 2 PNG), `/api/` đặt `NetworkOnly`. |
| Playwright E2E trên Chrome thật (`http://127.0.0.1:4312`) | `node tests/e2e.mjs` (`web/`) | **PASS (11/11)** | Tải thật `male.glb` & `female.glb`, bật lớp giải phẫu `organs.glb` & `skeleton.glb`, xoay camera đổi HUD `P/R` ↔ `T/L`, raycast 3D chọn vùng, bản đồ dự phòng 2D, NRS 0 vs Unknown & cảnh báo 8/10, 12 thẻ triệu chứng, thư viện 108 câu & cảnh báo mất phủ định, khóa xác nhận trước khi sao chép, chế độ mô phỏng & thống kê giả lập, di động 390×844 không tràn ngang, lỗi mạng GLB tự động chuyển 2D kèm nhãn `"3D model not loaded"`. |

## 2. Kiểm tra trực quan (Screenshots chụp từ Chrome thật)
- `docs/preview-3d-desktop.png` — Giao diện desktop 1440×960 với mô hình 3D nam toàn thân, vùng chọn tô đỏ, marker local, thanh NRS 0–10 và tóm tắt song ngữ.
- `docs/preview-3d-layers.png` — Chế độ hiển thị lớp giải phẫu nội tạng (`organs.glb`) + xương (`skeleton.glb`) từ BodyParts3D bên trong bề mặt da bán trong suốt.
- `docs/preview-3d-mobile.png` — Giao diện di động 390×844 với mô hình 3D nữ toàn thân, trang phục y tế kín đáo, bố cục gọn, không tràn ngang.

## 3. Lỗi đã phát hiện và khắc phục trong quá trình kiểm thử
1. **Lỗi tương thích lệnh `&&` trên Windows PowerShell 5.1** trong `npm run build`: đã chuyển sang chạy tuần tự qua Node `execSync` đa nền tảng.
2. **Góc máy 3D ban đầu quá gần & nhãn marker quá lớn**: đã lùi camera mặc định (`z = 2.95`, `target.y = 0.83`) để thấy trọn toàn thân từ đầu tới chân và bỏ `distanceFactor` để nhãn 3D gọn nét.
3. **Cắt mép phải trên màn hình di động 390px**: đã gỡ `overflow-x: hidden` che lỗi, bổ sung `min-width: 0` và `minmax(0, 1fr)` cho mọi lưới con để hiển thị chuẩn 100% ở 390px.
4. **Kiểm thử lỗi mạng GLB bị PWA Service Worker cache chặn**: đã chạy bối cảnh kiểm thử riêng với `serviceWorkers: 'block'` để xác minh cơ chế chuyển sang bản đồ 2D cùng thông báo `"3D model not loaded"`.

## 4. Các điều kiện còn thiếu trước khi có thể thử nghiệm lâm sàng (Clinical Readiness Gaps)
- **Thẩm định y khoa & ngôn ngữ:** Toàn bộ 108 câu hỏi (`reviewStatus: DRAFT`), ranh giới 36 vùng trên `male.glb` / `female.glb`, và độ căn chỉnh lớp nội tạng/xương/cơ (BodyParts3D) cần giảng viên giải phẫu và bác sĩ song ngữ Việt–Anh tại CTUMP rà soát và ký duyệt (`REVIEWED`).
- **Máy chủ STT / Dịch thuật / TTS có kiểm soát:** Bản hiện tại chỉ dùng Web Speech TTS cục bộ và khớp câu mẫu nội bộ; chưa kết nối API STT/dịch mở hay audio thu âm sẵn giọng miền Nam Việt Nam / tiếng Anh giọng Ấn Độ do chưa cấu hình backend và khóa API phía server.
- **Kiểm định trực quan trên thiết bị di động thật & bệnh nhân thử nghiệm (usability):** Cần đo khả năng đọc chữ lớn và mức độ hiểu 12 hình triệu chứng với người cao tuổi Việt Nam trên điện thoại/tablet cảm ứng thật.
- **Hạ tầng bảo mật & phê duyệt thể chế:** Chưa có xác thực tài khoản, phân quyền (`student/faculty/reviewer/admin`), cơ sở dữ liệu mã hóa (Postgres/Supabase RLS), nhật ký kiểm toán, quy trình đồng thuận (IRB/ethics) và phê duyệt an toàn thông tin của bệnh viện/nhà trường. **Tuyệt đối chưa dùng cho bệnh nhân thật.**
