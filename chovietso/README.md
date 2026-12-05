# Data Analytics Agent · Chợ Việt Số (bản Vercel, có đăng nhập)

Trang web phân tích đơn hủy và hiệu quả bán hàng, so sánh quý III với quý IV. Phần phân tích chạy trong trình duyệt. Đăng nhập do một hàm serverless của Vercel xử lý.

## Cấu trúc

| Tệp | Vai trò |
|---|---|
| `index.html` | Giao diện (vàng chanh và trắng), có hộp đăng nhập và thanh mục lục trang (tự sinh từ các phần 1 đến 4, sáng mục đang xem khi cuộn) |
| `api/index.js` | Hàm serverless: `/api/login`, `/api/logout`, `/api/me` |
| `vercel.json` | Chuyển mọi `/api/*` vào hàm trên và thêm tiêu đề bảo mật |
| `tools/hash-password.js` | Tạo mật khẩu đã băm để dán vào biến môi trường |
| `package.json` | Khai báo dự án, không có thư viện ngoài |

## Hai cách có tài khoản

- **Tạo sẵn** bằng `AUTH_USERS` (bước 1 và 2): dùng cho quản trị viên (`admin`) hoặc khi không muốn mở đăng ký.
- **Tự đăng ký** ngay trên trang (bước 4): người dùng tự tạo tài khoản vai trò `analyst`. Cần một kho Redis để lưu tài khoản.

Chỉ cần một trong hai, hoặc dùng cả hai.

## Chạy demo nhanh bằng tài khoản mẫu

Mở tệp `demo/AUTH_USERS.demo.txt`, chép toàn bộ nội dung (một dòng JSON) làm giá trị biến `AUTH_USERS` trên Vercel, cùng với `SESSION_SECRET` (bước 2), rồi triển khai. Sẽ có hai tài khoản:

| Tên đăng nhập | Mật khẩu | Vai trò |
|---|---|---|
| `admin` | `Admin@2026` | admin |
| `nguoidung` | `Demo@2026` | analyst |

Mật khẩu này công khai trong tài liệu, nên chỉ dùng để demo. Trước khi dùng thật hoặc mở cho người ngoài, hãy tạo tài khoản riêng ở bước 1 và thay giá trị `AUTH_USERS`.

## Bước 1: tạo tài khoản có sẵn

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
| `AUTH_USERS` | Chuỗi JSON ở bước 1 (bỏ qua được nếu chỉ dùng đăng ký) |
| `SESSION_SECRET` | Chuỗi ngẫu nhiên dài từ 32 ký tự trở lên, ví dụ tạo bằng `openssl rand -base64 48` |

Nếu chưa đặt `SESSION_SECRET` hoặc `AUTH_USERS`, mã tự dùng giá trị dự phòng và hai tài khoản demo (`admin` / `Admin@2026`, `nguoidung` / `Demo@2026`) để trang chạy được ngay. Các giá trị dự phòng này nằm trong mã nguồn, **không an toàn cho dữ liệu thật**: khi dùng thật hãy đặt hai biến trên, chúng luôn được ưu tiên. Biến đặt sai (quá ngắn, JSON hỏng) cũng không gây lỗi: mã bỏ qua và dùng giá trị dự phòng. Mở `/api/me` trên trang đã triển khai: nếu thấy `"v":3` là đang chạy bản mới.

## Bước 3: triển khai

Cách 1, dùng giao diện web: giải nén, đẩy thư mục lên một kho Git (GitHub, GitLab), rồi vào Vercel chọn Add New, Project và import kho đó. Để nguyên mặc định (Framework: Other, không cần lệnh build).

Cách 2, dùng dòng lệnh:

```bash
npm i -g vercel
vercel          # lần đầu, làm theo hướng dẫn
vercel --prod   # đưa lên bản chính thức
```

Sau khi thêm hoặc đổi biến môi trường, phải triển khai lại để biến có hiệu lực.

## Bước 4: đăng ký tài khoản (bật sẵn)

