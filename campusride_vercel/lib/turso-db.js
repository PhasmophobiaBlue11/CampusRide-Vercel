// Turso (libSQL HTTP) async adapter matching node:sqlite prepare/exec API for Vercel Serverless
const { createClient } = require('@libsql/client/http');

function createTursoDb() {
  const url = String(process.env.TURSO_DATABASE_URL || '').trim().replace(/^libsql:\/\//i, 'https://');
  const authToken = String(process.env.TURSO_AUTH_TOKEN || '').trim();
  if (!url) {
    throw new Error('TURSO_DATABASE_URL is missing in Vercel Environment Variables.');
  }
  const client = createClient({ url, authToken });

  const cleanArgs = (args) => args.map(v => (v === undefined ? null : v));

  return {
    async exec(sql) {
      const s = String(sql || '').replace(/--[^\n]*/g, '').trim();
      if (!s) return;
      const stmts = s
        .split(';')
        .map(x => x.trim())
        .filter(x => x && !/^(PRAGMA|REINDEX|BEGIN|COMMIT|ROLLBACK)\b/i.test(x));
      for (const stmt of stmts) {
        await client.execute(stmt);
      }
    },
    prepare(sql) {
      const q = String(sql || '').trim();
      return {
        async get(...args) {
          if (/^PRAGMA\b/i.test(q)) return { quick_check: 'ok' };
          const res = await client.execute({ sql: q, args: cleanArgs(args) });
          return res.rows && res.rows[0] ? { ...res.rows[0] } : undefined;
        },
        async all(...args) {
          if (/^PRAGMA\b/i.test(q)) return [];
          const res = await client.execute({ sql: q, args: cleanArgs(args) });
          return (res.rows || []).map(r => ({ ...r }));
        },
        async run(...args) {
          if (/^PRAGMA\b/i.test(q)) return { changes: 0, lastInsertRowid: 0 };
          const res = await client.execute({ sql: q, args: cleanArgs(args) });
          return {
            changes: Number(res.rowsAffected || 0),
            lastInsertRowid: res.lastInsertRowid ? Number(res.lastInsertRowid) : 0
          };
        }
      };
    },
    close() {}
  };
}

module.exports = { createTursoDb };
