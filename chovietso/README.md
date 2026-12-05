# Data Analytics Agent · Chợ Việt Số (bản Vercel, có đăng nhập)

Trang web phân tích đơn hủy và hiệu quả bán hàng, so sánh quý III với quý IV. Phần phân tích chạy trong trình duyệt. Đăng nhập do một hàm serverless của Vercel xử lý.

## Cấu trúc

| Tệp | Vai trò |
|---|---|
| `index.html` | Giao diện (vàng chanh và trắng), có hộp đăng nhập |
| `api/index.js` | Hàm serverless: `/api/login`, `/api/logout`, `/api/me` |
| `vercel.json` | Chuyển mọi `/api/*` vào hàm trên và thêm tiêu đề bảo mật |
| `tools/hash-password.js` | Tạo mật khẩu đã băm để dán vào biến môi trường |
| `package.json` | Khai báo dự án, không có thư viện ngoài |

## Bước 1: tạo tài khoản

Chạy trên máy bạn (cần Node.js 18 trở lên), mỗi người dùng một lần:

```bash
node tools/hash-password.js admin admin
node tools/hash-password.js an_ly analyst
```

Mỗi lệnh hỏi mật khẩu (tối thiểu 8 ký tự) rồi in ra một đoạn JSON dạng `{"admin":{"role":"admin","hash":"scrypt$..."}}`. Gộp các đoạn thành một đối tượng:

```json
{"admin":{"role":"admin","hash":"scrypt$..."},"an_ly":{"role":"analyst","hash":"scrypt$..."}}
```

Tên đăng nhập gồm 3 đến 40 ký tự: chữ, số, dấu `.` `_` `-`.

## Bước 2: khai báo biến môi trường trên Vercel

Vào dự án trên Vercel, mở Settings, chọn Environment Variables, thêm hai biến:

| Biến | Giá trị |
|---|---|
| `AUTH_USERS` | Chuỗi JSON ở bước 1 |
| `SESSION_SECRET` | Chuỗi ngẫu nhiên dài từ 32 ký tự trở lên, ví dụ tạo bằng `openssl rand -base64 48` |

Thiếu hoặc sai một trong hai thì trang đăng nhập báo "Máy chủ chưa cấu hình".

## Bước 3: triển khai

Cách 1, dùng giao diện web: giải nén, đẩy thư mục lên một kho Git (GitHub, GitLab), rồi vào Vercel chọn Add New, Project và import kho đó. Để nguyên mặc định (Framework: Other, không cần lệnh build).

Cách 2, dùng dòng lệnh:

```bash
npm i -g vercel
vercel          # lần đầu, làm theo hướng dẫn
vercel --prod   # đưa lên bản chính thức
```

Sau khi thêm hoặc đổi biến môi trường, phải triển khai lại để biến có hiệu lực.

## Cách đăng nhập hoạt động

- Mật khẩu được băm bằng scrypt kèm muối riêng, nên trong biến môi trường không có mật khẩu gốc.
- Phiên là cookie đã ký (`HttpOnly`, `Secure`, `SameSite=Strict`), hết hạn sau 2 giờ. Máy chủ không lưu gì giữa các lần gọi.
- Sai mật khẩu 5 lần (cùng IP và tên) thì bị khóa 5 phút.
- Các yêu cầu ghi phải kèm tiêu đề `X-Requested-With: fetch` mà trang tự gửi.
- Khi chưa đăng nhập, hộp đăng nhập phủ kín trang và phần nội dung phía sau bị khóa thao tác.

## Giới hạn của bản Vercel

- **Chưa lưu được lần chạy.** Vercel không giữ tệp giữa các lần gọi nên nút "Lưu lần chạy này" sẽ báo chưa bật. Phân tích, xem kết quả và tải tệp vẫn dùng bình thường. Muốn lưu thì cần nối một cơ sở dữ liệu (ví dụ MySQL hoặc Postgres) và viết thêm các API `/api/runs`.
- **Đăng xuất chỉ xóa cookie ở trình duyệt.** Vì phiên không lưu trên máy chủ, một cookie đã bị lấy cắp vẫn dùng được đến khi hết 2 giờ. Muốn thu hồi ngay toàn bộ phiên, hãy đổi `SESSION_SECRET` rồi triển khai lại.
- **Khóa đăng nhập chỉ mang tính hỗ trợ.** Bộ đếm sai mật khẩu nằm trong bộ nhớ từng bản chạy của hàm, nên không chặn tuyệt đối được kẻ dò mật khẩu.
- **Đổi hoặc thêm người dùng** nghĩa là sửa `AUTH_USERS` rồi triển khai lại.
- Trang `index.html` tự nó không chứa dữ liệu nhạy cảm. Dữ liệu bạn nạp được xử lý ngay trong trình duyệt.

## Chạy thử trên máy

Cài Vercel CLI, đặt hai biến trong tệp `.env.local` (đã được bỏ qua khỏi Git), rồi chạy:

```bash
vercel dev
```

Mở địa chỉ được in ra rồi đăng nhập.
