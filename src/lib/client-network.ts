/**
 * تاب‌آوری فرم‌های عمومی در قطع ارتباط — v1.6.3 (B163-01).
 * خطای شبکه/مهلت را به پیام فارسی و قابل تلاش‌مجدد تبدیل می‌کند.
 */

export const NETWORK_ERROR_MESSAGE =
  "ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.";
export const TIMEOUT_ERROR_MESSAGE =
  "پاسخ سرور طولانی شد. اتصال را بررسی کنید و دوباره تلاش کنید؛ اگر درخواست ثبت شده باشد، تکرار آن عملیات تکراری ایجاد نمی‌کند.";
export const UNKNOWN_ERROR_MESSAGE =
  "عملیات انجام نشد. دوباره تلاش کنید؛ اگر مشکل ادامه داشت، با پشتیبانی تماس بگیرید.";

export class ActionTimeoutError extends Error {
  constructor() {
    super("ACTION_TIMEOUT");
    this.name = "ActionTimeoutError";
  }
}

export function withTimeout<T>(fn: () => Promise<T>, ms = 15000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new ActionTimeoutError()), ms);
    fn().then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

export function isTimeoutError(error: unknown): boolean {
  return error instanceof ActionTimeoutError;
}

export function networkErrorMessage(error: unknown): string {
  if (isTimeoutError(error)) return TIMEOUT_ERROR_MESSAGE;
  const message = String(
    (error as { message?: string } | null)?.message ?? error ?? ""
  ).toLowerCase();
  if (
    message.includes("fetch") ||
    message.includes("network") ||
    message.includes("failed to fetch") ||
    message.includes("load failed") ||
    message.includes("networkerror")
  ) {
    return NETWORK_ERROR_MESSAGE;
  }
  return UNKNOWN_ERROR_MESSAGE;
}
