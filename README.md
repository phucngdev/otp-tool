# OTP Tool

React (Vite) + Vercel serverless proxy (`api/proxy.js`) để tránh lỗi CORS.

## Chạy local
    npm install
    npm run dev        # mở http://localhost:5173, /api/proxy chạy luôn trong dev server

## Deploy Vercel
1. Push lên GitHub rồi Import vào Vercel (tự nhận Vite), hoặc chạy `npx vercel --prod`.
2. Mặc định proxy chỉ cho phép domain `sms222.us`. Muốn thêm domain: Settings → Environment Variables →
   `ALLOWED_HOSTS` = `sms222.us,domain-khac.com`
