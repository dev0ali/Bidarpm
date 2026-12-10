// کلاینت Gemini با SDK رسمی @google/genai — فقط سمت سرور
// اگر کلید تنظیم نشده باشد، همهٔ توابع با وضعیت روشن «متصل نیست» برمی‌گردند.

import { GoogleGenAI } from "@google/genai";

const MODEL = process.env.GEMINI_MODEL || "gemini-4-hydrogen";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export type AiResult = {
  ok: boolean;
  text?: string;
  error?: string;
  notConfigured?: boolean;
};

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export async function generateText(
  prompt: string,
  options?: { maxOutputTokens?: number; temperature?: number }
): Promise<AiResult> {
  const ai = getClient();
  if (!ai) {
    return {
      ok: false,
      notConfigured: true,
      error: "Gemini متصل نیست. کلید GEMINI_API_KEY در سرور تنظیم نشده است.",
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: {
        temperature: options?.temperature ?? 0.35,
        maxOutputTokens: options?.maxOutputTokens ?? 1400,
      },
    });

    const text = response.text?.trim();
    if (!text) return { ok: false, error: "پاسخی از Gemini دریافت نشد." };
    return { ok: true, text };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("404") || msg.toLowerCase().includes("not found")) {
      return {
        ok: false,
        error: `مدل Gemini «${MODEL}» پشتیبانی نمی‌شود یا در دسترس نیست. GEMINI_MODEL را بررسی کنید.`,
      };
    }
    if (msg.includes("401") || msg.includes("403") || msg.toLowerCase().includes("api key")) {
      return {
        ok: false,
        error: "کلید Gemini معتبر نیست یا اجازهٔ دسترسی ندارد.",
      };
    }
    if (msg.includes("429") || msg.toLowerCase().includes("quota")) {
      return {
        ok: false,
        error: "محدودیت مصرف Gemini رسیده است؛ کمی بعد دوباره تلاش کنید.",
      };
    }
    return { ok: false, error: "ارتباط با Gemini برقرار نشد. بعداً دوباره تلاش کنید." };
  }
}

// حذف الگوهای رایج Secret از متن ارسالی به مدل
export function sanitizeForAi(input: string, maxLength = 4000): string {
  return input
    .replace(/(api[_-]?key|token|secret|password)\s*[:=]\s*[^\s]+/gi, "$1: [حذف‌شده]")
    .replace(/gh[pousr]_[A-Za-z0-9]{20,}/g, "[توکن حذف‌شده]")
    .replace(/sk-[A-Za-z0-9]{20,}/g, "[کلید حذف‌شده]")
    .slice(0, maxLength);
}
