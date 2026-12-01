# Đối chiếu catalogue BeyLab X ngày 01/12/2026

Đã duyệt 415 bản ghi Product của Beydex, đi theo contents qua từng Bey và Full Blade tới part rời. Có 374 bản phát hành góp ít nhất một part vào danh sách. Mỗi ID có các bản phát hành, bí danh, ID nguồn, ảnh gốc, số đo và trạng thái trong [bảng JSON](../../src/data/catalogue.json). Các màu dùng chung lựa chọn trong Builder. Thông tin nguồn ảnh nằm trong [ghi công](../../public/part-image-credits.md).

| Loại | Mẫu có bản phát hành trong nguồn | Có sẵn | Thêm | Sửa | Ảnh | Thiếu cân nặng |
|---|---:|---:|---:|---:|---:|---:|
| Blade BX/UX và X-Over | 115 | 22 | 93 | 21 | 115 | 4 |
| Main Blade | 16 | 4 | 12 | 4 | 16 | 0 |
| Metal Blade | 8 | 2 | 6 | 2 | 8 | 1 |
| Lock Chip | 30 | 6 | 24 | 6 | 30 | 0 |
| Assist Blade | 19 | 7 | 12 | 7 | 19 | 0 |
| Over Blade | 8 | 0 | 8 | 0 | 8 | 1 |
| Ratchet | 38 | 14 | 24 | 14 | 38 | 1 |
| Ratchet liền Bit | 2 | 0 | 2 | 0 | 2 | 0 |
| Bit | 53 | 19 | 34 | 17 | 53 | 1 |

Trong 75 ID cũ có 74 ID được giữ. ID thứ 75 là blade-cx-emperor-blast, trùng Main Blade Blast. Cột sửa đếm ID cũ đổi tên, số đo, chiều cao hoặc mô hình lắp. Các trường changes và status trong JSON ghi chi tiết. Bảy Blade liền Ratchet nằm trong hàng Blade. Operate và Turbo có hàng riêng.

## Phạm vi xác minh

255 mẫu có ít nhất một đường dẫn sản phẩm hãng. 34 mẫu còn lại có bản phát hành trong Beydex, chưa có đối chứng trực tiếp với trang hãng trong bảng này. Lọc status.release bằng community-product để lấy toàn bộ ID đó. Ngày null nghĩa là chưa xác định ngày phát hành của riêng bản phát hành đó. Đây là giới hạn khi đối chiếu hàng khu vực, giải thưởng, collab và bộ giới hạn. Danh sách nguồn được cố định tại [Beydex](https://github.com/catgamer109/Beydex-Public-Resources/tree/b838c17e5184c0b5c8a32b041fdc3905cacd4707). [Takara Tomy](https://beyblade.takaratomy.co.jp/beyblade-x/lineup/) · [Hasbro](https://instructions.hasbro.com/)

Tách hai khuôn Lightning L-Drago Upper và Rapid-Hit, dù nguồn cộng đồng liên kết chúng bằng identicalId. Hai bản Draciel Shield thuộc cùng một mẫu X-Over, dùng chung ảnh nguồn và thông số. [Lightning L-Drago](https://beyblade.takaratomy.co.jp/beyblade-x/lineup/bx00-ld.html) · [Draciel Shield](https://beyblade.takaratomy.co.jp/beyblade-x/lineup/bx00-drsh.html)

Chưa có số đo đủ tin cậy cho M-65, Metal Taper, Doctor Doom, Hells Scythe (Version 2.0), Hulk, Mister Fantastic, Force, Weight. Các số có sẵn là số đo cộng đồng. Combo thiếu số đo hoặc thiếu part hiển thị tổng chưa đầy đủ. Over Blade I giữ ký hiệu trong nguồn.

Các bản phát hành có cờ comingSoon hoặc ngày sau mốc chốt được liệt kê trong [danh sách loại trừ](excluded.json). VanishLucifer và MO chưa có bản phát hành đủ điều kiện trong dữ liệu đã duyệt.

## Kiểm tra ảnh

Đã kiểm tra từng file WebP mở được, đúng tên và đối chiếu byte với Git blob tại đường dẫn ảnh của chính bản ghi Beydex. Sau khi hợp nhất Draciel Shield, mỗi mẫu có một ảnh riêng. Các bảng dưới đây ghi tên và ID để rà hình dạng.

## Kiểm tra ứng dụng

21 bài Vitest đạt và production build thành công. Trên Chrome ở chiều rộng 390 px, đã giải mã 289 ảnh từ bản build, đổi linh kiện, lưu và tải lại từng cấu hình từ IndexedDB. Wizard Rod 9-60 Needle cho tổng 43,50 g, Wizard Rod 9-80 High Needle cho 44,32 g. Emperor Blast H 7-60 Rush cho 54,46 g. Ragna Rage F F 9-60 Free Ball và Croco Tread T H 9-60 Needle lưu đúng cả Over Blade và Assist Blade. Bullet Griffon Ball và Wizard Rod Turbo bỏ trống đúng vị trí tích hợp.

Đã nhập tệp backup CX cũ bằng giao diện Kho, kiểm tra linh kiện tự tạo, deck, quyền sở hữu và phục hồi qua localStorage dự phòng. Blast dùng chung ID giữa Emperor và Pegasus. Rage và Tread giữ ID cũ, chọn Lock Chip và Over Blade độc lập. Bản ghi cũ thiếu Over Blade hiện “Chưa xác định” và chưa có tổng khối lượng.

[Blade BX/UX và X-Over 1–30](blade-1.jpg) · [Blade BX/UX và X-Over 31–60](blade-2.jpg) · [Blade BX/UX và X-Over 61–90](blade-3.jpg) · [Blade BX/UX và X-Over 91–115](blade-4.jpg) · [Main Blade 1–16](main-1.jpg) · [Metal Blade 1–8](metal-1.jpg) · [Lock Chip 1–30](chip-1.jpg) · [Assist Blade 1–19](assist-1.jpg) · [Over Blade 1–8](over-1.jpg) · [Ratchet 1–30](ratchet-1.jpg) · [Ratchet 31–38](ratchet-2.jpg) · [Ratchet liền Bit 1–2](fusion-1.jpg) · [Bit 1–30](bit-1.jpg) · [Bit 31–53](bit-2.jpg)

BucksAntlers B2-60D dùng Ratchet 2-60 theo trang sản phẩm hãng. Đã sửa liên kết bản phát hành từ 2-70 trong Beydex. [Takara Tomy](https://beyblade.takaratomy.co.jp/beyblade-x/lineup/cx00-ba.html)

Kid (Lock Chip) chỉ có thông báo nhận đăng ký trong kỳ tháng 11. Chưa xác nhận có hàng giao đến người chơi trước mốc chốt. Bản ghi nguồn được giữ trong danh sách chờ. [Thông báo của đơn vị tổ chức](https://websunday.net/98914/)

Các mẫu chỉ có nguồn phát hành cộng đồng trong bảng: Bison Valor, Bumblebee, Captain America, Chewbacca, Clamp Crab, Croco Crunch, Cutter Shinobi, Doctor Doom, General Grievous, Glare Cyclops, Green Goblin, Grogu, Gust Bat, Hack Viking, Hulk, Miles Morales, Mister Fantastic, Obi-Wan Kenobi, Orochi Cluster, Rampart Aegis, Red Hulk, Samurai Steel, Seize Jaguar, Shatter Horus, Shinobi Knife, Shockwave, Stormtrooper, Stun Medusa, Yell Kong, AFC, Enlil, NFC, Hurricane, I.
