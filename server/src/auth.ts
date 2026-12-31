import { createHash, createHmac, scryptSync, timingSafeEqual } from 'node:crypto';

const SESSION_DAYS = 180;
export const SESSION_SECONDS = SESSION_DAYS * 24 * 60 * 60;

const MAX_WRONG = 20;
const WRONG_WINDOW_MS = 60 * 60 * 1000;

const sha256 = (value: string) => createHash('sha256').update(value).digest();

/** One shared password for the family. Changing it signs everyone out, because it also signs the sessions. */
export class FamilyLogin {
  readonly #passwordHash: Buffer;
  readonly #key: Buffer;
  /**
   * Times of recent wrong passwords, from anyone. Counting per address would let an attacker with many
   * addresses keep guessing. Being locked out only affects new sign-ins, not people already signed in.
   */
  #wrong: number[] = [];

  constructor(password: string) {
    if (password.length < 10) throw new Error('APP_PASSWORD must have at least 10 characters');
    this.#passwordHash = sha256(password);
    this.#key = scryptSync(password, 'inventory-chatbot-session', 32);
  }

  /** Returns a session token, or why there is none. */
  signIn(password: string, now = Date.now()): { token: string } | { error: 'wrong' | 'locked' } {
    this.#wrong = this.#wrong.filter((time) => now - time < WRONG_WINDOW_MS);
    if (this.#wrong.length >= MAX_WRONG) return { error: 'locked' };
    if (!timingSafeEqual(sha256(password), this.#passwordHash)) {
      this.#wrong.push(now);
      return { error: 'wrong' };
    }
    const expires = String(now + SESSION_SECONDS * 1000);
    return { token: `${expires}.${this.#sign(expires)}` };
  }

  isValid(token: string | undefined, now = Date.now()): boolean {
    const [expires, signature] = token?.split('.') ?? [];
    if (!expires || !signature) return false;
    return timingSafeEqual(sha256(signature), sha256(this.#sign(expires))) && Number(expires) > now;
  }

  #sign(value: string) {
    return createHmac('sha256', this.#key).update(value).digest('base64url');
  }
}
