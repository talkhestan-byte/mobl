#!/usr/bin/env python3
"""Saya Mobl local application server: SQLite + first-admin setup + sessions."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse
from http.cookies import SimpleCookie
import json, sqlite3, os, threading, secrets, hashlib, hmac, time, webbrowser, base64, tempfile, shutil, sys, traceback, logging

ROOT=os.path.dirname(sys.executable) if getattr(sys,"frozen",False) else os.path.dirname(os.path.abspath(__file__))
DATA_ROOT=os.path.join(os.environ.get("LOCALAPPDATA",ROOT),"SayaMobl")
os.makedirs(DATA_ROOT,exist_ok=True)
logging.basicConfig(filename=os.path.join(DATA_ROOT,"startup.log"),level=logging.INFO,format="%(asctime)s %(levelname)s %(message)s",encoding="utf-8")
DB=os.path.join(DATA_ROOT,"saya_mobl.sqlite3")
LOCK=threading.RLock()
SESSIONS={}
ATTEMPTS={}
SESSION_TTL=8*60*60
TABLES={
 "customers":{"name":"TEXT NOT NULL","phone":"TEXT","address":"TEXT","notes":"TEXT","balance":"REAL NOT NULL DEFAULT 0"},
 "inventory":{"name":"TEXT NOT NULL","category":"TEXT","qty":"REAL NOT NULL DEFAULT 0","unit":"TEXT","min_qty":"REAL NOT NULL DEFAULT 0","unit_price":"REAL NOT NULL DEFAULT 0"},
 "production":{"title":"TEXT NOT NULL","customer":"TEXT","qty":"REAL NOT NULL DEFAULT 1","stage":"TEXT","due":"TEXT","notes":"TEXT","materials":"TEXT"},
 "sales":{"customer":"TEXT","title":"TEXT","amount":"REAL NOT NULL DEFAULT 0","date":"TEXT"},
 "transactions":{"customer":"TEXT","kind":"TEXT","amount":"REAL NOT NULL DEFAULT 0","date":"TEXT","description":"TEXT"},
 "expenses":{"title":"TEXT","category":"TEXT","amount":"REAL NOT NULL DEFAULT 0","date":"TEXT","description":"TEXT"}
}
def connect():
 c=sqlite3.connect(DB); c.row_factory=sqlite3.Row
 c.execute("PRAGMA foreign_keys=ON")
 for t,cols in TABLES.items():
  c.execute("CREATE TABLE IF NOT EXISTS %s (id INTEGER PRIMARY KEY AUTOINCREMENT, %s)"%(t,", ".join('"%s" %s'%(k,v) for k,v in cols.items())))
 try: c.execute("ALTER TABLE production ADD COLUMN materials TEXT")
 except sqlite3.OperationalError: pass
 c.execute("CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, salt TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin', created_at TEXT DEFAULT CURRENT_TIMESTAMP)")
 c.commit(); return c
def pw_hash(password,salt):
 return hashlib.pbkdf2_hmac("sha256",password.encode("utf-8"),salt.encode("utf-8"),310000).hex()
def user_count():
 with connect() as c: return c.execute("SELECT COUNT(*) FROM users").fetchone()[0]
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header("Cache-Control","no-store")
  self.send_header("X-Content-Type-Options","nosniff")
  self.send_header("Referrer-Policy","same-origin")
  super().end_headers()
 def send_json(self,status,obj,extra=None):
  raw=json.dumps(obj,ensure_ascii=False).encode()
  self.send_response(status); self.send_header("Content-Type","application/json; charset=utf-8")
  self.send_header("Content-Length",str(len(raw)))
  for k,v in (extra or {}).items(): self.send_header(k,v)
  self.end_headers(); self.wfile.write(raw)
 def body(self):
  n=int(self.headers.get("Content-Length","0"))
  if n>100_000_000: raise ValueError("فایل ارسالی بیش از حد بزرگ است")
  return json.loads(self.rfile.read(n) or b"{}")
 def session(self):
  jar=SimpleCookie()
  try: jar.load(self.headers.get("Cookie",""))
  except Exception: return None
  morsel=jar.get("saya_session")
  if not morsel: return None
  token=morsel.value; record=SESSIONS.get(token)
  if not record or record["expires"]<time.time():
   SESSIONS.pop(token,None); return None
  record["expires"]=time.time()+SESSION_TTL
  return record
 def require_auth(self):
  s=self.session()
  if not s: self.send_json(401,{"error":"برای ادامه وارد حساب کاربری شوید","auth":False}); return None
  return s
 def do_GET(self):
  path=urlparse(self.path).path
  if path=="/api/health": return self.send_json(200,{"ok":True,"database":"sqlite","setup_required":user_count()==0})
  if path=="/api/auth/status": return self.send_json(200,{"setup_required":user_count()==0,"authenticated":bool(self.session())})
  if path=="/api/auth/me":
   s=self.session()
   return self.send_json(200,{"authenticated":bool(s),"user":({"username":s["username"]} if s else None),"setup_required":False})
  if path=="/api/backup":
   if not self.require_auth(): return
   with LOCK:
    src=sqlite3.connect(DB)
    tmp=tempfile.NamedTemporaryFile(delete=False,suffix=".sqlite3")
    tmp.close()
    dst=sqlite3.connect(tmp.name)
    src.backup(dst)
    dst.close(); src.close()
    with open(tmp.name,"rb") as backup_file: data=backup_file.read()
    os.unlink(tmp.name)
   self.send_response(200)
   self.send_header("Content-Type","application/vnd.sqlite3")
   self.send_header("Content-Disposition",'attachment; filename="saya_mobl_backup.sqlite3"')
   self.send_header("Content-Length",str(len(data)))
   self.end_headers(); self.wfile.write(data); return
  if path=="/api/data":
   if not self.require_auth(): return
   with LOCK,connect() as c: result={t:[dict(r) for r in c.execute("SELECT * FROM "+t+" ORDER BY id DESC")] for t in TABLES}
   return self.send_json(200,result)
  return super().do_GET()
 def do_POST(self):
  path=urlparse(self.path).path
  try: obj=self.body()
  except Exception as e: return self.send_json(400,{"error":str(e)})
  if path=="/api/restore":
   if not self.require_auth(): return
   try:
    raw=base64.b64decode(obj.get("backup",""),validate=True)
    if not raw or len(raw)>80_000_000: raise ValueError("فایل پشتیبان معتبر یا در محدوده اندازه نیست")
    fd,tmp=tempfile.mkstemp(suffix=".sqlite3"); os.close(fd)
    with open(tmp,"wb") as target: target.write(raw)
    check=sqlite3.connect(tmp)
    valid=check.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
    has_tables=check.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='customers'").fetchone()
    check.close()
    if not valid or not has_tables: raise ValueError("ساختار فایل پشتیبان سایا مبل معتبر نیست")
    with LOCK:
     os.replace(tmp,DB)
    return self.send_json(200,{"ok":True,"message":"بازیابی انجام شد؛ صفحه را دوباره بارگذاری کنید"})
   except Exception as e:
    try: os.unlink(tmp)
    except Exception: pass
    return self.send_json(400,{"error":str(e)})
  if path=="/api/auth/setup":
   if user_count()!=0: return self.send_json(409,{"error":"حساب مدیر قبلاً ساخته شده است"})
   username=str(obj.get("username","")).strip()
   password=str(obj.get("password",""))
   if len(username)<3 or len(password)<12: return self.send_json(400,{"error":"نام کاربری حداقل ۳ و رمز عبور حداقل ۱۲ نویسه باشد"})
   salt=secrets.token_hex(16)
   with LOCK,connect() as c: c.execute("INSERT INTO users(username,password_hash,salt,role) VALUES(?,?,?,'admin')",(username,pw_hash(password,salt),salt))
   return self.login_user(username)
  if path=="/api/auth/login":
   ip=self.client_address[0]; now=time.time()
   attempts=[t for t in ATTEMPTS.get(ip,[]) if now-t<600]; ATTEMPTS[ip]=attempts
   if len(attempts)>=10: return self.send_json(429,{"error":"تعداد تلاش زیاد است؛ ۱۰ دقیقه دیگر دوباره تلاش کنید"})
   username=str(obj.get("username","")).strip(); password=str(obj.get("password",""))
   with LOCK,connect() as c: row=c.execute("SELECT * FROM users WHERE username=?",(username,)).fetchone()
   if not row or not hmac.compare_digest(pw_hash(password,row["salt"]),row["password_hash"]):
    attempts.append(now); ATTEMPTS[ip]=attempts
    return self.send_json(401,{"error":"نام کاربری یا رمز عبور اشتباه است"})
   ATTEMPTS.pop(ip,None); return self.login_user(username)
  if path=="/api/auth/logout":
   s=self.session()
   if s:
    token=SimpleCookie(self.headers.get("Cookie","")).get("saya_session")
    if token: SESSIONS.pop(token.value,None)
   return self.send_json(200,{"ok":True},{"Set-Cookie":"saya_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"})
  if not self.require_auth(): return
  table=path.removeprefix("/api/")
  if table not in TABLES: return self.send_json(404,{"error":"بخش پیدا نشد"})
  try:
   values={k:obj[k] for k in TABLES[table] if k in obj}
   if not values: return self.send_json(400,{"error":"اطلاعاتی برای ثبت ارسال نشده است"})
   with LOCK,connect() as c:
    c.execute("BEGIN IMMEDIATE")
    if table=="production" and values.get("materials"):
     for line in str(values["materials"]).splitlines():
      if not line.strip(): continue
      parts=line.replace(",",":").split(":")
      if len(parts)!=2: raise ValueError("مصرف مواد را به شکل شناسه کالا: مقدار در هر خط وارد کنید")
      iid=int(parts[0].strip()); qty=float(parts[1].strip())
      if qty<=0: raise ValueError("مقدار مصرف باید بیشتر از صفر باشد")
      stock=c.execute("SELECT qty,name FROM inventory WHERE id=?",(iid,)).fetchone()
      if not stock: raise ValueError("کالای انبار با شناسه "+str(iid)+" پیدا نشد")
      if float(stock["qty"])<qty: raise ValueError("موجودی "+stock["name"]+" کافی نیست")
      c.execute("UPDATE inventory SET qty=qty-? WHERE id=?",(qty,iid))
    cols=list(values)
    cur=c.execute("INSERT INTO "+table+" ("+",".join('"'+k+'"' for k in cols)+") VALUES ("+",".join("?" for _ in cols)+")",[values[k] for k in cols])
    row=dict(c.execute("SELECT * FROM "+table+" WHERE id=?",(cur.lastrowid,)).fetchone())
    c.commit()
   return self.send_json(201,row)
  except Exception as e: return self.send_json(400,{"error":str(e)})
 def login_user(self,username,role="admin"):
  token=secrets.token_urlsafe(32); SESSIONS[token]={"username":username,"role":role,"expires":time.time()+SESSION_TTL}
  return self.send_json(200,{"authenticated":True,"user":{"username":username,"role":role}},
   {"Set-Cookie":"saya_session="+token+"; HttpOnly; SameSite=Strict; Path=/; Max-Age="+str(SESSION_TTL)})
 def do_PUT(self):
  if not self.require_auth(): return
  parts=urlparse(self.path).path.strip("/").split("/")
  if len(parts)!=3 or parts[0]!="api" or parts[1] not in TABLES: return self.send_json(404,{"error":"مسیر پیدا نشد"})
  try:
   ident=int(parts[2]); obj=self.body(); table=parts[1]
   values={k:obj[k] for k in TABLES[table] if k in obj}
   if not values: return self.send_json(400,{"error":"اطلاعاتی برای ویرایش ارسال نشده است"})
   with LOCK,connect() as c:
    c.execute("BEGIN IMMEDIATE")
    if table=="production" and "materials" in values:
     old=c.execute("SELECT materials FROM production WHERE id=?",(ident,)).fetchone()
     if old and old["materials"]:
      for line in old["materials"].splitlines():
       if line.strip():
        iid,qty=line.replace(",",":").split(":")
        c.execute("UPDATE inventory SET qty=qty+? WHERE id=?",(float(qty),int(iid)))
     for line in str(values["materials"]).splitlines():
      if line.strip():
       iid,qty=line.replace(",",":").split(":"); iid=int(iid); qty=float(qty)
       stock=c.execute("SELECT qty,name FROM inventory WHERE id=?",(iid,)).fetchone()
       if qty<=0 or not stock or float(stock["qty"])<qty: raise ValueError("موجودی کالای انتخاب‌شده کافی نیست یا شناسه نامعتبر است")
       c.execute("UPDATE inventory SET qty=qty-? WHERE id=?",(qty,iid))
    c.execute("UPDATE "+table+" SET "+",".join('"'+k+'"=?' for k in values)+" WHERE id=?",list(values.values())+[ident])
    row=c.execute("SELECT * FROM "+table+" WHERE id=?",(ident,)).fetchone()
    if not row: return self.send_json(404,{"error":"رکورد پیدا نشد"})
    c.commit()
   return self.send_json(200,dict(row))
  except Exception as e: return self.send_json(400,{"error":str(e)})
 def do_DELETE(self):
  if not self.require_auth(): return
  parts=urlparse(self.path).path.strip("/").split("/")
  if len(parts)!=3 or parts[0]!="api" or parts[1] not in TABLES: return self.send_json(404,{"error":"مسیر پیدا نشد"})
  try:
   ident=int(parts[2])
   with LOCK,connect() as c:
    c.execute("BEGIN IMMEDIATE")
    if parts[1]=="production":
     old=c.execute("SELECT materials FROM production WHERE id=?",(ident,)).fetchone()
     if old and old["materials"]:
      for line in old["materials"].splitlines():
       if line.strip():
        iid,qty=line.replace(",",":").split(":")
        c.execute("UPDATE inventory SET qty=qty+? WHERE id=?",(float(qty),int(iid)))
    c.execute("DELETE FROM "+parts[1]+" WHERE id=?",(ident,))
    c.commit()
   return self.send_json(200,{"ok":True})
  except Exception as e: return self.send_json(400,{"error":str(e)})
 def log_message(self,fmt,*args): print("%s - %s"%(self.address_string(),fmt%args))
if __name__=="__main__":
 try:
  os.chdir(ROOT)
  logging.info("Starting Saya Mobl; root=%s data=%s",ROOT,DATA_ROOT)
  with connect(): pass
  salt=secrets.token_hex(16)
  with LOCK,connect() as c:
   c.execute("INSERT INTO users(username,password_hash,salt,role) VALUES('admin',?,?,'admin') ON CONFLICT(username) DO UPDATE SET password_hash=excluded.password_hash,salt=excluded.salt,role='admin'",(pw_hash("1234",salt),salt))
  httpd=ThreadingHTTPServer(("127.0.0.1",8000),Handler)
  httpd.daemon_threads=True
  url="http://127.0.0.1:8000"
  logging.info("HTTP server listening at %s",url)
  print("Saya Mobl is running: "+url,flush=True)
  try: webbrowser.open(url)
  except Exception: logging.exception("Could not open browser automatically")
  httpd.serve_forever()
 except Exception:
  logging.exception("Fatal startup error")
  traceback.print_exc()
  raise
