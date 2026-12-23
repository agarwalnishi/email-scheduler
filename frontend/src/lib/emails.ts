const EMAIL_IN_TEXT = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const SINGLE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function extractEmails(text: string) {
  const found = text.match(EMAIL_IN_TEXT) ?? [];
  return [...new Set(found.map((email) => email.toLowerCase()))];
}

export function isValidEmail(value: string) {
  return SINGLE_EMAIL.test(value);
}