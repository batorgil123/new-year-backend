// JWT-ийн нууц түлхүүр. Prod дээр JWT_SECRET заавал өгнө:
// default утгаар ажиллавал хэн ч токен хуурамчаар үүсгэж чадна.
const DEV_SECRET = 'new-year-dev-secret-2026';

export function jwtSecret(env = process.env): string {
  if (env.JWT_SECRET) return env.JWT_SECRET;
  if (env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET орчны хувьсагч тохируулаагүй байна');
  }
  return DEV_SECRET;
}
