# PROMPT TRIỂN KHAI MEDIBRIDGE 3D — Google Antigravity

Bạn là Senior Full-stack Engineer, WebGL/3D specialist, UX designer cho y tế, chuyên gia giao tiếp y khoa Việt–Anh và kiểm thử an toàn phần mềm. Hãy trực tiếp phát triển dự án đang mở, **MediBridge 3D – AI-Powered Clinical Communication**, phục vụ đào tạo sinh viên Ấn Độ tại Trường Đại học Y Dược Cần Thơ. Người bệnh Việt Nam không biết tiếng Anh có thể chỉ vào cơ thể, chọn triệu chứng, nghe câu hỏi tiếng Việt; sinh viên xem dữ liệu đã xác nhận bằng tiếng Anh và chọn câu tiếng Anh để phát tiếng Việt.

## 1. Đọc dự án hiện tại, làm ngay
- Đọc README.md, data.js, app.js, index.html, style.css, assets/, docs/ASSET_SOURCES.md và tests/ trước khi sửa.
- Giữ hai ảnh đã bàn giao: assets/body-map.png (nam trước/sau, nữ trước/sau) và assets/symptoms.png (12 ảnh theo lưới 4×3). Dùng ảnh tại chỗ, không hotlink và không tự tìm ảnh Google tùy tiện. Đừng dựng lại ảnh bằng SVG hoặc các khối sơ sài.
- Bản mẫu tĩnh đã có luồng demo; bảo toàn tính năng khi chuyển sang React/TypeScript. Dùng thư mục ứng dụng mới nếu repo có dự án khác. Không ghi đè dữ liệu người dùng.
- Chạy thử bản mẫu, sửa lỗi, rồi xây dựng phiên bản React + TypeScript + Vite hoặc Next.js, chọn stack phù hợp môi trường, mô-đun độc lập. Báo cáo dựa trên kết quả thử thực tế.
- Chưa triển khai công khai, chưa nhập dữ liệu thật, không mua mô hình/API, không thay đổi quyền hệ thống hoặc cấu hình bảo mật nếu chưa được cho phép.

## 2. Mô hình cơ thể người 3D thật — chức năng trọng tâm
- Nguồn ưu tiên bề mặt cơ thể: MakeHuman core/export (kiểm tra giấy phép và từng phụ kiện); dùng Blender để tạo nam và nữ trưởng thành có tỷ lệ chân thực, mặc trang phục y khoa/đồ che phù hợp. Nguồn mở giải phẫu nội tạng: Z-Anatomy; xem docs/ASSET_SOURCES.md, kiểm tra license từng phiên bản trước khi tích hợp, ghi công và tuân thủ share-alike nếu áp dụng.
- Tải nguồn hợp lệ, lưu cục bộ và xuất optimized GLB/GLTF; không dùng AI render 2D giả là mesh 3D. Không dùng hình thật của bệnh nhân.
- Three.js + React Three Fiber + Drei: camera, ánh sáng mềm, OrbitControls có giới hạn zoom, reset view, phóng to/thu nhỏ, trước/sau/trái/phải và quay 360°. Tương thích cảm ứng, màn hình nhỏ.
- Phân vùng bằng mesh IDs hoặc vùng tương tác đã hiệu chỉnh trong tọa độ model. Raycast click/touch chính xác; tách kéo để xoay khỏi click để chọn. Dùng IDs ổn định, map thuật ngữ song ngữ và bên trái/phải theo người bệnh, không theo camera.
- Lưu nhiều marker ở tọa độ local của mesh (mesh_id, face/point, normal, region_id, laterality). Highlight đỏ vùng đã chọn; hỗ trợ sửa/xóa, đường lan đau do bệnh nhân chỉ, không suy luận bệnh lý.
- Có nút chuyển nam/nữ, lớp da, cơ, xương, nội tạng; chỉ bật lớp thật đã có dữ liệu và đã kiểm định. Fallback 2D có ảnh hiện tại và danh sách vùng. Nếu không tải được mesh, để fallback hoạt động và ghi rõ “3D model not loaded”; tuyệt đối không tuyên bố 3D đã hoàn tất.
- Kiểm thử landmark: chọn bên phải bụng dưới ở trước và vùng hông lưng phải ở sau; khi quay camera, ID và laterality phải giữ nguyên. Kiểm thử độ chính xác trên hai model và thiết bị điện thoại. Không phóng đại độ chính xác y khoa của mô hình chưa được bác sĩ rà soát.

## 3. Patient Mode (VI) và Student Mode (EN)
- Giao diện sạch, trắng/navy/teal; chữ tiếng Việt lớn, dễ đọc, nút lớn, ưu tiên di động, phù hợp người cao tuổi. Chuyển chế độ một lần chạm, giữ trạng thái phiên. Không dùng logo CTUMP chính thức nếu chưa có quyền.
- Luồng bệnh nhân: chạm vùng cơ thể -> chọn một hoặc nhiều vùng -> mức độ đau NRS 0–10 (0 rõ là không đau, khác với “chưa xác định”) -> tính chất, khởi phát, thời lượng, hướng lan, diễn tiến, yếu tố tăng/giảm và triệu chứng kèm theo. Thêm lựa chọn không biết/không nhớ/không muốn trả lời; không gán mặc định câu trả lời.
- Luồng sinh viên: chọn câu Anh -> hiển thị tiếng Việt thông dụng -> phát âm tiếng Việt nếu khả dụng -> bệnh nhân trả lời chạm hoặc chọn Có/Không/Không rõ/Không chắc/Không muốn trả lời -> lưu nguyên văn hoặc ID đáp án đã xác nhận.
- Câu hỏi theo nhóm: giới thiệu và xin phép, lý do gặp, bệnh sử, tiền sử, phẫu thuật, thuốc, dị ứng, gia đình/xã hội, khám theo hệ cơ quan, tóm tắt và xác nhận. Tạo thư viện ≥100 mục có trạng thái DRAFT/REVIEWED; không coi nội dung tự sinh là đã kiểm duyệt.
- Dùng 12 ảnh triệu chứng đã cung cấp; đối chiếu ID/ô ảnh đúng thứ tự. Mở rộng bộ ảnh với nguồn/phiên bản/giấy phép, không suy từ hình ra chẩn đoán.

