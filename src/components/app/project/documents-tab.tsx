"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Archive, FileText, FolderOpen, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { createDocument } from "@/lib/actions/documents";
import {
  DocumentEditor,
  type DocVersion,
  type EditableDoc,
} from "@/components/app/project/document-editor";
import { DOCUMENT_CATEGORIES, type DocumentCategoryKey } from "@/lib/constants";
import { faNum, formatDate } from "@/lib/format";
import { isValidVersionNumber } from "@/lib/workflow-helpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type DocItem = EditableDoc & {
  versions: DocVersion[];
};

function resolveCategoryKey(d: DocItem): DocumentCategoryKey {
  const raw = (d.category || d.type || "PRD").toUpperCase();
  if (raw === "TECHNICAL" || raw === "CODE_STRUCTURE") return "TECHNICAL";
  if (raw === "PRODUCT" || raw === "BLUEPRINT") return "PRODUCT";
  return "PRD";
}

export function DocumentsTab({
  projectId,
  documents,
  selectedDocId,
  readOnly = false,
}: {
  projectId: string;
  documents: DocItem[];
  selectedDocId?: string;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [categoryFilter, setCategoryFilter] = useState<"ALL" | DocumentCategoryKey>("ALL");
  const [showArchived, setShowArchived] = useState(false);

  // بارگذاری سند جدید
  const [uploadOpen, setUploadOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState<DocumentCategoryKey>("PRD");
  const [newVersion, setNewVersion] = useState("1.0");
  const [newDescription, setNewDescription] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newFile, setNewFile] = useState<File | null>(null);
  const [newPublished, setNewPublished] = useState(true);
  const [uploading, setUploading] = useState(false);

  const visibleDocuments = useMemo(() => {
    return documents.filter((d) => {
      if (readOnly && !d.isPublished) return false;
      if (!showArchived && d.status === "ARCHIVED") return false;
      if (categoryFilter !== "ALL" && resolveCategoryKey(d) !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [documents, readOnly, showArchived, categoryFilter]);

  const urlDocId = searchParams.get("doc") ?? selectedDocId;
  const activeDoc = useMemo(() => {
    if (urlDocId) {
      const exact = visibleDocuments.find((d) => d.id === urlDocId);
      if (exact) return exact;
    }
    return visibleDocuments[0] ?? null;
  }, [visibleDocuments, urlDocId]);

  const categoryCounts = useMemo(() => {
    const counts: Record<"ALL" | DocumentCategoryKey, number> = {
      ALL: 0,
      PRD: 0,
      TECHNICAL: 0,
      PRODUCT: 0,
    };
    for (const d of documents) {
      if (readOnly && !d.isPublished) continue;
      if (!showArchived && d.status === "ARCHIVED") continue;
      const cat = resolveCategoryKey(d);
      counts.ALL += 1;
      counts[cat] += 1;
    }
    return counts;
  }, [documents, readOnly, showArchived]);

  const archivedCount = useMemo(
    () =>
      documents.filter(
        (d) => d.status === "ARCHIVED" && (!readOnly || d.isPublished)
      ).length,
    [documents, readOnly]
  );

  function selectDocument(docId: string) {
    const next = new URLSearchParams(searchParams.toString());
    next.set("tab", "documents");
    next.delete("section");
    next.set("doc", docId);
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  }

  async function handleCreateDocument(e: React.FormEvent) {
    e.preventDefault();
    if (newTitle.trim().length < 2) {
      toast.error("عنوان سند باید حداقل ۲ نویسه باشد.", { duration: Infinity });
      return;
    }
    if (!isValidVersionNumber(newVersion)) {
      toast.error("قالب شماره نسخه باید مانند 1.0 یا 1.2.0 باشد.", { duration: Infinity });
      return;
    }
    if (!newFile && !newContent.trim()) {
      toast.error("لطفاً یک فایل انتخاب کنید یا متن سند را بنویسید.", { duration: Infinity });
      return;
    }

    setUploading(true);
    const fd = new FormData();
    fd.set("title", newTitle.trim());
    fd.set("category", newCategory);
    fd.set("versionNumber", newVersion.trim());
    fd.set("description", newDescription.trim());
    fd.set("content", newContent);
    fd.set("isPublished", newPublished ? "true" : "false");
    if (newFile) {
      fd.set("file", newFile);
    }

    const res = await createDocument(projectId, fd);
    setUploading(false);

    if (!res.ok) {
      toast.error(res.message, { duration: Infinity });
      return;
    }

    toast.success(res.message);
    setUploadOpen(false);
    setNewTitle("");
    setNewDescription("");
    setNewContent("");
    setNewFile(null);
    setNewVersion("1.0");
    if (res.id) {
      selectDocument(res.id);
    }
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1 rounded-xl border border-border/70 bg-muted/75 p-1"
          role="tablist"
          aria-label="دسته‌بندی کتابخانه اسناد"
        >
          <button
            type="button"
            role="tab"
            aria-selected={categoryFilter === "ALL"}
            onClick={() => setCategoryFilter("ALL")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
              categoryFilter === "ALL"
                ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
            )}
          >
            همه اسناد ({faNum(categoryCounts.ALL)})
          </button>
          {(Object.keys(DOCUMENT_CATEGORIES) as DocumentCategoryKey[]).map((key) => {
            const meta = DOCUMENT_CATEGORIES[key];
            const active = categoryFilter === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategoryFilter(key)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                  active
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
                )}
              >
                {meta.short} ({faNum(categoryCounts[key])})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {archivedCount > 0 && (
            <Button
              type="button"
              size="sm"
              variant={showArchived ? "secondary" : "outline"}
              onClick={() => setShowArchived((v) => !v)}
              className="h-8 text-xs"
            >
              <Archive className="ml-1.5 h-3.5 w-3.5" />
              {showArchived
                ? "پنهان کردن آرشیو"
                : `آرشیوشده (${faNum(archivedCount)})`}
            </Button>
          )}
          {!readOnly && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (categoryFilter !== "ALL") setNewCategory(categoryFilter);
                setUploadOpen(true);
              }}
              className="h-8 whitespace-nowrap text-xs"
            >
              <Upload className="ml-1.5 h-3.5 w-3.5" />
              بارگذاری سند
            </Button>
          )}
        </div>
      </div>

      {visibleDocuments.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-8 text-center space-y-3">
          <FolderOpen className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <p className="text-sm font-medium text-foreground">
            {documents.length === 0
              ? "هنوز سندی در کتابخانه اسناد این پروژه ثبت نشده است."
              : "در این دسته‌بندی سندی وجود ندارد."}
          </p>
          {!readOnly && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setUploadOpen(true)}
            >
              <Plus className="ml-1.5 h-3.5 w-3.5" />
              بارگذاری اولین سند
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* فهرست اسناد */}
          <div className="space-y-2 lg:col-span-4">
            {visibleDocuments.map((d) => {
              const isSelected = activeDoc?.id === d.id;
              const cat = DOCUMENT_CATEGORIES[resolveCategoryKey(d)];
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => selectDocument(d.id)}
                  className={cn(
                    "flex w-full items-start justify-between gap-2.5 rounded-2xl border p-3 text-right transition-colors",
                    isSelected
                      ? "border-primary bg-brand-soft/60 shadow-2xs"
                      : "border-border/80 bg-card hover:border-primary/30 hover:bg-muted/40"
                  )}
                >
                  <span className="flex min-w-0 items-start gap-2.5">
                    <span
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-brand-soft text-primary"
                      )}
                    >
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 space-y-0.5">
                      <span className="block truncate text-sm font-bold text-foreground">
                        {d.title}
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                        <span>{cat.short}</span>
                        <span>·</span>
                        <span dir="ltr">v{d.currentVersionNumber || "1.0"}</span>
                        <span>·</span>
                        <span>{formatDate(d.updatedAt)}</span>
                      </span>
                    </span>
                  </span>

                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-semibold",
                        d.isPublished
                          ? "bg-emerald-50 text-emerald-700"
                          : "border border-border bg-card text-muted-foreground"
                      )}
                    >
                      {d.isPublished ? "منتشرشده" : "پیش‌نویس"}
                    </span>
                    {d.status === "ARCHIVED" && (
                      <span className="text-xs text-slate-500">آرشیوشده</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* جزئیات و ویرایشگر نسخه */}
          <div className="min-w-0 lg:col-span-8">
            {activeDoc && (
              <DocumentEditor
                key={activeDoc.id}
                projectId={projectId}
                document={activeDoc}
                versions={activeDoc.versions}
                readOnly={readOnly}
              />
            )}
          </div>
        </div>
      )}

      {/* دیالوگ بارگذاری سند جدید */}
      {!readOnly && (
        <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader className="pl-8">
              <DialogTitle>بارگذاری سند جدید</DialogTitle>
              <DialogDescription>
                می‌توانید چند سند مجزا در دسته‌های نیازمندی‌ها، مستندات فنی و مستندات محصول ثبت کنید.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateDocument} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="doc-title">عنوان سند *</Label>
                <Input
                  id="doc-title"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="مثلاً: مستندات API درگاه پرداخت"
                  required
                  minLength={2}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>دسته‌بندی *</Label>
                  <Select
                    value={newCategory}
                    onValueChange={(val) => setNewCategory(val as DocumentCategoryKey)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(DOCUMENT_CATEGORIES) as DocumentCategoryKey[]).map(
                        (key) => (
                          <SelectItem key={key} value={key}>
                            {DOCUMENT_CATEGORIES[key].short}
                          </SelectItem>
                        )
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="doc-version">شماره نسخه اولیه *</Label>
                  <Input
                    id="doc-version"
                    dir="ltr"
                    value={newVersion}
                    onChange={(e) => setNewVersion(e.target.value)}
                    placeholder="1.0"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="doc-desc">توضیح کوتاه (اختیاری)</Label>
                <Input
                  id="doc-desc"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="هدف این سند و مخاطبان آن"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="doc-file">انتخاب فایل (PDF، Word، تصویر، متن یا آرشیو)</Label>
                <Input
                  id="doc-file"
                  type="file"
                  onChange={(e) => setNewFile(e.target.files?.[0] ?? null)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="doc-content">یا متن سند (Markdown)</Label>
                <Textarea
                  id="doc-content"
                  rows={5}
                  dir="rtl"
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="در صورت نیاز متن مستندات را اینجا بنویسید..."
                  className="font-mono text-xs leading-6"
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2.5">
                <div>
                  <Label htmlFor="doc-pub" className="cursor-pointer text-sm font-medium">
                    انتشار برای همه اعضای پروژه
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    اگر خاموش باشد فقط در پیش‌نویس مدیر و مجری می‌ماند.
                  </p>
                </div>
                <Switch
                  id="doc-pub"
                  dir="ltr"
                  checked={newPublished}
                  onCheckedChange={setNewPublished}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setUploadOpen(false)}
                >
                  انصراف
                </Button>
                <Button type="submit" disabled={uploading}>
                  {uploading ? "در حال ثبت..." : "ثبت و بارگذاری سند"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
