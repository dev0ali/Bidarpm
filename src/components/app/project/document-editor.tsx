"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  History,
  Paperclip,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createDocumentVersion,
  publishDocument,
  restoreDocumentVersion,
  saveDocument,
  setDocumentArchiveStatus,
  unpublishDocument,
} from "@/lib/actions/documents";
import { improveDocument } from "@/lib/actions/ai";
import { DOCUMENT_CATEGORIES, DOCUMENT_TYPE } from "@/lib/constants";
import { faNum, formatDateTime, humanSize } from "@/lib/format";
import {
  computeLineDiff,
  isValidVersionNumber,
  suggestNextVersion,
} from "@/lib/workflow-helpers";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MarkdownView } from "@/components/app/markdown-view";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type DocVersion = {
  id: string;
  versionNumber: string;
  changeSummary: string;
  content: string;
  isCurrent?: boolean;
  createdAt: Date | string;
  createdBy: { name: string; displayName?: string | null } | null;
  fileAttachment?: {
    id: string;
    originalName: string;
    sizeBytes: number;
    mimeType: string;
  } | null;
};

export type EditableDoc = {
  id: string;
  type: string;
  category: string;
  title: string;
  description?: string;
  content: string;
  currentVersionNumber: string;
  status: string;
  isUploaded?: boolean;
  isPublished: boolean;
  updatedAt: Date | string;
};

function categoryLabel(category: string, fallbackType: string): string {
  const cat =
    DOCUMENT_CATEGORIES[category as keyof typeof DOCUMENT_CATEGORIES];
  if (cat) return cat.short;
  const tp = DOCUMENT_TYPE[fallbackType as keyof typeof DOCUMENT_TYPE];
  return tp?.short ?? category;
}

