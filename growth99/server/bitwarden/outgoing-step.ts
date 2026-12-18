/** What fill_login read on the page: `passwordFilled` marks a password box this fill typed into at an earlier step. */
export interface StepFields {
  href: string;
  password: boolean;
  passwordFilled?: boolean;
}

/**
 * Google moves its address to `/challenge/totp` as soon as the password is sent, but keeps the password box it
 * filled on screen until the 2-Step Verification box replaces it. That box is the outgoing step, not the site asking
 * for the password again. Read it as no password box, and `leaving`, so the caller waits for the next step.
 * The same box on the address it was filled on is still a refusal.
 */
export function withoutOutgoingPassword<T extends StepFields>(fields: T, filledAt: string | null, samePage: (a: string, b: string) => boolean): T & { leaving: boolean } {
  const leaving = fields.password && fields.passwordFilled === true && filledAt !== null && !samePage(fields.href, filledAt);
  return leaving ? { ...fields, password: false, leaving } : { ...fields, leaving: false };
}