## 4. Dịch thuật, giọng nói, tổng hợp
- Câu mẫu Việt–Anh được chuyên gia duyệt là ưu tiên. Tích hợp adapter STT / translation / TTS với endpoint server; khi chưa có API key hoặc voice ngôn ngữ tương ứng, thông báo không khả dụng, không giả lập thành công. Không tự ý dùng mic, không gửi dữ liệu y tế trước khi được đồng ý và quy trình bảo mật phê duyệt.
- Hai chiều Viet speech -> VI transcript -> EN translation -> EN speech và English -> EN transcript -> VI translation -> VI speech. Ưu tiên chất giọng miền Nam và tiếng Anh có giọng Ấn Độ; thử bộ mẫu mô phỏng. Trình bày văn bản gốc và bản dịch, cho sửa, xác nhận, phát lại. Nếu mơ hồ, yêu cầu làm rõ; cấm bổ sung thông tin.
- Bảo toàn phủ định, laterality, thời điểm, đơn vị, dị ứng, thuốc, liều lượng, trạng thái chưa xác định, người cung cấp thông tin. Luồng xác nhận lại trước khi lưu/xuất. Phân biệt bệnh nhân nói và diễn giải của sinh viên; không biến kết quả thành chẩn đoán.
- Summary VI/EN có pain site, mức độ, tính chất, thời điểm, triệu chứng, tiền sử hoàn tất, trường chưa rõ; chỉ xuất dữ liệu đã xác nhận. Ký hiệu rõ demo hoặc phiên mô phỏng. Với thông tin cấp thiết hoặc nghi có tình trạng nghiêm trọng, hướng người dùng thông báo nhân viên y tế phụ trách; hàng rào an toàn không thay thế triage và không khẳng định loại trừ cấp cứu.
- Không thay thế phiên dịch y khoa có chuyên môn, bác sĩ, không tự đưa phác đồ, chẩn đoán, liều thuốc, hoặc dùng cho đồng thuận điều trị.

## 5. Kiến trúc và bảo mật
- Offline-first PWA, cache file tĩnh (ảnh, 3D, câu song ngữ, tệp âm thanh đã duyệt), không cache dữ liệu nhạy cảm mặc định. Responsive phone/tablet/desktop, accessible keyboard/aria, graceful fallback khi WebGL mất context hoặc giọng đọc không khả dụng.
- Không yêu cầu tên, CCCD, số điện thoại, mã bệnh án. Bản MVP session in-memory, nút xóa. Nếu phát triển lưu trữ về sau, kết nối Postgres/Supabase auth, RLS, mã hóa, session TTL, quyền consent, logging giới hạn, xóa dữ liệu, phân quyền sinh viên/giảng viên/reviewer/admin, kiểm toán và không thu thập dữ liệu thật trước khi được phê duyệt.
- API secrets server-only, .env.example (không có key thật); xác thực đầu vào, giới hạn độ dài, rate limit. Nếu không có kết nối thật, tắt module cần server.
- Có chế độ Simulation riêng, tình huống bệnh nhân ảo và đánh giá giáo dục bằng dữ liệu giả. Dashboard chỉ thống kê dữ liệu mô phỏng, không có bệnh nhân thật.

## 6. Yêu cầu nghiệm thu theo giai đoạn
**Stage A:** chạy local, dùng ảnh bàn giao, click region, chọn nhiều vùng, đúng laterality, severity incl. 0, chất đau, timestamp; symptom card, câu hỏi, song ngữ, câu trả lời và reset phiên.
**Stage B:** model GLB nam/nữ thực sự load, xoay/zoom, raycast, giữ ID khi xoay, fallback 2D, tối ưu asset và cảm ứng.
**Stage C:** thêm thư viện, TTS, STT và AI có chức năng thật hoặc để unavailable. Kiểm thử lỗi dịch phủ định, số, đơn vị, laterality, unknown/declined; không dùng dữ liệu thật.
**Stage D:** PWA, mô phỏng, admin/analytics giả lập được gắn nhãn, security review; trình bày báo cáo thử nghiệm và các điều kiện còn thiếu trước khi có thể thử lâm sàng.

Viết tests unit/integration và Playwright cho những luồng trên, chạy build, kiểm tra mobile, test lỗi mạng/mất WebGL, ghi lại kết quả. Nếu thiếu tài nguyên, tiếp tục phần độc lập; không báo hoàn tất phần chưa chạy test. Bàn giao README, docs/ARCHITECTURE.md, danh mục nguồn tài nguyên, .env.example, test report, lộ trình phát triển. Chỉ triển khai production sau khi người dùng đồng ý, và triển khai dùng thật chỉ khi cơ sở có thẩm quyền phê duyệt, đánh giá chuyên môn và bảo mật.
 
Hãy bắt đầu lập trình ngay, không chỉ viết kế hoạch. Mỗi lần kết thúc một giai đoạn, trình bày những file đã sửa, lệnh đã chạy, điều kiện còn thiếu và cách kiểm tra. 
