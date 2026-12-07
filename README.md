# Phố Bóng Đá — Bão Đỏ vs Sấm Xanh

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/nhutcuong100-bot/best-soccer-game-v2-arcade/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/nhutcuong100-bot/best-soccer-game-v2-arcade/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

Trận bóng đá đường phố 3 đấu 3, chơi ngay trong trình duyệt — không cần
mạng, không cần build. Bão Đỏ (bạn) gặp Sấm Xanh trong trận 2 phút; hòa
thì đá bàn thắng vàng.

## Chơi thế nào

Mở `game/index.html` trong desktop Chrome (hoặc `node serve.ts` rồi mở
http://localhost:8080).

- **WASD / phím mũi tên** — di chuyển (cầu thủ gần bóng nhất do bạn điều khiển, Tab đổi người)
- **Giữ Space (hoặc giữ chuột trái)** — nạp lực sút, thả ra để sút; bóng bay lên, càng đầy lực càng căng
- **Shift** — chạy nước rút (tốn thể lực, hồi khi chạy thường)
- **X** — xoạc bóng cướp lại
- **J hoặc click chuột** — chuyền cho đồng đội theo hướng ngắm
- **R** — đá lại sau khi hết giờ

## Cơ chế

- Sút tích lực: thanh lực hiện trên đầu cầu thủ, đường ngắm đứt đoạn chỉ hướng sút, bóng bay lên có bóng đổ thu nhỏ theo độ cao.
- Thể lực: chạy nước rút cạn thể lực thì chậm lại; xoạc bóng có hồi chiêu và tỉ lệ cướp.
- Thủ môn AI: bám vạch vôi, lao ra cản cú sút, ôm bóng chậm rồi phát lên.
- Khán giả hai khán đài nhảy lên theo độ phấn khích; ghi bàn thì pháo giấy tung tóe, bảng GOAL! hiện ra, trận đấu khởi động lại.
- Đồng hồ 2 phút; hòa thì bàn thắng vàng quyết định — bàn tiếp theo thắng luôn.

## Bố cục

- `game/index.html` + `game/src/` — game, mỗi file một việc: `config.js` (số liệu),
  `input.js` (bàn phím + chuột), `physics.js` (bóng + va chạm), `ai.js` (đồng đội,
  đối thủ, thủ môn), `crowd.js` (khán giả + pháo giấy), `render.js` (vẽ),
  `game.js` (luật trận đấu), `main.js` (khởi động + vòng lặp).
- `main.ts` — chương trình nộp bài: chép `game/` + `screenshots/` ra `/output`,
  viết `dossier.json` bằng thư viện `vendor/makefun-game.ts`.
- `screenshots/` — 4 ảnh chụp thật từ game chạy trong trình duyệt headless.