export function DocumentEditor({
  projectId,
  document,
  versions,
  readOnly = false,
}: {
  projectId: string;
  document: EditableDoc;
  versions: DocVersion[];
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [savedContent, setSavedContent] = useState(document.content);
  const [content, setContent] = useState(document.content);
  const [preview, setPreview] = useState(readOnly || Boolean(document.isUploaded));
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [message, setMessage] = useState("");

  // New version dialog
  const [newVerOpen, setNewVerOpen] = useState(false);
  const [newVerNumber, setNewVerNumber] = useState(() =>
    suggestNextVersion(document.currentVersionNumber)
  );
  const [newVerSummary, setNewVerSummary] = useState("");
  const [newVerContent, setNewVerContent] = useState(document.content);
  const [newVerFile, setNewVerFile] = useState<File | null>(null);
  const [newVerPending, setNewVerPending] = useState(false);

  // AI suggestion modal state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiText, setAiText] = useState("");
  const [aiError, setAiError] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  // Version diff & restore modal state
  const [selectedVersion, setSelectedVersion] = useState<DocVersion | null>(null);
  const [versionViewMode, setVersionViewMode] = useState<"diff" | "raw">("diff");
  const [restoring, setRestoring] = useState(false);

  // BDR-15: تأیید انتشار با نمایش نسخه، مخاطب و پیوست قابل مشاهده
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);

  const dirty = !readOnly && content !== savedContent;
  const currentVersionObj = useMemo(
    () => versions.find((v) => v.isCurrent) ?? versions[0] ?? null,
    [versions]
  );
  const currentFile = currentVersionObj?.fileAttachment ?? null;

  useEffect(() => {
    setSavedContent(document.content);
    setContent((prev) => (prev === savedContent ? document.content : prev));
  }, [document.content]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const diffLines = useMemo(() => {
    if (!selectedVersion) return [];
    return computeLineDiff(selectedVersion.content, content);
  }, [selectedVersion, content]);

  async function handleSave() {
    setSaving(true);
    setMessage("");
    const res = await saveDocument(projectId, document.id, content);
    setSaving(false);
    setMessage(res.message);
    if (res.ok) {
      setSavedContent(content);
      toast.success(res.message);
      router.refresh();
    } else {
      toast.error(res.message, { duration: Infinity });
    }
  }

  async function handlePublish() {
    setPublishing(true);
    const versionToPublish = dirty ? "پس از ذخیرهٔ تغییرات" : document.currentVersionNumber || "1.0";
    if (dirty) {
      const saveRes = await saveDocument(projectId, document.id, content);
      if (!saveRes.ok) {
        setPublishing(false);
        toast.error(saveRes.message, { duration: Infinity });
        return;
      }
      setSavedContent(content);
    }
    await publishDocument(projectId, document.id);
    setPublishing(false);
    setPublishConfirmOpen(false);
    // BDR-15: پیام موفقیت نام نسخه و مخاطب را نشان می‌دهد.
    toast.success(
      `نسخهٔ ${versionToPublish} برای کارفرما و ناظران منتشر شد؛ ذخیره‌های بعدی پیش‌نویس می‌مانند و برای کارفرما پنهان‌اند.`
    );
    router.refresh();
  }

  async function handleUnpublish() {
    setPublishing(true);
    await unpublishDocument(projectId, document.id);
    setPublishing(false);
    toast.success("انتشار سند لغو شد و به حالت پیش‌نویس برگشت.");
    router.refresh();
  }

  async function handleArchiveToggle() {
    const target = document.status === "ARCHIVED" ? "CURRENT" : "ARCHIVED";
    setArchiving(true);
    const res = await setDocumentArchiveStatus(projectId, document.id, target);
    setArchiving(false);
    if (res.ok) {
      toast.success(res.message);
      router.refresh();
    } else {
      toast.error(res.message, { duration: Infinity });
    }
  }

  async function handleCreateVersion(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidVersionNumber(newVerNumber)) {
      toast.error("قالب شماره نسخه باید مانند 1.1 یا 2.0.0 باشد.", { duration: Infinity });
      return;
    }
    setNewVerPending(true);
    const fd = new FormData();
    fd.set("versionNumber", newVerNumber.trim());
    fd.set("changeSummary", newVerSummary.trim() || "به‌روزرسانی نسخه");
    fd.set("content", newVerContent);
    if (newVerFile) {
      fd.set("file", newVerFile);
    }
    const res = await createDocumentVersion(projectId, document.id, fd);
    setNewVerPending(false);
    if (!res.ok) {
      toast.error(res.message, { duration: Infinity });
      return;
    }
    setSavedContent(newVerContent);
    setContent(newVerContent);
    setNewVerOpen(false);
    setNewVerFile(null);
    setNewVerSummary("");
    toast.success(res.message);
    router.refresh();
  }

  async function handleAi() {
    setAiOpen(true);
    setAiLoading(true);
    setAiText("");
    setAiError("");
    const res = await improveDocument(projectId, document.id);
    setAiLoading(false);
    if (res.ok) {
      setAiText(res.text || "");
    } else {
      setAiError(res.error || "خطا در ارتباط با هوش مصنوعی");
    }
  }

  async function handleRestoreVersion() {
    if (!selectedVersion) return;
    setRestoring(true);
    const res = await restoreDocumentVersion(projectId, document.id, selectedVersion.id);
    setRestoring(false);
    if (res.ok && typeof res.content === "string") {
      setContent(res.content);
      setSavedContent(res.content);
      setSelectedVersion(null);
      setMessage(res.message);
      toast.success(res.message);
      router.refresh();
    } else {
      toast.error(res.message || "بازگرداندن نسخه ناموفق بود.", { duration: Infinity });
    }
  }

  const catLabel = categoryLabel(document.category, document.type);
  const isArchived = document.status === "ARCHIVED";

  return (
    <Card className="rounded-2xl shadow-xs">
      <CardHeader className="border-b pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-primary">
              <FileText className="h-4 w-4" />
            </span>
            <CardTitle className="truncate text-base">{document.title}</CardTitle>
            <Badge variant="outline" className="text-xs">
              {catLabel}
            </Badge>
            <Badge variant="secondary" className="text-xs tabular-nums" dir="ltr">
              v{document.currentVersionNumber || "1.0"}
            </Badge>
            {isArchived && (
              <Badge variant="outline" className="border-slate-300 text-slate-600 text-xs">
                آرشیوشده
              </Badge>
            )}
            {dirty && (
              <Badge variant="secondary" className="bg-amber-50 text-amber-800">
                تغییرات ذخیره‌نشده
              </Badge>
            )}
          </div>
          <Badge variant={document.isPublished ? "default" : "outline"}>
            {document.isPublished ? "منتشرشده برای تیم و ناظران" : "پیش‌نویس (خصوصی)"}
          </Badge>
        </div>
        {document.description && (
          <p className="pt-1 text-xs text-foreground/80">{document.description}</p>
        )}
        <p className="pt-1 text-xs text-muted-foreground tabular-nums">
          آخرین به‌روزرسانی: {formatDateTime(document.updatedAt)}
        </p>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {message && (
          <Alert>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        {/* فایل پیوست نسخه جاری */}
        {currentFile && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/25 px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2 text-xs">
              <Paperclip className="h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">
                  {currentFile.originalName}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  فایل نسخه جاری (v{document.currentVersionNumber || "1.0"}) ·{" "}
                  {humanSize(currentFile.sizeBytes)}
                </p>
              </div>
            </div>
            <Button asChild size="sm" variant="outline" className="h-8 text-xs">
              <a href={`/api/files/${currentFile.id}`} download>
                <Download className="ml-1.5 h-3.5 w-3.5" />
                دانلود فایل
              </a>
            </Button>
          </div>
        )}

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setNewVerNumber(suggestNextVersion(document.currentVersionNumber));
                setNewVerContent(content);
                setNewVerSummary("");
                setNewVerFile(null);
                setNewVerOpen(true);
              }}
            >
              <FilePlus2 className="ml-1 h-4 w-4" />
              ثبت نسخه جدید
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPreview((p) => !p)}>
              {preview ? <EyeOff className="ml-1 h-4 w-4" /> : <Eye className="ml-1 h-4 w-4" />}
              {preview ? "ویرایش متن" : "پیش‌نمایش"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleSave}
              disabled={saving || !dirty}
            >
              <Save className="ml-1 h-4 w-4" />
              {saving ? "در حال ذخیره..." : "ذخیرهٔ پیش‌نویس"}
            </Button>
            {document.isPublished && !dirty ? (
              <Button
                size="sm"
                variant="outline"
                onClick={handleUnpublish}
                disabled={publishing}
              >
                <Undo2 className="ml-1 h-4 w-4" />
                لغو انتشار
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => setPublishConfirmOpen(true)}
                disabled={publishing || saving}
              >
                <Send className="ml-1 h-4 w-4" />
                {publishing ? "در حال انتشار..." : "انتشار برای ناظران"}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={handleArchiveToggle}
              disabled={archiving}
            >
              {isArchived ? (
                <ArchiveRestore className="ml-1 h-4 w-4" />
              ) : (
                <Archive className="ml-1 h-4 w-4" />
              )}
              {isArchived ? "خروج از آرشیو" : "آرشیو"}
            </Button>
            <Button size="sm" variant="ghost" onClick={handleAi} disabled={aiLoading}>
              <Sparkles className="ml-1 h-4 w-4" />
              {aiLoading ? "در حال تولید..." : "پیشنهاد بهبود با AI"}
            </Button>
          </div>
        )}

        {readOnly ? (
          content.trim() ? (
            <div className="min-h-[160px] rounded-xl border bg-muted/20 p-4">
              <MarkdownView content={content} />
            </div>
          ) : !currentFile ? (
            <p className="rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">
              محتوای متنی برای این سند ثبت نشده است.
            </p>
          ) : null
        ) : preview ? (
          <div className="min-h-[260px] rounded-xl border bg-muted/20 p-4">
            {content.trim() ? (
              <MarkdownView content={content} />
            ) : (
              <p className="text-sm text-muted-foreground">
                متن Markdown خالی است؛ برای ویرایش روی «ویرایش متن» کلیک کنید.
              </p>
            )}
          </div>
        ) : (
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={16}
            dir="rtl"
            className="min-h-[280px] font-mono text-sm leading-7"
            placeholder="محتوای سند را به Markdown بنویسید..."
          />
        )}

        {versions.length > 0 && (
          <div className="rounded-xl border p-3">
            <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <History className="h-3.5 w-3.5 text-primary" />
              تاریخچهٔ نسخه‌ها ({faNum(versions.length)})
            </p>
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {versions.map((v) => {
                const authorName =
                  v.createdBy?.displayName || v.createdBy?.name || "";
                return (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setVersionViewMode("diff");
                        setSelectedVersion(v);
                      }}
                      className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-right hover:text-primary"
                    >
                      <span
                        className="rounded bg-card px-1.5 py-0.5 font-mono text-xs font-bold text-foreground border tabular-nums"
                        dir="ltr"
                      >
                        v{v.versionNumber || "1.0"}
                      </span>
                      {v.isCurrent && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-700">
                          جاری
                        </span>
                      )}
                      <span className="truncate font-medium text-foreground">
                        {v.changeSummary ||
                          v.content.slice(0, 60).replace(/\n/g, " ") ||
                          "نسخهٔ ثبت‌شده"}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground tabular-nums">
                      {v.fileAttachment && (
                        <a
                          href={`/api/files/${v.fileAttachment.id}`}
                          download
                          className="inline-flex items-center gap-1 rounded border bg-card px-2 py-0.5 font-medium text-foreground hover:border-primary hover:text-primary"
                        >
                          <Download className="h-3 w-3" />
                          {v.fileAttachment.originalName}
                        </a>
                      )}
                      <span>
                        {formatDateTime(v.createdAt)}
                        {authorName ? ` · ${authorName}` : ""}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>

      {/* دیالوگ ثبت نسخه جدید */}
      {!readOnly && (
        <Dialog open={newVerOpen} onOpenChange={setNewVerOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader className="pl-8">
              <DialogTitle>ثبت نسخه جدید برای «{document.title}»</DialogTitle>
              <DialogDescription>
                نسخه‌های قبلی و فایل‌های آن‌ها بدون تغییر در تاریخچه حفظ می‌شوند.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateVersion} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ver-num">شماره نسخه *</Label>
                  <Input
                    id="ver-num"
                    dir="ltr"
                    value={newVerNumber}
                    onChange={(e) => setNewVerNumber(e.target.value)}
                    placeholder="1.1"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ver-file">فایل جدید (اختیاری)</Label>
                  <Input
                    id="ver-file"
                    type="file"
                    onChange={(e) => setNewVerFile(e.target.files?.[0] ?? null)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ver-summary">خلاصه تغییرات این نسخه *</Label>
                <Input
                  id="ver-summary"
                  value={newVerSummary}
                  onChange={(e) => setNewVerSummary(e.target.value)}
                  placeholder="مثلاً: به‌روزرسانی جدول دسترسی‌ها و افزودن دیاگرام جدید"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ver-content">محتوای متنی نسخه (اختیاری / Markdown)</Label>
                <Textarea
                  id="ver-content"
                  rows={7}
                  dir="rtl"
                  value={newVerContent}
                  onChange={(e) => setNewVerContent(e.target.value)}
                  className="font-mono text-xs leading-6"
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setNewVerOpen(false)}
                >
                  انصراف
                </Button>
                <Button type="submit" disabled={newVerPending}>
                  {newVerPending ? "در حال ثبت..." : "ثبت نسخه جدید"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* AI Suggestion Dialog */}
      {!readOnly && (
        <Dialog open={aiOpen} onOpenChange={setAiOpen}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>پیشنهادهای هوش مصنوعی</DialogTitle>
              <DialogDescription>
                متن زیر فقط پیش‌نویس پیشنهادی است و خودکار ذخیره یا منتشر نمی‌شود.
              </DialogDescription>
            </DialogHeader>
            {aiError && (
              <Alert variant="destructive">
                <AlertDescription>{aiError}</AlertDescription>
              </Alert>
            )}
            {aiLoading ? (
              <div className="rounded-lg bg-muted p-6 text-center text-sm text-muted-foreground">
                در حال دریافت پیشنهاد از Gemini...
              </div>
            ) : (
              <Textarea
                value={aiText}
                onChange={(e) => setAiText(e.target.value)}
                rows={10}
                className="leading-7"
                placeholder="پیشنهادی تولید نشده است."
              />
            )}
            <DialogFooter className="gap-2 sm:justify-start">
              <Button
                type="button"
                size="sm"
                disabled={!aiText.trim()}
                onClick={() => {
                  setContent(aiText);
                  setPreview(false);
                  setAiOpen(false);
                  toast.info(
                    "متن در پیش‌نویس جایگزین شد؛ برای ثبت نهایی «ذخیرهٔ پیش‌نویس» را بزنید."
                  );
                }}
              >
                جایگزینی در پیش‌نویس
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!aiText.trim()}
                onClick={() => {
                  setContent((prev) => `${prev.trimEnd()}\n\n---\n${aiText}`);
                  setPreview(false);
                  setAiOpen(false);
                  toast.info("متن به انتهای پیش‌نویس اضافه شد.");
                }}
              >
                افزودن به متن
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setAiOpen(false)}
              >
                لغو
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Version Diff & Restore Dialog */}
      <Dialog open={!!selectedVersion} onOpenChange={(o) => !o && setSelectedVersion(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              نسخهٔ {selectedVersion?.versionNumber || "1.0"} — مقایسه و بازیابی
            </DialogTitle>
            <DialogDescription>
              {selectedVersion
                ? `ثبت‌شده در ${formatDateTime(selectedVersion.createdAt)}${
                    selectedVersion.createdBy
                      ? ` توسط ${selectedVersion.createdBy.displayName || selectedVersion.createdBy.name}`
                      : ""
                  }${selectedVersion.changeSummary ? ` · ${selectedVersion.changeSummary}` : ""}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={versionViewMode === "diff" ? "default" : "outline"}
                onClick={() => setVersionViewMode("diff")}
              >
                تفاوت با متن فعلی
              </Button>
              <Button
                type="button"
                size="sm"
                variant={versionViewMode === "raw" ? "default" : "outline"}
                onClick={() => setVersionViewMode("raw")}
              >
                متن کامل این نسخه
              </Button>
            </div>
            {selectedVersion?.fileAttachment && (
              <Button asChild size="sm" variant="outline">
                <a href={`/api/files/${selectedVersion.fileAttachment.id}`} download>
                  <Download className="ml-1.5 h-3.5 w-3.5" />
                  دانلود فایل ({selectedVersion.fileAttachment.originalName})
                </a>
              </Button>
            )}
          </div>

          {selectedVersion && versionViewMode === "diff" ? (
            <div className="max-h-[48vh] space-y-1 overflow-y-auto rounded-lg border bg-muted/20 p-3 font-sans text-xs leading-6">
              {diffLines.map((line, idx) => (
                <div
                  key={idx}
                  className={
                    line.kind === "added"
                      ? "rounded-sm border-r-2 border-emerald-500 bg-emerald-50 px-2.5 py-0.5 text-emerald-950"
                      : line.kind === "removed"
                        ? "rounded-sm border-r-2 border-rose-500 bg-rose-50 px-2.5 py-0.5 text-rose-950"
                        : "px-2.5 py-0.5 text-muted-foreground"
                  }
                >
                  <span className="ml-2 inline-block w-3 select-none font-bold" dir="ltr">
                    {line.kind === "added" ? "+" : line.kind === "removed" ? "−" : " "}
                  </span>
                  <span className="whitespace-pre-wrap">{line.text || " "}</span>
                </div>
              ))}
            </div>
          ) : (
            <pre className="max-h-[48vh] overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted/30 p-4 font-mono text-xs leading-6">
              {selectedVersion?.content || "محتوای متنی ندارد."}
            </pre>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            <p className="text-xs text-muted-foreground">
              با بازگردانی، یک نسخهٔ جدید از روی این نسخه ساخته می‌شود و تاریخچهٔ قبلی دست‌نخورده می‌ماند.
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedVersion(null)}
              >
                بستن
              </Button>
              {!readOnly && (
                <Button
                  type="button"
                  size="sm"
                  disabled={restoring}
                  onClick={handleRestoreVersion}
                >
                  <RotateCcw className="ml-1 h-4 w-4" />
                  {restoring ? "در حال بازیابی…" : "بازیابی به‌عنوان پیش‌نویس جدید"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* BDR-15: تأیید انتشار با نمایش نسخه، مخاطب و پیوست قابل مشاهده */}
      <Dialog open={publishConfirmOpen} onOpenChange={setPublishConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>انتشار سند برای کارفرما و ناظران</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-2 text-xs leading-6">
                <p>پیش از انتشار، این موارد را بررسی کنید:</p>
                <ul className="list-inside list-disc space-y-0.5 text-muted-foreground">
                  <li>
                    نسخهٔ منتشرشده: {dirty ? "تغییرات فعلی + نسخهٔ جدید" : `v${document.currentVersionNumber || "1.0"}`}
                  </li>
                  <li>مخاطب: کارفرما (نمای محدود) و ناظران پروژه</li>
                  <li>
                    پیوست قابل مشاهده:{" "}
                    {currentFile
                      ? `${currentFile.originalName} (${humanSize(currentFile.sizeBytes)})`
                      : "بدون فایل پیوست"}
                  </li>
                </ul>
                <p className="font-medium text-foreground">
                  ذخیره‌های بعدی شما پیش‌نویس می‌مانند و تا «انتشار» بعدی برای کارفرما
                  دیده نمی‌شوند؛ لغو انتشار هم بازدید و دانلود بعدی را قطع می‌کند (فایل‌های
                  قبلاً دانلودشده روی دستگاه کارفرما می‌مانند).
                </p>
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPublishConfirmOpen(false)}>
              انصراف
            </Button>
            <Button onClick={handlePublish} disabled={publishing}>
              {publishing ? "در حال انتشار..." : "تأیید و انتشار"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
