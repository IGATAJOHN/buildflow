const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PASSWORD_MIN = 8;

export function emailError(email: string): string | undefined {
  if (!email.trim()) return 'Enter your email address.';
  if (!EMAIL.test(email.trim())) return 'Enter an email address like name@business.com.';
  return undefined;
}

export function passwordError(password: string, { creating = false } = {}): string | undefined {
  if (!password) return creating ? 'Choose a password.' : 'Enter your password.';
  if (creating && password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  return undefined;
}

export function nameError(name: string): string | undefined {
  return name.trim() ? undefined : 'Enter your name.';
}
