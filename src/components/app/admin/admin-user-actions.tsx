"use client";

// BDR-169-22 (v1.6.9) — عملیات‌های سطر کاربر در جدول مدیریت کاربران.
// تعلیق حساب با گفت‌وگوی تأیید که پیامد آن صریح اعلام می‌شود و برای آخرین
// مدیر فعال، دکمه‌های تعلیق/تنزل با دلیل قابل‌مشاهده غیرفعال می‌شوند.

import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  invalidateUserSessions,
  setUserAccountStatus,
  setUserSiteAdmin,
} from "@/lib/actions/admin";
import { ADMIN_MESSAGES } from "@/lib/constants";
import type { ActionState } from "@/lib/actions/auth";

const initial: ActionState = { ok: false };

export function AdminUserActions({
  userId,
  userName,
  accountStatus,
  globalRole,
  isSelf,
  isLastActiveAdmin,
}: {
  userId: string;
  userName: string;
  accountStatus: string;
  globalRole: string;
  isSelf: boolean;
  /** آخرین مدیر فعال سامانه است؟ تعلیق/تنزل او مجاز نیست. */
  isLastActiveAdmin: boolean;
}) {
  const [statusState, statusAction, statusPending] = useActionState(
    setUserAccountStatus,
    initial
  );
  const [roleState, roleAction, rolePending] = useActionState(
    setUserSiteAdmin,
    initial
  );
  const [sessionState, sessionAction, sessionPending] = useActionState(
    invalidateUserSessions,
    initial
  );
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [demoteOpen, setDemoteOpen] = useState(false);
  const [promoteConfirming, setPromoteConfirming] = useState(false);

  const isActive = accountStatus === "ACTIVE";
  const isAdmin = globalRole === "SITE_ADMIN";
  const errorMsg = statusState.error ?? roleState.error ?? sessionState.error;
  const successMsg = statusState.success ?? roleState.success ?? sessionState.success;

  // پس از موفقیت اکشن، گفت‌وگو بسته می‌شود.
  useEffect(() => {
    if (statusState.ok) setSuspendOpen(false);
  }, [statusState.ok]);
  useEffect(() => {
    if (roleState.ok) setDemoteOpen(false);
  }, [roleState.ok]);

  if (isSelf) {
    return <span className="text-xs text-muted-foreground">حساب شما</span>;
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {/* وضعیت حساب: تعلیق با گفت‌وگو، فعال‌سازی مستقیم */}
        {isActive ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              className="h-8 px-2.5 text-xs"
              disabled={statusPending || isLastActiveAdmin}
              aria-disabled={isLastActiveAdmin}
              onClick={() => setSuspendOpen(true)}
              aria-label={`تعلیق حساب ${userName}`}
              title={
                isLastActiveAdmin ? ADMIN_MESSAGES.lastActiveAdminReason : undefined
              }
            >
              تعلیق حساب
            </Button>
            <Dialog open={suspendOpen} onOpenChange={setSuspendOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>تعلیق حساب «{userName}»</DialogTitle>
                  <DialogDescription className="text-sm leading-6">
                    با تعلیق حساب این کاربر:
                  </DialogDescription>
                </DialogHeader>
                <p
                  role="alert"
                  className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-sm leading-6 text-amber-900"
                >
                  {ADMIN_MESSAGES.suspendConsequence}
                </p>
                <p className="text-xs leading-6 text-muted-foreground">
                  برای بازگشت، حساب را از همین جدول دوباره فعال کنید. اگر این کاربر
                  مدیر پروژه‌های فعالی است، ابتدا مدیر آن پروژه‌ها را منتقل کنید.
                </p>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setSuspendOpen(false)}
                    disabled={statusPending}
                  >
                    انصراف
                  </Button>
                  <form action={statusAction}>
                    <input type="hidden" name="userId" value={userId} />
                    <input type="hidden" name="status" value="SUSPENDED" />
                    <Button
                      type="submit"
                      variant="destructive"
                      disabled={statusPending}
                    >
                      {statusPending ? "در حال تعلیق…" : "تعلیق حساب"}
                    </Button>
                  </form>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        ) : (
          <form action={statusAction}>
            <input type="hidden" name="userId" value={userId} />
            <input type="hidden" name="status" value="ACTIVE" />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              className="h-8 px-2.5 text-xs"
              disabled={statusPending}
            >
              فعال‌سازی
            </Button>
          </form>
        )}

        {/* نقش سراسری: ارتقا با تأیید درجا، تنزل با گفت‌وگو */}
        {isAdmin ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 px-2.5 text-xs"
            disabled={rolePending || isLastActiveAdmin}
            aria-disabled={isLastActiveAdmin}
            onClick={() => setDemoteOpen(true)}
            aria-label={`لغو نقش مدیر سامانه ${userName}`}
            title={
              isLastActiveAdmin ? ADMIN_MESSAGES.lastActiveAdminReason : undefined
            }
          >
            لغو مدیر سامانه
          </Button>
        ) : promoteConfirming ? (
          <span className="inline-flex items-center gap-1">
            <form action={roleAction}>
              <input type="hidden" name="userId" value={userId} />
              <input type="hidden" name="makeAdmin" value="1" />
              <Button
                type="submit"
                size="sm"
                className="h-8 px-2.5 text-xs"
                disabled={rolePending}
              >
                {rolePending ? "در حال ارتقا…" : "تأیید ارتقا"}
              </Button>
            </form>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-2 text-xs"
              onClick={() => setPromoteConfirming(false)}
            >
              لغو
            </Button>
          </span>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 px-2.5 text-xs"
            disabled={rolePending}
            onClick={() => setPromoteConfirming(true)}
          >
            ارتقا به مدیر سامانه
          </Button>
        )}

        <form action={sessionAction}>
          <input type="hidden" name="userId" value={userId} />
          <Button
            type="submit"
            size="sm"
            variant="ghost"
            className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            disabled={sessionPending}
            title="خروج اجباری کاربر از همهٔ مرورگرها و دستگاه‌های فعال"
          >
            {sessionPending ? "در حال بستن…" : "پایان نشست‌ها"}
          </Button>
        </form>

        <Dialog open={demoteOpen} onOpenChange={setDemoteOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>لغو نقش مدیر سامانهٔ «{userName}»</DialogTitle>
              <DialogDescription className="text-sm leading-6">
                این کاربر دیگر به پنل مدیریت سامانه، کاربران و تنظیمات سراسری دسترسی
                نخواهد داشت.
              </DialogDescription>
            </DialogHeader>
            {isLastActiveAdmin ? (
              <p role="alert" className="text-sm text-destructive">
                {ADMIN_MESSAGES.lastActiveAdminReason}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDemoteOpen(false)}
                disabled={rolePending}
              >
                انصراف
              </Button>
              <form action={roleAction}>
                <input type="hidden" name="userId" value={userId} />
                <input type="hidden" name="makeAdmin" value="0" />
                <Button type="submit" variant="destructive" disabled={rolePending}>
                  {rolePending ? "در حال اعمال…" : "لغو نقش مدیر سامانه"}
                </Button>
              </form>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLastActiveAdmin ? (
        <p className="max-w-[280px] text-left text-xs leading-5 text-amber-700">
          {ADMIN_MESSAGES.lastActiveAdminReason}
        </p>
      ) : null}
      {errorMsg ? (
        <p className="max-w-[280px] text-left text-xs text-destructive">{errorMsg}</p>
      ) : null}
      {successMsg ? (
        <p className="max-w-[280px] text-left text-xs text-emerald-600">{successMsg}</p>
      ) : null}
    </div>
  );
}
