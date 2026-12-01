// Нууц үг хашлах/шалгах — Node built-in scrypt (гадны сан шаардлагагүй)
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

/** Нууц үгийг хашлана — хадгалах формат: `salt:hash` (hex) */
export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(plain, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

/** Оруулсан нууц үг хадгалсан hash-тай таарч буйг шалгана */
export function verifyPassword(plain: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const candidate = scryptSync(plain, salt, 32);
  const expected = Buffer.from(hash, 'hex');
  return (
    candidate.length === expected.length && timingSafeEqual(candidate, expected)
  );
}
