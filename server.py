#!/usr/bin/env python3
"""Local SQLite API for Saya Mobl workshop dashboard."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse
import json, sqlite3, os, threading

ROOT = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(ROOT, "saya_mobl.sqlite3")
LOCK = threading.Lock()
TABLES = {
    "customers": {"name":"TEXT NOT NULL", "phone":"TEXT", "address":"TEXT", "notes":"TEXT", "balance":"REAL NOT NULL DEFAULT 0"},
    "inventory": {"name":"TEXT NOT NULL", "category":"TEXT", "qty":"REAL NOT NULL DEFAULT 0", "unit":"TEXT", "min_qty":"REAL NOT NULL DEFAULT 0", "unit_price":"REAL NOT NULL DEFAULT 0"},
    "production": {"title":"TEXT NOT NULL", "customer":"TEXT", "qty":"REAL NOT NULL DEFAULT 1", "stage":"TEXT", "due":"TEXT", "notes":"TEXT"},
    "sales": {"customer":"TEXT", "title":"TEXT", "amount":"REAL NOT NULL DEFAULT 0", "date":"TEXT"},
    "transactions": {"customer":"TEXT", "kind":"TEXT", "amount":"REAL NOT NULL DEFAULT 0", "date":"TEXT", "description":"TEXT"},
    "expenses": {"title":"TEXT", "category":"TEXT", "amount":"REAL NOT NULL DEFAULT 0", "date":"TEXT", "description":"TEXT"}
}
def connect():
    c=sqlite3.connect(DB); c.row_factory=sqlite3.Row
    for table, cols in TABLES.items():
        c.execute("CREATE TABLE IF NOT EXISTS %s (id INTEGER PRIMARY KEY AUTOINCREMENT, %s)" %
                  (table, ", ".join('"%s" %s' % (k,v) for k,v in cols.items())))
    c.commit()
    return c

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        super().end_headers()
    def send_json(self, status, obj):
        raw=json.dumps(obj,ensure_ascii=False).encode()
        self.send_response(status); self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Content-Length",str(len(raw))); self.end_headers(); self.wfile.write(raw)
    def body(self):
        n=int(self.headers.get("Content-Length","0"))
        if n>1_000_000: raise ValueError("درخواست بیش از حد بزرگ است")
        return json.loads(self.rfile.read(n) or b"{}")
    def do_GET(self):
        path=urlparse(self.path).path
        if path=="/api/health":
            return self.send_json(200,{"ok":True,"database":"sqlite"})
        if path=="/api/data":
            with LOCK, connect() as c:
                result={t:[dict(r) for r in c.execute("SELECT * FROM "+t+" ORDER BY id DESC")] for t in TABLES}
            return self.send_json(200,result)
        return super().do_GET()
    def do_POST(self):
        table=urlparse(self.path).path.removeprefix("/api/")
        if table not in TABLES: return self.send_json(404,{"error":"بخش پیدا نشد"})
        try:
            obj=self.body()
            allowed=TABLES[table].keys()
            values={k:obj[k] for k in allowed if k in obj}
            if not values: return self.send_json(400,{"error":"اطلاعاتی برای ثبت ارسال نشده است"})
            cols=list(values)
            with LOCK, connect() as c:
                cur=c.execute("INSERT INTO "+table+" ("+",".join('"'+k+'"' for k in cols)+") VALUES ("+",".join("?" for _ in cols)+")",[values[k] for k in cols])
                row=dict(c.execute("SELECT * FROM "+table+" WHERE id=?",(cur.lastrowid,)).fetchone())
            return self.send_json(201,row)
        except Exception as e: return self.send_json(400,{"error":str(e)})
    def do_DELETE(self):
        path=urlparse(self.path).path.strip("/").split("/")
        if len(path)!=3 or path[0]!="api" or path[1] not in TABLES:
            return self.send_json(404,{"error":"مسیر پیدا نشد"})
        try:
            ident=int(path[2])
            with LOCK, connect() as c: c.execute("DELETE FROM "+path[1]+" WHERE id=?",(ident,))
            return self.send_json(200,{"ok":True})
        except Exception as e: return self.send_json(400,{"error":str(e)})
    def log_message(self, fmt, *args):
        print("%s - %s" % (self.address_string(), fmt%args))

if __name__=="__main__":
    with connect(): pass
    print("Saya Mobl running at http://127.0.0.1:8000")
    ThreadingHTTPServer(("0.0.0.0",8000),Handler).serve_forever()