Đăng ký đã bật mặc định. Không có Redis thì tài khoản chỉ lưu tạm trong bộ nhớ hàm (mất khi Vercel khởi động lại hàm hoặc triển khai lại); muốn lưu bền hãy nối Redis như dưới đây. Mã quản trị dự phòng nằm trong `api/index.js` (`DEFAULT_ADMIN_CODE`), hãy đặt biến `ADMIN_CODE` riêng khi dùng thật.

Để lưu bền:

Vercel không giữ tệp giữa các lần gọi, nên tài khoản đăng ký được lưu trong một kho Redis:

1. Trong dự án Vercel, mở Storage, tạo một cơ sở dữ liệu Redis (Upstash, từ Marketplace) và kết nối với dự án.
2. Vercel tự thêm biến `KV_REST_API_URL` và `KV_REST_API_TOKEN` (mã cũng nhận `UPSTASH_REDIS_REST_URL` và `UPSTASH_REDIS_REST_TOKEN`). Nếu không có hai biến này thì đăng ký tự tắt, và hộp đăng nhập không hiện nút Đăng ký.
3. Triển khai lại.

Biến tùy chọn:

| Biến | Tác dụng |
|---|---|
| `REGISTER_CODE` | Đặt một mã mời. Khi có biến này, người đăng ký phải nhập đúng mã mới tạo được tài khoản |
| `ALLOW_REGISTER` | Đặt `0` để tắt đăng ký dù đã có Redis |
| `ADMIN_CODE` | Bật đăng ký tài khoản quản trị viên (xem dưới). Dài từ 12 ký tự trở lên |

Quy tắc đăng ký: tên đăng nhập 3 đến 40 ký tự (chữ, số, dấu `.` `_` `-`, không phân biệt hoa thường), mật khẩu từ 8 ký tự, nhập lại mật khẩu phải khớp. Tài khoản đăng ký thường luôn có vai trò `analyst`; chỉ nhập đúng `ADMIN_CODE` mới thành `admin`. Mỗi IP đăng ký tối đa 5 lần mỗi giờ. Đăng ký xong thì được đăng nhập luôn.

### Đăng ký tài khoản admin

Đặt biến `ADMIN_CODE` (chuỗi dài, khó đoán, từ 12 ký tự, ví dụ tạo bằng `openssl rand -base64 24`) rồi triển khai lại. Trong thẻ Đăng ký sẽ xuất hiện ô tick **Đăng ký tài khoản quản trị viên**; tick vào và nhập đúng mã quản trị thì tài khoản mới có vai trò `admin`. Không đặt `ADMIN_CODE` thì ô này không hiện và máy chủ từ chối mọi yêu cầu đăng ký admin.

- Ai biết `ADMIN_CODE` đều tạo được admin, nên chỉ chia sẻ mã cho người đáng tin, và đổi mã sau khi đã tạo xong.
- Nhập sai mã cũng tính vào giới hạn 5 lần đăng ký mỗi giờ của mỗi IP. Giới hạn này chỉ nằm trong bộ nhớ từng bản chạy của hàm, nên mã càng dài càng tốt.
- Hiện vai trò `admin` chỉ có thêm quyền xóa các lần chạy đã lưu, mà bản Vercel chưa bật lưu lần chạy.

> Nếu không đặt `REGISTER_CODE`, **bất kỳ ai có địa chỉ trang đều tự tạo được tài khoản**. Hãy đặt mã mời nếu trang chỉ dành cho nhóm của bạn.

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
- **Tài khoản trong `AUTH_USERS`** muốn thêm hoặc đổi thì phải sửa biến rồi triển khai lại. Tài khoản đăng ký thì nằm trong Redis, xóa hoặc đổi mật khẩu trực tiếp ở đó.
- Trang `index.html` tự nó không chứa dữ liệu nhạy cảm. Dữ liệu bạn nạp được xử lý ngay trong trình duyệt.

## Chạy thử trên máy

Cài Vercel CLI, đặt các biến trong tệp `.env.local` (đã được bỏ qua khỏi Git), rồi chạy:

```bash
vercel dev
```

Mở địa chỉ được in ra rồi đăng nhập.
