"use client";

import ReactMarkdown from "react-markdown";

export function MarkdownView({ content }: { content: string }) {
  return (
    <div className="prose prose-sm max-w-none text-foreground prose-headings:font-semibold prose-headings:text-foreground prose-strong:text-foreground prose-a:text-primary">
      <ReactMarkdown>{content || "_محتوایی ثبت نشده است._"}</ReactMarkdown>
    </div>
  );
}
