"use client";

import Link from "next/link";
import {
  ChevronDown,
  Copy,
  MessagesSquare,
  MoreHorizontal,
  Rocket,
  Settings,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { cn } from "@/lib/utils";

export function ProjectHeaderMoreMenu({
  projectId,
  tone = "on-light",
}: {
  projectId: string;
  tone?: "on-light" | "on-dark";
}) {
  async function copyLink() {
    try {
      const url = `${window.location.origin}/projects/${projectId}`;
      await navigator.clipboard.writeText(url);
      toast.success("لینک پروژه کپی شد.");
    } catch {
      toast.error("کپی لینک انجام نشد.", { duration: Infinity });
    }
  }

  return (
    <DropdownMenu dir="rtl">
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "whitespace-nowrap shrink-0",
            tone === "on-dark" &&
              "border-white/25 bg-white/12 text-white backdrop-blur-sm hover:bg-white/20 hover:text-white"
          )}
        >
          <MoreHorizontal className="ml-1 h-4 w-4" />
          اقدامات بیشتر
          <ChevronDown className="mr-1 h-3.5 w-3.5 opacity-80" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem asChild>
          <Link href={`/projects/${projectId}?tab=conversations`}>
            <MessagesSquare className="ml-2 h-4 w-4" />
            گفت‌وگو و درخواست‌ها
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/projects/${projectId}?tab=github`}>
            <Rocket className="ml-2 h-4 w-4" />
            انتشار نسخه (Release)
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/projects/${projectId}?tab=settings`}>
            <Users className="ml-2 h-4 w-4" />
            دعوت همکار / ناظر
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/projects/${projectId}?tab=settings`}>
            <Settings className="ml-2 h-4 w-4" />
            تنظیمات و اتوماسیون
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void copyLink()}>
          <Copy className="ml-2 h-4 w-4" />
          کپی لینک پروژه
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
