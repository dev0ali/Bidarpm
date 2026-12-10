"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  Flag,
  FolderKanban,
  Lightbulb,
  ListTodo,
  MessagesSquare,
  Search,
  Tag,
} from "lucide-react";
import { globalSearchAction, type GlobalSearchHit } from "@/lib/actions/search";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const KIND_LABELS: Record<GlobalSearchHit["kind"], string> = {
  PROJECT: "پروژه‌ها",
  TASK: "وظایف",
  IDEA: "درخواست‌ها",
  CONVERSATION: "گفت‌وگوها",
  DOCUMENT: "اسناد",
  RELEASE: "نسخه‌ها",
  MILESTONE: "نقاط عطف",
};

function KindIcon({ kind }: { kind: GlobalSearchHit["kind"] }) {
  switch (kind) {
    case "PROJECT":
      return <FolderKanban className="h-4 w-4 text-primary" />;
    case "TASK":
      return <ListTodo className="h-4 w-4 text-sky-600" />;
    case "IDEA":
      return <Lightbulb className="h-4 w-4 text-amber-600" />;
    case "CONVERSATION":
      return <MessagesSquare className="h-4 w-4 text-violet-600" />;
    case "DOCUMENT":
      return <FileText className="h-4 w-4 text-emerald-600" />;
    case "RELEASE":
      return <Tag className="h-4 w-4 text-rose-600" />;
    case "MILESTONE":
      return <Flag className="h-4 w-4 text-indigo-600" />;
  }
}

export function GlobalSearchCommand({
  variant = "sidebar",
}: {
  variant?: "sidebar" | "mobile-icon";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<GlobalSearchHit[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    function onOpenCustom() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("beidar:open-search", onOpenCustom);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("beidar:open-search", onOpenCustom);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      const res = await globalSearchAction(query);
      if (!cancelled && res.ok) {
        setItems(res.items);
      }
      if (!cancelled) setLoading(false);
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  const grouped = items.reduce<Partial<Record<GlobalSearchHit["kind"], GlobalSearchHit[]>>>(
    (acc, item) => {
      const list = acc[item.kind] ?? [];
      list.push(item);
      acc[item.kind] = list;
      return acc;
    },
    {}
  );

  function handleSelect(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  return (
    <>
      {variant === "sidebar" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "flex w-full items-center justify-between gap-2 rounded-xl border border-sidebar-border bg-white/10 px-3 py-2.5 text-xs text-[color:var(--sidebar-fg-muted)] transition-colors hover:bg-sidebar-hover hover:text-white"
          )}
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0 text-[color:var(--sidebar-fg-muted)]" aria-hidden="true" />
            <span>جست‌وجوی سریع...</span>
          </span>
          <kbd
            dir="ltr"
            className="rounded-md border border-sidebar-border bg-white/10 px-1.5 py-0.5 text-xs font-mono text-[color:var(--sidebar-fg-muted)]"
          >
            ⌘K
          </kbd>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="جست‌وجوی سریع"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-foreground hover:bg-muted"
        >
          <Search className="h-4 w-4" />
        </button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogHeader className="sr-only">
          <DialogTitle>جست‌وجوی سراسری در بیدار</DialogTitle>
          <DialogDescription>پروژه‌ها، وظایف، درخواست‌ها، اسناد و گفت‌وگوها</DialogDescription>
        </DialogHeader>
        <DialogContent className="overflow-hidden p-0 sm:max-w-xl" showCloseButton={false}>
          <Command shouldFilter={false}>
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder="جست‌وجو در پروژه‌ها، وظایف، درخواست‌ها، اسناد و نسخه‌ها..."
              autoFocus
            />
            <CommandList className="max-h-[360px]">
              {loading && (
                <p className="px-4 py-3 text-xs text-muted-foreground">در حال جست‌وجو...</p>
              )}
              {!loading && query.trim().length > 0 && query.trim().length < 2 && (
                <p className="px-4 py-3 text-xs text-muted-foreground">
                  حداقل ۲ حرف وارد کنید تا جست‌وجو آغاز شود.
                </p>
              )}
              {!loading && (query.trim().length === 0 || query.trim().length >= 2) && items.length === 0 && (
                <CommandEmpty>
                  {query.trim().length >= 2
                    ? "موردی با این عبارت پیدا نشد — عبارت کوتاه‌تری را امتحان کنید."
                    : "هنوز موردی در دسترس نیست."}
                </CommandEmpty>
              )}
              {(Object.keys(grouped) as GlobalSearchHit["kind"][]).map((kind) => {
                const list = grouped[kind] ?? [];
                if (list.length === 0) return null;
                return (
                  <CommandGroup key={kind} heading={KIND_LABELS[kind]}>
                    {list.map((hit) => (
                      <CommandItem
                        key={hit.id}
                        value={hit.id}
                        onSelect={() => handleSelect(hit.href)}
                        className="flex cursor-pointer items-center justify-between gap-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <KindIcon kind={hit.kind} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{hit.title}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {hit.subtitle}
                            </p>
                          </div>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                );
              })}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
