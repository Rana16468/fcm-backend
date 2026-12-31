import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.join(process.cwd(), ".env") });

export default {
  port: process.env.PORT || 5000,
  host: process.env.HOST || '0.0.0.0',

  frontend_url: process.env.FRONTEND_URL,
  allowed_origins: [
    process.env.FRONTEND_URL,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8080",
    "http://localhost:3000",
    "https://finoraaaa.vercel.app"
  ].filter((origin): origin is string => Boolean(origin)),
  file_path: process.env.FILE_PATH,
  database_url: process.env.DATABASE_URL,
  NODE_ENV: process.env.NODE_ENV,
  bcrypt_salt_rounds: process.env.BCRYPT_SALT_ROUNDS,
  jwt_access_secret: process.env.JWT_ACCESS_SECRET,
  expires_in: process.env.EXPIRES_IN,
  jwt_refresh_secret: process.env.JWT_REFRESH_SECRET,
  refresh_expires_in: process.env.REFRESH_EXPIRES_IN,
  refresh_cookie_max_age_ms: Number(process.env.REFRESH_COOKIE_MAX_AGE_MS) || 30 * 24 * 60 * 60 * 1000,
  cloudinary: {
    cloud_name: process.env.CLOUDINARY_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  },
  send_email: {
    nodemailer_email: process.env.NODEMAILER_EMAIL,
    nodemailer_password: process.env.NODEMAILER_PASSWORD,
  },
  brevo_email: {
    brevo_api_key: process.env.BREVO_API_KEY,
    brevo_sender_email: process.env.BREVO_SENDER_EMAIL,
    brevo_sender_name: process.env.BREVO_SENDER_NAME
  },
  redis: {
    host: process.env.REDIS_HOST || "localhost",
    port: Number(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || undefined, // 👈 এটি যোগ করুন
    url: process.env.REDIS_URL,
  },
  house_listing: Number(process.env.HOUSE_LISTING),
  admin_email: process.env.ADMIN_EMAIL,
  client_url: process.env.CLIENT_URL,
  ip_address: process.env.IP_ADDRESS
};