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
      const s = String(sql || '').trim();
      if (!s) return;
      // Skip local-file SQLite PRAGMAs and manual BEGIN/COMMIT/ROLLBACK inside serverless HTTP mode
      if (/^(PRAGMA|REINDEX|BEGIN|COMMIT|ROLLBACK)\b/i.test(s)) return;
      const stmts = s
        .split(/;\s*\n/)
        .map(x => x.trim())
        .filter(x => x && !/^(PRAGMA|REINDEX|BEGIN|COMMIT|ROLLBACK)\b/i.test(x));
      if (stmts.length === 0) return;
      if (stmts.length === 1) {
        await client.execute(stmts[0]);
      } else {
        await client.batch(stmts.map(sqlItem => ({ sql: sqlItem })), 'write');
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
