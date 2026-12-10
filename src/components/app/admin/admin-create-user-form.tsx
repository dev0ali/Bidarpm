"use client";

// BDR-169-22 (v1.6.9) — فرم سه‌مرحله‌ای ساخت کاربر: مشخصات ← نقش سراسری ← تأیید.
// رمز موقت سمت سرور ساخته می‌شود و دقیقاً یک‌بار در همین گفت‌وگو نشان داده
// می‌شود؛ در toast یا لاگ هرگز ظاهر نمی‌شود.

import { useState } from "react";
import { Plus, Copy, KeyRound, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { adminCreateUser, type CreateUserState } from "@/lib/actions/admin-users";
import { networkErrorMessage, withTimeout } from "@/lib/client-network";
import { ADMIN_MESSAGES } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PROJECT_ROLE_LABELS = [
  { value: "EXECUTOR", label: "عضو اجرایی" },
  { value: "OBSERVER", label: "ناظر پروژه" },
  { value: "PROJECT_MANAGER", label: "مدیر پروژه" },
];

const GLOBAL_ROLE_LABELS = [
  { value: "MEMBER", label: "عضو سازمان" },
  { value: "SITE_ADMIN", label: "مدیر سامانه" },
];

const STEPS = [
  { no: 1, label: "مشخصات" },
  { no: 2, label: "نقش سراسری" },
  { no: 3, label: "تأیید" },
];

type FormValues = {
  name: string;
  email: string;
  username: string;
  jobTitle: string;
  globalRole: string;
  projectId: string;
  projectRole: string;
};

const EMPTY_VALUES: FormValues = {
  name: "",
  email: "",
  username: "",
  jobTitle: "",
  globalRole: "MEMBER",
  projectId: "",
  projectRole: "EXECUTOR",
};

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function AdminCreateUserForm({
  projects,
}: {
  projects: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [state, setState] = useState<CreateUserState>({ ok: false });
  const [networkError, setNetworkError] = useState("");

  const projectById = new Map(projects.map((p) => [p.id, p.name]));

  function resetAll() {
    setStep(1);
    setValues(EMPTY_VALUES);
    setFieldErrors({});
    setState({ ok: false });
    setNetworkError("");
  }

  function closeDialog() {
    setOpen(false);
    // پاک‌سازی پس از بستن؛ رمز موقت دیگر در هیچ‌جای فرم نمی‌ماند.
    resetAll();
  }

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function validateStepOne(): boolean {
    const errors: Record<string, string[]> = {};
    if (values.name.trim().length < 2) errors.name = ["نام باید حداقل ۲ حرف باشد"];
    if (!isValidEmail(values.email.trim())) errors.email = ["ایمیل معتبر وارد کنید"];
    if (values.username.trim().length > 30) errors.username = ["نام کاربری حداکثر ۳۰ حرف است"];
    if (values.jobTitle.trim().length > 100) errors.jobTitle = ["سمت شغلی حداکثر ۱۰۰ حرف است"];
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit() {
    setPending(true);
    setNetworkError("");
    try {
      const formData = new FormData();
      formData.set("name", values.name.trim());
      formData.set("email", values.email.trim().toLowerCase());
      formData.set("username", values.username.trim());
      formData.set("jobTitle", values.jobTitle.trim());
      formData.set("globalRole", values.globalRole === "SITE_ADMIN" ? "SITE_ADMIN" : "MEMBER");
      if (values.projectId) {
        formData.set("projectId", values.projectId);
        formData.set("projectRole", values.projectRole);
      }
      const res = await withTimeout(() => adminCreateUser({ ok: false }, formData), 20000);
      setState(res);
      if (!res.ok) {
        setNetworkError(res.error ?? "ساخت کاربر انجام نشد.");
        if (res.fieldErrors) {
          setFieldErrors(res.fieldErrors);
          // اگر خطا مربوط به مشخصات است، به مرحلهٔ ۱ برگرد تا کاربر اصلاح کند.
          if (res.fieldErrors.name || res.fieldErrors.email) setStep(1);
        }
      }
    } catch (err) {
      setNetworkError(networkErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function copyPassword() {
    if (!state.tempPassword) return;
    try {
      await navigator.clipboard.writeText(state.tempPassword);
      toast.success("رمز موقت کپی شد.");
    } catch {
      toast.error("کپی خودکار ممکن نبود؛ رمز را دستی انتخاب و کپی کنید.", { duration: Infinity });
    }
  }

  const stepOneValid =
    values.name.trim().length >= 2 &&
    isValidEmail(values.email.trim()) &&
    values.username.trim().length <= 30 &&
    values.jobTitle.trim().length <= 100;

  const showResult = state.ok && state.tempPassword;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          resetAll();
          setOpen(true);
        } else {
          closeDialog();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" className="gap-1.5">
          <Plus className="h-4 w-4" />
          ساخت کاربر
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {showResult ? "کاربر ساخته شد" : "ساخت کاربر سازمان"}
          </DialogTitle>
          <DialogDescription>
            {showResult
              ? "رمز موقت را همین حالا کپی کنید؛ پس از بستن این پنجره دیگر نمایش داده نمی‌شود."
              : "حساب با رمز موقت ساخته می‌شود و کاربر در اولین ورود مجبور به تغییر آن است."}
          </DialogDescription>
        </DialogHeader>

        {showResult ? (
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-sm font-semibold text-emerald-900">
              کاربر «{state.userEmail ?? values.email}» ساخته شد.
            </p>
            <div className="rounded-lg bg-white p-3">
              <p className="text-xs text-muted-foreground">رمز موقت (فقط این یک‌بار)</p>
              <p className="mt-1 break-all font-mono text-sm" dir="ltr">
                {state.tempPassword}
              </p>
            </div>
            <p role="alert" className="text-xs leading-6 font-medium text-emerald-900">
              {ADMIN_MESSAGES.tempPasswordWarning}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={copyPassword}>
                <Copy className="ml-1 h-3.5 w-3.5" />
                کپی رمز
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={closeDialog}>
                بستن
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* نشانگر مراحل */}
            <ol className="flex items-center gap-1.5" aria-label="مراحل ساخت کاربر">
              {STEPS.map((s, i) => {
                const isCurrent = step === s.no;
                const isDone = step > s.no;
                return (
                  <li key={s.no} className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span
                      className={
                        isCurrent
                          ? "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground"
                          : isDone
                            ? "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
                            : "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs text-muted-foreground"
                      }
                      aria-current={isCurrent ? "step" : undefined}
                    >
                      {isDone ? <Check className="h-3.5 w-3.5" /> : s.no}
                    </span>
                    <span
                      className={
                        isCurrent
                          ? "truncate text-xs font-semibold"
                          : "truncate text-xs text-muted-foreground"
                      }
                    >
                      {s.label}
                    </span>
                    {i < STEPS.length - 1 ? (
                      <span className="h-px flex-1 bg-border" aria-hidden="true" />
                    ) : null}
                  </li>
                );
              })}
            </ol>

            {/* مرحلهٔ ۱: مشخصات */}
            {step === 1 ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="new-user-name">نام و نام خانوادگی</Label>
                  <Input
                    id="new-user-name"
                    value={values.name}
                    onChange={(e) => update("name", e.target.value)}
                    aria-invalid={!!fieldErrors.name}
                  />
                  {fieldErrors.name ? (
                    <p className="text-xs text-destructive">{fieldErrors.name[0]}</p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-user-email">ایمیل</Label>
                  <Input
                    id="new-user-email"
                    type="email"
                    dir="ltr"
                    value={values.email}
                    onChange={(e) => update("email", e.target.value)}
                    aria-invalid={!!fieldErrors.email}
                  />
                  {fieldErrors.email ? (
                    <p className="text-xs text-destructive">{fieldErrors.email[0]}</p>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-user-username">نام کاربری (اختیاری)</Label>
                    <Input
                      id="new-user-username"
                      dir="ltr"
                      maxLength={30}
                      value={values.username}
                      onChange={(e) => update("username", e.target.value)}
                    />
                    <p className="text-xs leading-5 text-muted-foreground">
                      برای منشن استفاده می‌شود؛ اگر خالی بگذارید، از ایمیل ساخته می‌شود.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="new-user-job">سمت شغلی (اختیاری)</Label>
                    <Input
                      id="new-user-job"
                      maxLength={100}
                      value={values.jobTitle}
                      onChange={(e) => update("jobTitle", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {/* مرحلهٔ ۲: نقش سراسری */}
            {step === 2 ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label>نقش سراسری</Label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {GLOBAL_ROLE_LABELS.map((r) => (
                      <button
                        type="button"
                        key={r.value}
                        onClick={() => update("globalRole", r.value)}
                        className={
                          values.globalRole === r.value
                            ? "rounded-lg border-2 border-primary bg-primary/5 p-3 text-right"
                            : "rounded-lg border p-3 text-right transition-colors hover:border-primary/40"
                        }
                        aria-pressed={values.globalRole === r.value}
                      >
                        <span className="block text-sm font-semibold">{r.label}</span>
                        <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                          {r.value === "SITE_ADMIN"
                            ? "دسترسی کامل به پنل مدیریت سامانه"
                            : "دسترسی عادی به پروژه‌های عضو"}
                        </span>
                      </button>
                    ))}
                  </div>
                  {values.globalRole === "SITE_ADMIN" ? (
                    <p className="text-xs leading-5 text-amber-800">
                      مدیر سامانه به کاربران، تنظیمات و همهٔ گزارش‌های مدیریتی دسترسی دارد.
                    </p>
                  ) : null}
                </div>

                <div className="rounded-xl border p-3">
                  <p className="mb-2 text-xs font-semibold">افزودن به پروژه (اختیاری)</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="new-user-project">پروژه</Label>
                      <Select
                        value={values.projectId || "none"}
                        onValueChange={(v) => update("projectId", v === "none" ? "" : v)}
                      >
                        <SelectTrigger id="new-user-project" className="w-full">
                          <SelectValue placeholder="بدون پروژه" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">بدون پروژه</SelectItem>
                          {projects.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="new-user-role">نقش در پروژه</Label>
                      <Select
                        value={values.projectRole}
                        onValueChange={(v) => update("projectRole", v)}
                        disabled={!values.projectId}
                      >
                        <SelectTrigger id="new-user-role" className="w-full">
                          <SelectValue placeholder="—" />
                        </SelectTrigger>
                        <SelectContent>
                          {PROJECT_ROLE_LABELS.map((r) => (
                            <SelectItem key={r.value} value={r.value}>
                              {r.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* مرحلهٔ ۳: تأیید */}
            {step === 3 ? (
              <div className="space-y-3">
                <dl className="space-y-2 rounded-xl border p-4 text-sm">
                  {[
                    { label: "نام و نام خانوادگی", value: values.name.trim() },
                    { label: "ایمیل", value: values.email.trim(), ltr: true },
                    {
                      label: "نام کاربری",
                      value: values.username.trim() || "— (از ایمیل ساخته می‌شود)",
                      ltr: true,
                    },
                    { label: "سمت شغلی", value: values.jobTitle.trim() || "—" },
                    {
                      label: "نقش سراسری",
                      value:
                        values.globalRole === "SITE_ADMIN" ? "مدیر سامانه" : "عضو سازمان",
                    },
                    {
                      label: "پروژهٔ اولیه",
                      value: values.projectId
                        ? `${projectById.get(values.projectId) ?? "—"} · ${
                            PROJECT_ROLE_LABELS.find((r) => r.value === values.projectRole)
                              ?.label ?? "—"
                          }`
                        : "بدون پروژه",
                    },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-baseline justify-between gap-3"
                    >
                      <dt className="shrink-0 text-xs text-muted-foreground">{row.label}</dt>
                      <dd className="min-w-0 text-left text-sm" dir={row.ltr ? "ltr" : undefined}>
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="flex items-center gap-2 rounded-lg bg-muted p-3 text-xs leading-6 text-muted-foreground">
                  <KeyRound className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  رمز موقت ۸ کاراکتری تصادفی روی سرور ساخته می‌شود و در لاگ‌ها ثبت نمی‌شود؛ پس از
                  ساخت، فقط یک‌بار به شما نشان داده می‌شود.
                </div>
              </div>
            ) : null}

            {networkError && step === 3 ? (
              <p role="alert" className="text-sm text-destructive">
                {networkError}
              </p>
            ) : null}

            {/* ناوبری مراحل */}
            <div className="flex items-center justify-between gap-2 border-t pt-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                disabled={step === 1 || pending}
              >
                <ChevronRight className="h-4 w-4" />
                مرحلهٔ قبل
              </Button>
              {step < 3 ? (
                <Button
                  type="button"
                  disabled={(step === 1 && !stepOneValid) || pending}
                  onClick={() => {
                    if (step === 1 && !validateStepOne()) return;
                    setFieldErrors({});
                    setStep((s) => Math.min(3, s + 1));
                  }}
                >
                  مرحلهٔ بعد
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              ) : (
                <Button type="button" onClick={handleSubmit} disabled={pending}>
                  {pending ? "در حال ساخت..." : "تأیید و ساخت کاربر"}
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
