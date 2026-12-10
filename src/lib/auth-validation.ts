/**
 * اعتبارسنجی مشترک فرم‌های عمومی ورود و ثبت‌نام — v1.6.2 (B-04).
 * پیام‌ها فارسی و کنار فیلد نمایش داده می‌شوند؛ اعتبارسنجی سمت سرور حفظ می‌شود.
 */

export type AuthFieldErrors = Record<string, string>;

export const AUTH_MESSAGES = {
  nameRequired: "نام و نام خانوادگی را وارد کنید.",
  nameShort: "نام باید حداقل ۲ حرف باشد.",
  emailRequired: "ایمیل را وارد کنید.",
  emailInvalid: "ایمیل معتبر وارد کنید؛ برای مثال name@example.com",
  passwordRequired: "رمز عبور را وارد کنید.",
  passwordShort: "رمز عبور باید حداقل ۸ کاراکتر باشد.",
  noteLong: "توضیح درخواست باید کوتاه‌تر از ۵۰۰ حرف باشد.",
} as const;

/** قاعدهٔ ساده و سازگار با فرم HTML؛ فقط برای بازخورد فوری، نه جایگزین سرور. */
export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function validateLoginFields(input: {
  email: string;
  password: string;
}): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const email = input.email.trim();
  if (!email) errors.email = AUTH_MESSAGES.emailRequired;
  else if (!isValidEmail(email)) errors.email = AUTH_MESSAGES.emailInvalid;
  if (!input.password) errors.password = AUTH_MESSAGES.passwordRequired;
  return errors;
}

export function validateRegisterFields(input: {
  name: string;
  email: string;
  password: string;
}): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const name = input.name.trim();
  const email = input.email.trim();
  if (!name) errors.name = AUTH_MESSAGES.nameRequired;
  else if (name.length < 2) errors.name = AUTH_MESSAGES.nameShort;
  if (!email) errors.email = AUTH_MESSAGES.emailRequired;
  else if (!isValidEmail(email)) errors.email = AUTH_MESSAGES.emailInvalid;
  if (!input.password) errors.password = AUTH_MESSAGES.passwordRequired;
  else if (input.password.length < 8) errors.password = AUTH_MESSAGES.passwordShort;
  return errors;
}

export function validateResetRequestFields(input: {
  email: string;
  note: string;
}): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const email = input.email.trim();
  if (!email) errors.email = AUTH_MESSAGES.emailRequired;
  else if (!isValidEmail(email)) errors.email = AUTH_MESSAGES.emailInvalid;
  if (input.note.trim().length > 500) errors.note = AUTH_MESSAGES.noteLong;
  return errors;
}

/** اولین فیلد خطادار برای انتقال تمرکز. */
export function firstErrorKey(errors: AuthFieldErrors): string | null {
  return Object.keys(errors)[0] ?? null;
}
