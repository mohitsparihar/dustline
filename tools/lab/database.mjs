// A throwaway Postgres for tests, holding server/supabase.sql, behind a small stand-in for Supabase's web interface. It lives in
// a temporary folder, listens only on a socket there, and is removed afterwards. Returns null where Postgres is not installed.
import { execFile, execFileSync, spawnSync } from 'node:child_process'; import { mkdtempSync, rmSync } from 'node:fs'; import { createServer } from 'node:http'; import { fileURLToPath } from 'node:url';
const SQL = fileURLToPath(new URL('../../server/supabase.sql', import.meta.url)), quote = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : `'${(typeof v === 'object' ? JSON.stringify(v) : String(v)).replaceAll("'", "''")}'`);
export async function startDatabase() {
  if (['initdb', 'pg_ctl', 'psql'].some((c) => spawnSync(c, ['--version']).error)) return null;
  const dir = mkdtempSync('/tmp/dustline-'), env = { ...process.env, LC_ALL: 'C', PGHOST: dir, PGUSER: 'postgres', PGDATABASE: 'postgres' }, sh = (c, a) => execFileSync(c, a, { env, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  const FLAGS = ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1']; let s;
  const stop = () => { if (s) { s.close(); s.closeAllConnections(); } spawnSync('pg_ctl', ['-D', dir + '/d', '-m', 'immediate', 'stop'], { env }); rmSync(dir, { recursive: true, force: true }); };
  try {
    sh('initdb', ['-D', dir + '/d', '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--no-sync']); sh('pg_ctl', ['-D', dir + '/d', '-w', '-l', dir + '/log', '-o', `-c listen_addresses='' -k ${dir} -F`, 'start']);
    const sql = (q, role) => sh('psql', [...FLAGS, ...(role ? ['-c', `set role ${role}`] : []), '-c', q]).trim(), setup = () => sh('psql', [...FLAGS, '-1', '-f', SQL]);
    sql('create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role'); setup();
    s = createServer((q, a) => { let t = ''; q.on('data', (d) => (t += d)); q.on('end', () => { const f = q.url.match(/^\/rest\/v1\/rpc\/(dustline_[a-z]+)$/), args = Object.entries(JSON.parse(t)); if (!f || q.method !== 'POST' || !q.headers.apikey || args.some(([k]) => !/^p_[a-z]+$/.test(k))) { a.writeHead(404); return a.end(); }
      execFile('psql', [...FLAGS, '-c', 'set role service_role', '-c', `select coalesce(public.${f[1]}(${args.map(([k, v]) => `${k} => ${quote(v)}`).join(', ')}), 'null')`], { env, maxBuffer: 1e8 }, (e, out, err) => { a.writeHead(e ? 400 : 200); a.end(e ? err : out); }); }); });
    await new Promise((r) => s.listen(0, '127.0.0.1', r)); return { url: `http://127.0.0.1:${s.address().port}`, sql, setup, stop, dump: () => sh('pg_dump', ['--data-only', '--inserts', '-n', 'dustline']) };
  } catch (e) { stop(); throw new Error(`test database: ${e.stderr || e.message}`); }
}
