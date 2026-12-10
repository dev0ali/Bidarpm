export function isNonProductionDeployment(): boolean {
  return process.env.NODE_ENV !== "production";
}

export function getEnvironmentNoticeLabel(): string {
  return process.env.NODE_ENV === "production" ? "محیط عملیاتی" : "محیط توسعه و آزمایش";
}
