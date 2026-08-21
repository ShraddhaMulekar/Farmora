export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export const MIN_PASSWORD_LENGTH = 6;

export function isValidPassword(value: string): boolean {
  return value.length >= MIN_PASSWORD_LENGTH;
}

export function isValidIndianPhoneNumber(value: string): boolean {
  const digitsOnly = value.replace(/[\s-]/g, '');
  return /^(\+91)?[6-9]\d{9}$/.test(digitsOnly);
}

export function toE164IndianPhoneNumber(value: string): string {
  const digitsOnly = value.replace(/[\s-]/g, '');
  return digitsOnly.startsWith('+91') ? digitsOnly : `+91${digitsOnly}`;
}

export function stripIndianCountryCode(phoneNumber: string): string {
  return phoneNumber.startsWith('+91') ? phoneNumber.slice(3) : phoneNumber;
}
