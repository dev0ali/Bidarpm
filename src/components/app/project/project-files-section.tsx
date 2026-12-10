import { listProjectFiles } from "@/lib/actions/files";
import { humanSize } from "@/lib/format";

/** تب «فایل‌ها»ی پروژه — آرشیو مرکزی پیوست‌های پروژه (بخش ۳۳ سند). */
export async function ProjectFilesSection({
  projectId,
}: {
  projectId: string;
}) {
  const files = await listProjectFiles(projectId);

  const groups: Record<string, typeof files> = {};
  if (files) {
    for (const f of files) {
      const key = f.extension.match(/^(jpg|jpeg|png|webp|gif)$/)
        ? "تصاویر"
        : f.extension === "pdf"
          ? "PDF"
          : ["doc", "docx", "xls", "xlsx", "ppt", "pptx", "csv"].includes(f.extension)
            ? "فایل‌های Office"
            : ["zip", "rar"].includes(f.extension)
              ? "آرشیو (ZIP/RAR)"
              : "سایر";
      groups[key] = groups[key] ?? [];
      groups[key].push(f);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold">فایل‌های پروژه</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          همهٔ پیوست‌های وظایف، گفت‌وگوها، درخواست‌ها و اسناد این پروژه — دانلود هر فایل فقط برای اعضای مجاز.
        </p>
      </div>
      {!files || files.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          هنوز فایلی در این پروژه بارگذاری نشده است.
        </p>
      ) : (
        Object.entries(groups).map(([group, items]) => (
          <div key={group}>
            <h3 className="mb-2 text-sm font-semibold text-muted-foreground">
              {group} ({items.length})
            </h3>
            <div className="overflow-hidden rounded-xl border bg-card">
              <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th scope="col" className="p-2.5 text-right font-medium">نام فایل</th>
                    <th scope="col" className="p-2.5 text-right font-medium">حجم</th>
                    <th scope="col" className="p-2.5 text-right font-medium">بارگذار</th>
                    <th scope="col" className="p-2.5 text-right font-medium">محل اتصال</th>
                    <th scope="col" className="p-2.5 text-right font-medium">تاریخ</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((f) => (
                    <tr key={f.id} className="border-b last:border-0">
                      <td className="p-2.5">
                        <a href={`/api/files/${f.id}`} className="font-medium hover:text-primary" download>
                          {f.originalName}
                        </a>
                      </td>
                      <td className="p-2.5 text-xs text-muted-foreground">{humanSize(f.sizeBytes)}</td>
                      <td className="p-2.5 text-xs">{f.uploadedByName}</td>
                      <td className="p-2.5 text-xs text-muted-foreground">{f.kind}</td>
                      <td className="p-2.5 text-xs text-muted-foreground">
                        {new Date(f.createdAt).toLocaleDateString("fa-IR")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
