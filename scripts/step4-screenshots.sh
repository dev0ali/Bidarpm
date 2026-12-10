#!/bin/bash
# اسکرین‌شات «بعد» برای بستهٔ 1.6.9.4 — docs/ux-baseline-1.6.9/step4/
set -e
cd /home/z/my-project
BASE="http://127.0.0.1:3000"
OUT="docs/ux-baseline-1.6.9/step4"
mkdir -p "$OUT"
PROJECT_ID="cmx7fpjqy0003oxlsuoxrgnpf"  # فروشگاه آنلاین (BDR-1001)

agent-browser open "$BASE/login" >/dev/null
agent-browser set viewport 1366 900 >/dev/null
agent-browser fill "#email" "dev@example.com" >/dev/null
agent-browser fill "#password" "$QA_DEV_PASSWORD" >/dev/null
agent-browser click "button[type=submit]" >/dev/null
sleep 3

shot() { agent-browser screenshot --full --output "$OUT/$1" >/dev/null 2>&1 || agent-browser screenshot -f -- "$OUT/$1" >/dev/null 2>&1; echo "saved $1"; }

agent-browser open "$BASE/dashboard" >/dev/null; sleep 2; shot dashboard-1366.png
agent-browser open "$BASE/projects/$PROJECT_ID?tab=tasks" >/dev/null; sleep 3; shot board-1366.png
agent-browser open "$BASE/tasks" >/dev/null; sleep 2; shot tasks-1366.png
agent-browser open "$BASE/projects/$PROJECT_ID" >/dev/null; sleep 2; shot project-header-1366.png
agent-browser open "$BASE/calendar" >/dev/null; sleep 2; shot calendar-1366.png
agent-browser open "$BASE/projects" >/dev/null; sleep 2; shot projects-1366.png
agent-browser set viewport 390 844 >/dev/null
agent-browser open "$BASE/projects/$PROJECT_ID?tab=tasks" >/dev/null; sleep 3; shot board-390.png
agent-browser open "$BASE/dashboard" >/dev/null; sleep 2; shot dashboard-390.png
agent-browser close >/dev/null 2>&1 || true

ls -la "$OUT"
