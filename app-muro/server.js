// Muro Polaroid. Las subidas del nodo principal se confirman después de replicarse.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const sharp = require('sharp');
const { execFileSync } = require('child_process');
const SYNC_TOKEN = process.env.SYNC_TOKEN || '';
const REPLICA_URL = (process.env.REPLICA_URL || '').replace(/\/$/, '');
const REPLICA_NODE = process.env.REPLICA_NODE || '';
const REQUIRE_REPLICA = process.env.REQUIRE_REPLICA === 'true';
const MAX_SYNC_BYTES = 100 * 1024 * 1024;
const HA_STATE_DIR = process.env.HA_STATE_DIR || '/run/muro-ha';
const ACTIVE_FILE = process.env.ACTIVE_FILE || path.join(HA_STATE_DIR, 'active');
const MAINTENANCE_FILE = process.env.MAINTENANCE_FILE || path.join(HA_STATE_DIR, 'maintenance');

const PORT = process.env.PORT || 3000;
const NODO = process.env.NODO || os.hostname();
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'datos'));
const UPLOADS = path.join(DATA_DIR, 'uploads');
const JSON_FILE = path.join(DATA_DIR, 'datos.json');
const PUBLIC = path.join(__dirname, 'public');
const MAX_BYTES = 8 * 1024 * 1024;

fs.mkdirSync(UPLOADS, { recursive: true });
fs.mkdirSync(HA_STATE_DIR, { recursive: true });
function estaActivo() { return fs.existsSync(ACTIVE_FILE); }
function enMantenimiento() { return fs.existsSync(MAINTENANCE_FILE); }

function leer() {
  try { return JSON.parse(fs.readFileSync(JSON_FILE, 'utf8')); } catch (e) { return []; }
}
function syncDirectorio(dir) {
  const fd = fs.openSync(dir, 'r');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function escribirDurable(ruta, contenido, modo = 0o644) {
  const temporal = `${ruta}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const fd = fs.openSync(temporal, 'wx', modo);
  try {
    fs.writeFileSync(fd, contenido);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temporal, ruta);
  syncDirectorio(path.dirname(ruta));
}
// Escritura atómica: archivo temporal + rename, así rsync nunca copia un JSON a medias.
function guardar(fotos) {
  escribirDurable(JSON_FILE, JSON.stringify(fotos, null, 2), 0o600);
}

function autorizadoSync(req) {
  if (!SYNC_TOKEN) return false;
  const recibido = Buffer.from(String(req.headers.authorization || ''), 'utf8');
  const esperado = Buffer.from(`Bearer ${SYNC_TOKEN}`, 'utf8');
  return recibido.length === esperado.length && crypto.timingSafeEqual(recibido, esperado);
}

let colaEscrituras = Promise.resolve();
function serializarEscritura(fn) {
  const siguiente = colaEscrituras.then(fn, fn);
  colaEscrituras = siguiente.catch(() => {});
  return siguiente;
}

function hashSnapshot() {
  const hash = crypto.createHash('sha256');
  hash.update('datos.json\0');
  hash.update(fs.existsSync(JSON_FILE) ? fs.readFileSync(JSON_FILE) : Buffer.from('[]'));
  for (const nombre of fs.readdirSync(UPLOADS).sort()) {
    const archivo = path.join(UPLOADS, nombre);
    if (!fs.statSync(archivo).isFile()) continue;
    hash.update(`\0uploads/${nombre}\0`);
    hash.update(fs.readFileSync(archivo));
  }
  return hash.digest('hex');
}

function crearSnapshotTar() {
  const tmpTar = path.join(os.tmpdir(), `muro-sync-${process.pid}-${crypto.randomBytes(6).toString('hex')}.tar.gz`);
  try {
    const items = ['uploads'];
    if (fs.existsSync(JSON_FILE)) items.push('datos.json');
    execFileSync('tar', ['-czf', tmpTar, '-C', DATA_DIR, ...items]);
    return fs.readFileSync(tmpTar);
  } finally {
    try { fs.unlinkSync(tmpTar); } catch (_) {}
  }
}

async function replicarSnapshot() {
  if (!REQUIRE_REPLICA) return;
  if (!SYNC_TOKEN || !REPLICA_URL || !REPLICA_NODE) throw new Error('replica no configurada');
  const esperado = hashSnapshot();
  const paquete = crearSnapshotTar();
  const respuesta = await fetch(`${REPLICA_URL}/api/sync/import`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${SYNC_TOKEN}`, 'Content-Type': 'application/gzip' },
    body: paquete,
    signal: AbortSignal.timeout(15000)
  });
  if (!respuesta.ok) throw new Error(`replica respondió HTTP ${respuesta.status}`);
  const resultado = await respuesta.json();
  if (resultado.ok !== true || resultado.nodo !== REPLICA_NODE || resultado.snapshotHash !== esperado) {
    throw new Error('la réplica no confirmó el mismo snapshot');
  }
}

