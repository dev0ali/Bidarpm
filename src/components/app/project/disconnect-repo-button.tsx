"use client";

import { useRouter } from "next/navigation";
import { Unplug } from "lucide-react";
import { disconnectRepo } from "@/lib/actions/github";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function DisconnectRepoButton({ projectId }: { projectId: string }) {
  const router = useRouter();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Unplug className="ml-1 h-4 w-4" />
          قطع اتصال
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>قطع اتصال GitHub</AlertDialogTitle>
          <AlertDialogDescription>
            اطلاعات Repository و Commitهای ذخیره‌شده حذف می‌شوند. ادامه می‌دهید؟
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>انصراف</AlertDialogCancel>
          <AlertDialogAction
            onClick={async () => {
              await disconnectRepo(projectId);
              router.refresh();
            }}
            className="bg-rose-600 hover:bg-rose-700"
          >
            قطع اتصال
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
