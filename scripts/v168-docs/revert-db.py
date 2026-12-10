# بازگردانی داده‌های موقتی دمو پس از اسکرین‌شات‌ها
# (SUPPORT_CONTACT نگه داشته می‌شود — پیکربندی دائمی دموی BDR-01)
import sqlite3

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(DB)
cur = con.cursor()

cur.execute("UPDATE ProjectEvent SET eventTime=NULL WHERE id='cmx7lmrnz000hnqcx30n1s48q'")
cur.execute("UPDATE ProjectMember SET role='EXECUTOR' WHERE id='cmxbri7sv002snnr6ip0q7d0h'")
con.commit()

print("eventTime:", cur.execute("SELECT eventTime FROM ProjectEvent WHERE id='cmx7lmrnz000hnqcx30n1s48q'").fetchone())
print("elham role:", cur.execute("SELECT role FROM ProjectMember WHERE id='cmxbri7sv002snnr6ip0q7d0h'").fetchone())
print("SUPPORT_CONTACT (kept):", cur.execute("SELECT value FROM AppSetting WHERE key='SUPPORT_CONTACT'").fetchone())
con.close()
print("revert done")
