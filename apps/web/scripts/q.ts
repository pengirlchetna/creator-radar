import { createClient } from "@libsql/client";
const c = createClient({ url: process.env.DATABASE_URL!, authToken: process.env.DATABASE_AUTH_TOKEN });
const t = await c.execute("select note from runs where kind='debug' order by id desc limit 2");
for (const r of t.rows) console.log(String(r.note).slice(0, 1200));
const u = await c.execute("select count(*) n from user"); console.log("users", u.rows[0].n);