function aplicarSnapshotTar(tmpTar) {
  const entradas = execFileSync('tar', ['-tzf', tmpTar], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
  if (entradas.some((x) => {
    const nombre = x.replace(/^\.\//, '').replace(/\/$/, '');
    return nombre !== 'uploads' && nombre !== 'datos.json' && !/^uploads\/[a-f0-9]+\.jpg$/.test(nombre);
  })) throw new Error('el archivo de sincronización contiene rutas no permitidas');

  const staging = `${tmpTar}.dir`;
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  try {
    execFileSync('tar', ['-xzf', tmpTar, '-C', staging]);
    const jsonEntrante = path.join(staging, 'datos.json');
    const fotos = fs.existsSync(jsonEntrante) ? JSON.parse(fs.readFileSync(jsonEntrante, 'utf8')) : [];
    if (!Array.isArray(fotos)) throw new Error('datos.json no contiene una lista');
    const uploadsEntrantes = path.join(staging, 'uploads');
    if (!fs.existsSync(uploadsEntrantes)) fs.mkdirSync(uploadsEntrantes, { recursive: true });
    const archivos = fs.readdirSync(uploadsEntrantes);
    if (archivos.some((x) => !/^[a-f0-9]+\.jpg$/.test(x))) throw new Error('nombre de imagen no permitido');
    const disponibles = new Set(archivos);
    for (const foto of fotos) {
      if (!foto || typeof foto.file !== 'string' || path.basename(foto.file) !== foto.file || !disponibles.has(foto.file)) {
        throw new Error('datos.json hace referencia a una imagen ausente');
      }
    }

    fs.mkdirSync(UPLOADS, { recursive: true });
    for (const nombre of archivos) {
      escribirDurable(path.join(UPLOADS, nombre), fs.readFileSync(path.join(uploadsEntrantes, nombre)));
    }
    guardar(fotos);
    for (const nombre of fs.readdirSync(UPLOADS)) {
      if (!disponibles.has(nombre)) {
        const archivo = path.join(UPLOADS, nombre);
        if (fs.statSync(archivo).isFile()) fs.unlinkSync(archivo);
      }
    }
    return hashSnapshot();
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function estatico(res, base, rel) {
  const file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base + path.sep) && file !== base) return json(res, 403, { error: 'prohibido' });
  fs.readFile(file, (err, buf) => {
    if (err) return json(res, 404, { error: 'no encontrado' });
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

function cuerpo(req) {
  return new Promise((resolve, reject) => {
    const partes = []; let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > MAX_BYTES) { reject(Object.assign(new Error('grande'), { code: 413 })); req.destroy(); return; }
      partes.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(partes)));
    req.on('error', reject);
  });
}

function decodificar(v, max) {
  try { return decodeURIComponent(String(v || '')).slice(0, max).trim(); } catch (e) { return ''; }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/api/estado' && req.method === 'GET') {
      return json(res, 200, { ok: true, nodo: NODO, activo: estaActivo(), mantenimiento: enMantenimiento(), handoff: fs.existsSync(path.join(HA_STATE_DIR, 'handoff')), total: leer().length, hora: new Date().toISOString() });
    }
    if (p === '/api/ha/drain' && req.method === 'POST') {
      if (!autorizadoSync(req)) return json(res, 401, { error: 'no autorizado' });
      fs.writeFileSync(MAINTENANCE_FILE, new Date().toISOString(), { mode: 0o600 });
      return json(res, 200, { ok: true, nodo: NODO, mantenimiento: true });
    }
    if (p === '/api/ha/release' && req.method === 'POST') {
      if (!autorizadoSync(req)) return json(res, 401, { error: 'no autorizado' });
      try { fs.unlinkSync(MAINTENANCE_FILE); } catch (_) {}
      return json(res, 200, { ok: true, nodo: NODO, mantenimiento: false });
    }
    if (p === '/api/ha/activate' && req.method === 'POST') {
      if (!autorizadoSync(req)) return json(res, 401, { error: 'no autorizado' });
      if (NODO !== 'proxmoxgod') return json(res, 409, { error: 'solo el nodo principal puede asumir el rol activo' });
      fs.mkdirSync(HA_STATE_DIR, { recursive: true });
      fs.writeFileSync(ACTIVE_FILE, new Date().toISOString(), { mode: 0o600 });
      try { fs.unlinkSync(MAINTENANCE_FILE); } catch (_) {}
      return json(res, 200, { ok: true, nodo: NODO, activo: true });
    }
    if (p === '/api/ha/deactivate' && req.method === 'POST') {
      if (!autorizadoSync(req)) return json(res, 401, { error: 'no autorizado' });
      if (NODO !== 'proxmox') return json(res, 409, { error: 'solo el nodo de respaldo puede ceder el rol' });
      fs.mkdirSync(HA_STATE_DIR, { recursive: true });
      fs.writeFileSync(MAINTENANCE_FILE, new Date().toISOString(), { mode: 0o600 });
      fs.writeFileSync(path.join(HA_STATE_DIR, 'handoff'), new Date().toISOString(), { mode: 0o600 });
      try { fs.unlinkSync(ACTIVE_FILE); } catch (_) {}
      try {
        execFileSync('systemctl', ['stop', 'muro-cloudflared.service'], { timeout: 15000, stdio: 'ignore' });
      } catch (err) {
        return json(res, 503, { error: 'no se pudo detener el túnel del respaldo' });
      }
      return json(res, 200, { ok: true, nodo: NODO, activo: false, mantenimiento: true });
    }
    if (p === '/api/fotos' && req.method === 'GET') {
      const fotos = leer().sort((a, b) => b.createdAt - a.createdAt);
      return json(res, 200, { nodo: NODO, fotos });
    }
    if (p === '/api/fotos' && req.method === 'POST') {
      if (enMantenimiento() || !estaActivo()) return json(res, 503, { error: 'servicio en transición; vuelve a intentar' });
      const nombre = decodificar(req.headers['x-nombre'], 40);
      const nota = decodificar(req.headers['x-nota'], 240);
      if (!nombre) return json(res, 400, { error: 'falta el nombre' });
      const rawBuf = await cuerpo(req);
      if (!rawBuf.length) return json(res, 400, { error: 'imagen vacía' });
      let buf;
      try {
        buf = await sharp(rawBuf)
          .rotate()
          .resize({ width: 1200, withoutEnlargement: true })
          .jpeg({ quality: 78, mozjpeg: true })
          .toBuffer();
      } catch (err) {
        return json(res, 400, { error: 'imagen inválida' });
      }
      return serializarEscritura(async () => {
        const id = crypto.randomBytes(8).toString('hex');
        const file = id + '.jpg';
        const ruta = path.join(UPLOADS, file);
        const foto = { id, name: nombre, note: nota, file, createdAt: Date.now(), nodo: NODO };
        escribirDurable(ruta, buf);
        const fotos = leer();
        fotos.push(foto);
        guardar(fotos);
        try {
          await replicarSnapshot();
        } catch (err) {
          guardar(leer().filter((x) => x.id !== id));
          try { fs.unlinkSync(ruta); } catch (_) {}
          return json(res, 503, { error: 'no se pudo guardar la imagen en el nodo de respaldo; vuelve a intentar' });
        }
        return json(res, 201, { ok: true, id });
      });
    }
    const m = p.match(/^\/api\/fotos\/([a-f0-9]+)$/);
    if (m && req.method === 'DELETE') {
      if (enMantenimiento() || !estaActivo()) return json(res, 503, { error: 'servicio en transición; vuelve a intentar' });
      return serializarEscritura(async () => {
        const fotos = leer();
        const f = fotos.find((x) => x.id === m[1]);
        if (!f) return json(res, 404, { error: 'no existe' });
        const ruta = path.join(UPLOADS, path.basename(f.file));
        let imagenAnterior = null;
        try { imagenAnterior = fs.readFileSync(ruta); } catch (_) {}
        guardar(fotos.filter((x) => x.id !== m[1]));
        try { fs.unlinkSync(ruta); } catch (_) {}
        try {
          await replicarSnapshot();
        } catch (err) {
          if (imagenAnterior) escribirDurable(ruta, imagenAnterior);
          guardar(fotos);
          return json(res, 503, { error: 'no se pudo replicar el cambio; vuelve a intentar' });
        }
        return json(res, 200, { ok: true });
      });
    }

    if (p === "/api/sync/export" && req.method === "GET") {
      if (!autorizadoSync(req)) return json(res, 401, { error: "no autorizado" });
      try {
        const buf = crearSnapshotTar();
        res.writeHead(200, { "Content-Type": "application/gzip", "Cache-Control": "no-store", "X-Muro-Snapshot-SHA256": hashSnapshot() });
        return res.end(buf);
      } catch (err) {
        return json(res, 500, { error: "error al exportar" });
      }
    }
    if (p === "/api/sync/import" && req.method === "POST") {
      if (!autorizadoSync(req)) return json(res, 401, { error: "no autorizado" });
      const partes = []; let total = 0;
      try {
        await new Promise((resolve, reject) => {
          req.on("data", (c) => {
            total += c.length;
            if (total > MAX_SYNC_BYTES) { reject(new Error("grande")); req.destroy(); return; }
            partes.push(c);
          });
          req.on("end", resolve);
          req.on("error", reject);
        });
      } catch (err) {
        return json(res, 413, { error: "paquete demasiado grande" });
      }
      return serializarEscritura(async () => {
        const tmpTar = path.join(os.tmpdir(), `muro-import-${process.pid}-${crypto.randomBytes(6).toString('hex')}.tar.gz`);
        try {
          fs.writeFileSync(tmpTar, Buffer.concat(partes), { mode: 0o600 });
          const snapshotHash = aplicarSnapshotTar(tmpTar);
          return json(res, 200, { ok: true, nodo: NODO, total: leer().length, snapshotHash });
        } catch (err) {
          return json(res, 400, { error: "snapshot inválido" });
        } finally {
          try { fs.unlinkSync(tmpTar); } catch (_) {}
        }
      });
    }
    if (p.startsWith('/uploads/') && req.method === 'GET') {
      return estatico(res, UPLOADS, decodeURIComponent(p.slice('/uploads/'.length)));
    }
    if (req.method === 'GET') {
      return estatico(res, PUBLIC, p === '/' ? 'index.html' : p.slice(1));
    }
    json(res, 405, { error: 'método no permitido' });
  } catch (e) {
    json(res, e.code === 413 ? 413 : 500, { error: e.code === 413 ? 'imagen demasiado grande' : 'error interno' });
  }
});

server.listen(PORT, '0.0.0.0', () => console.log(`Muro Polaroid | nodo=${NODO} | puerto=${PORT} | datos=${DATA_DIR}`));

