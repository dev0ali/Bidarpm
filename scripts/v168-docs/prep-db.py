# آماده‌سازی موقت داده‌های دمو برای اسکرین‌شات‌های سندهای ۱.۶.۸
# - SUPPORT_CONTACT: تنظیم می‌ماند (پیکربندی مدیر، بخشی از دموی BDR-01)
# - eventTime و نقش PENDING: موقتی‌اند و پس از اسکرین‌شات بازگردانی می‌شوند
import sqlite3, sys

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(DB)
cur = con.cursor()

# 1) کانال پشتیبانی سازمان (BDR-01) — پیکربندی دائمی دمو
cur.execute(
    "INSERT INTO AppSetting (key, value, updatedAt) VALUES ('SUPPORT_CONTACT', 'support@bidar.example', strftime('%s','now')*1000) "
    "ON CONFLICT(key) DO UPDATE SET value=excluded.value"
)

# 2) ساعت برای رویداد زمان‌دار (BDR-18) — موقت
cur.execute(
    "UPDATE ProjectEvent SET eventTime='10:30' WHERE id='cmx7lmrnz000hnqcx30n1s48q'"
)

# 3) عضویت الهام در کمپین مارکتینگ به PENDING (BDR-03) — موقت
cur.execute(
    "UPDATE ProjectMember SET role='PENDING' WHERE id='cmxbri7sv002snnr6ip0q7d0h'"
)

con.commit()
print("SUPPORT_CONTACT:", cur.execute("SELECT value FROM AppSetting WHERE key='SUPPORT_CONTACT'").fetchone())
print("eventTime:", cur.execute("SELECT eventTime FROM ProjectEvent WHERE id='cmx7lmrnz000hnqcx30n1s48q'").fetchone())
print("elham role:", cur.execute("SELECT role FROM ProjectMember WHERE id='cmxbri7sv002snnr6ip0q7d0h'").fetchone())
con.close()
print("prep done")
