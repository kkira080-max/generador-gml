import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import {
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const hash = (value) => createHash("sha256").update(value).digest("hex");
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const clean = (value, max = 200) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const date = () => new Date().toISOString();
const statuses = ["preparacion", "revision", "listo", "entregado", "archivado"];
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email });
function validateSnapshot(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.rawParcels))
    fail(400, "Estado del editor no válido.");
  const ids = new Set();
  const validCoordinates = (coords, depth = 0) =>
    Array.isArray(coords) &&
    coords.length > 0 &&
    depth < 5 &&
    (typeof coords[0] === "number"
      ? coords.length >= 2 && coords.every(Number.isFinite)
      : coords.every((c) => validCoordinates(c, depth + 1)));
  for (const p of snapshot.rawParcels) {
    if (
      !p ||
      typeof p.id !== "string" ||
      typeof p.name !== "string" ||
      ids.has(p.id) ||
      !["Polygon", "MultiPolygon", "LineString"].includes(p.geometry?.type) ||
      !validCoordinates(p.geometry.coordinates) ||
      !validCoordinates(p.originalCoords)
    )
      fail(
        400,
        "El expediente contiene parcelas no válidas o identificadores repetidos.",
      );
    ids.add(p.id);
  }
  for (const key of ["visibleParcelIds", "expandedParcelIds"])
    if (
      snapshot[key] !== undefined &&
      (!Array.isArray(snapshot[key]) ||
        snapshot[key].some((id) => typeof id !== "string"))
    )
      fail(400, "La selección de parcelas no es válida.");
  if (
    snapshot.mapView &&
    (!Array.isArray(snapshot.mapView.center) ||
      snapshot.mapView.center.length !== 2 ||
      !snapshot.mapView.center.every(Number.isFinite) ||
      !Number.isFinite(snapshot.mapView.zoom))
  )
    fail(400, "La posición del mapa no es válida.");
}

async function passwordHash(password, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${(await scrypt(password, salt, 64)).toString("hex")}`;
}
async function passwordMatches(password, stored) {
  const candidate = await passwordHash(password, stored.split(":")[0]);
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(stored));
}

export function createWorkspace({ filename, secureCookies = false }) {
  if (filename !== ":memory:")
    mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL, recovery TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), expires INTEGER);
    CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), name TEXT NOT NULL,
      municipality TEXT DEFAULT '', reference TEXT DEFAULT '', notes TEXT DEFAULT '', status TEXT DEFAULT 'preparacion',
      snapshot TEXT DEFAULT '{}', revision INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT);
    CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id), label TEXT, created_at TEXT);
    CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id), title TEXT,
      due TEXT DEFAULT '', priority TEXT DEFAULT 'normal', done INTEGER DEFAULT 0, created_at TEXT);
    CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id), label TEXT,
      snapshot TEXT, created_at TEXT);
    CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id), name TEXT,
      mime TEXT, data BLOB, created_at TEXT);
    CREATE INDEX IF NOT EXISTS projects_owner ON projects(user_id);
    CREATE INDEX IF NOT EXISTS events_project ON events(project_id);
    CREATE INDEX IF NOT EXISTS tasks_project ON tasks(project_id);
    CREATE INDEX IF NOT EXISTS versions_project ON versions(project_id);
    CREATE INDEX IF NOT EXISTS documents_project ON documents(project_id);`);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const event = (id, label) =>
    run(
      "INSERT INTO events VALUES (?, ?, ?, ?)",
      randomUUID(),
      id,
      label,
      date(),
    );
  const attempts = new Map();
  const cookie = (res, token, age) =>
    res.setHeader(
      "Set-Cookie",
      `gml_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${secureCookies ? "; Secure" : ""}`,
    );
  const login = (res, user) => {
    const token = randomBytes(32).toString("hex");
    run("DELETE FROM sessions WHERE expires < ?", Date.now());
    run(
      "INSERT INTO sessions VALUES (?, ?, ?)",
      hash(token),
      user.id,
      Date.now() + 7 * 86400000,
    );
    cookie(res, token, 7 * 86400);
    return publicUser(user);
  };
  const projectData = (p) => ({
    ...p,
    snapshot: JSON.parse(p.snapshot),
    tasks: all(
      "SELECT * FROM tasks WHERE project_id = ? ORDER BY done, due, created_at DESC",
      p.id,
    ),
    events: all(
      "SELECT * FROM events WHERE project_id = ? ORDER BY created_at DESC LIMIT 100",
      p.id,
    ),
    versions: all(
      "SELECT id, label, created_at FROM versions WHERE project_id = ? ORDER BY created_at DESC",
      p.id,
    ),
    documents: all(
      "SELECT id, name, mime, length(data) AS size, created_at FROM documents WHERE project_id = ? ORDER BY created_at DESC",
      p.id,
    ),
  });
  const saveVersion = (p, label) =>
    run(
      "INSERT INTO versions VALUES (?, ?, ?, ?, ?)",
      randomUUID(),
      p.id,
      label,
      p.snapshot,
      date(),
    );

  async function middleware(req, res, next) {
    if (!req.url.startsWith("/api/")) return next();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const respond = (status, data) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(data));
    };
    try {
      const url = new URL(req.url, "http://localhost");
      const method = req.method;
      const path = url.pathname;
      if (!["GET", "HEAD"].includes(method)) {
        if (
          req.headers.origin &&
          new URL(req.headers.origin).host !== req.headers.host
        )
          fail(403, "Origen no permitido.");
        if (!req.headers["content-type"]?.startsWith("application/json"))
          fail(415, "Se requiere JSON.");
      }
      let body = {};
      if (!["GET", "HEAD"].includes(method)) {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 30 * 1024 * 1024)
            fail(
              413,
              "El archivo o expediente supera el límite de 30 MB por petición.",
            );
          chunks.push(chunk);
        }
        try {
          body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
        } catch {
          fail(400, "JSON no válido.");
        }
        if (!body || typeof body !== "object" || Array.isArray(body))
          fail(400, "Datos no válidos.");
      }
      const token = req.headers.cookie?.match(
        /(?:^|;\s*)gml_session=([a-f0-9]{64})(?:;|$)/,
      )?.[1];
      const user =
        token &&
        one(
          `SELECT users.* FROM users JOIN sessions ON users.id = sessions.user_id
        WHERE sessions.token = ? AND sessions.expires > ?`,
          hash(token),
          Date.now(),
        );
      if (path === "/api/auth/me" && method === "GET")
        return respond(200, { user: user ? publicUser(user) : null });
      if (path === "/api/auth/logout" && method === "POST") {
        if (token) run("DELETE FROM sessions WHERE token = ?", hash(token));
        cookie(res, "", 0);
        return respond(200, { ok: true });
      }
      if (
        ["/api/auth/register", "/api/auth/login", "/api/auth/recover"].includes(
          path,
        ) &&
        method === "POST"
      ) {
        const key = req.socket.remoteAddress;
        const recent = (attempts.get(key) || []).filter(
          (t) => t > Date.now() - 60000,
        );
        if (recent.length >= 15)
          fail(429, "Demasiados intentos. Espera un minuto.");
        attempts.set(key, [...recent, Date.now()]);
        const email = clean(body.email, 254).toLowerCase();
        const password = body.password;
        if (
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          typeof password !== "string" ||
          password.length < 10 ||
          password.length > 256
        )
          fail(
            400,
            "Introduce un correo válido y una contraseña de entre 10 y 256 caracteres.",
          );
        const existing = one("SELECT * FROM users WHERE email = ?", email);
        if (path.endsWith("/register")) {
          if (!clean(body.name)) fail(400, "Indica tu nombre.");
          if (existing) fail(409, "Ya existe una cuenta con ese correo.");
          const recoveryCode = randomBytes(18).toString("hex");
          const id = randomUUID();
          const digest = await passwordHash(password);
          // Another registration may have completed while scrypt was running.
          if (one("SELECT id FROM users WHERE email = ?", email))
            fail(409, "Ya existe una cuenta con ese correo.");
          run(
            "INSERT INTO users VALUES (?, ?, ?, ?, ?)",
            id,
            clean(body.name),
            email,
            digest,
            hash(recoveryCode),
          );
          return respond(201, {
            user: login(res, { id, name: clean(body.name), email }),
            recoveryCode,
          });
        }
        if (path.endsWith("/recover")) {
          if (
            !existing ||
            hash(clean(body.recoveryCode, 100)) !== existing.recovery
          )
            fail(401, "Correo o código de recuperación incorrectos.");
          const digest = await passwordHash(password);
          const recoveryCode = randomBytes(18).toString("hex");
          run(
            "UPDATE users SET password = ?, recovery = ? WHERE id = ?",
            digest,
            hash(recoveryCode),
            existing.id,
          );
          run("DELETE FROM sessions WHERE user_id = ?", existing.id);
          return respond(200, { user: login(res, existing), recoveryCode });
        }
        if (!existing || !(await passwordMatches(password, existing.password)))
          fail(401, "Correo o contraseña incorrectos.");
        return respond(200, { user: login(res, existing) });
      }
      if (path === '/api/validation/xsd' && method === 'POST') {
        try { return respond(200, await validateParcelXsd(body.xml)); }
        catch (error) { return respond(422, {error: error.message}); }
      }
      if (!user) fail(401, "Inicia sesión para acceder a tus expedientes.");
      if (path === "/api/projects" && method === "GET")
        return respond(
          200,
          all(
            `SELECT p.id, p.name, p.municipality,
        p.reference, p.status, p.updated_at, p.created_at,
        (SELECT count(*) FROM tasks t WHERE t.project_id = p.id AND t.done = 0) AS pending,
        (SELECT count(*) FROM tasks t WHERE t.project_id = p.id AND t.done = 0 AND t.due != '' AND t.due < date('now')) AS overdue
        FROM projects p WHERE p.user_id = ? ORDER BY p.updated_at DESC`,
            user.id,
          ),
        );
      if (path === "/api/projects" && method === "POST") {
        if (!clean(body.name)) fail(400, "El expediente necesita un nombre.");
        const id = randomUUID();
        const now = date();
        run(
          "INSERT INTO projects (id, user_id, name, municipality, reference, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
          id,
          user.id,
          clean(body.name),
          clean(body.municipality),
          clean(body.reference),
          now,
          now,
        );
        event(id, "Expediente creado");
        return respond(
          201,
          projectData(one("SELECT * FROM projects WHERE id = ?", id)),
        );
      }
      const match = path.match(/^\/api\/projects\/([^/]+)(?:\/(.*))?$/);
      if (!match) fail(404, "Ruta no encontrada.");
      const [, id, action = ""] = match;
      const p = one(
        "SELECT * FROM projects WHERE id = ? AND user_id = ?",
        id,
        user.id,
      );
      if (!p) fail(404, "Expediente no encontrado.");
      if (!action && method === "GET") return respond(200, projectData(p));
      if (!action && method === "PATCH") {
        if (!clean(body.name) || !statuses.includes(body.status))
          fail(400, "Nombre o estado no válido.");
        run(
          "UPDATE projects SET name = ?, municipality = ?, reference = ?, notes = ?, status = ?, updated_at = ? WHERE id = ?",
          clean(body.name),
          clean(body.municipality),
          clean(body.reference),
          clean(body.notes, 20000),
          body.status,
          date(),
          id,
        );
        event(id, "Datos del expediente actualizados");
      } else if (action === "snapshot" && method === "PUT") {
        if (body.revision !== p.revision)
          fail(
            409,
            "El expediente ha cambiado en otra pestaña. Vuelve a abrirlo antes de guardar para no sobrescribir cambios.",
          );
        validateSnapshot(body.snapshot);
        const encoded = JSON.stringify(body.snapshot);
        if (encoded !== p.snapshot) {
          run(
            "UPDATE projects SET snapshot = ?, revision = revision + 1, updated_at = ? WHERE id = ?",
            encoded,
            date(),
            id,
          );
          if (body.label) event(id, clean(body.label));
        }
      } else if (action === "versions" && method === "POST") {
        saveVersion(p, clean(body.label) || "Versión guardada");
        event(id, "Versión del trabajo guardada");
      } else if (action.startsWith("versions/") && method === "GET") {
        const version = one(
          "SELECT * FROM versions WHERE id = ? AND project_id = ?",
          action.split("/")[1],
          id,
        );
        if (!version) fail(404, "Versión no encontrada.");
        return respond(200, {
          ...version,
          snapshot: JSON.parse(version.snapshot),
        });
      } else if (action.startsWith("versions/") && method === "POST") {
        if (body.revision !== p.revision)
          fail(409, "El expediente ha cambiado. Vuelve a abrirlo.");
        const version = one(
          "SELECT * FROM versions WHERE id = ? AND project_id = ?",
          action.split("/")[1],
          id,
        );
        if (!version) fail(404, "Versión no encontrada.");
        saveVersion(p, "Copia anterior a la restauración");
        run(
          "UPDATE projects SET snapshot = ?, revision = revision + 1, updated_at = ? WHERE id = ?",
          version.snapshot,
          date(),
          id,
        );
        event(id, `Restaurada: ${version.label}`);
      } else if (action === "tasks" && method === "POST") {
        if (!clean(body.title)) fail(400, "Escribe una tarea.");
        const due = clean(body.due, 10);
        if (
          due &&
          (!/^\d{4}-\d{2}-\d{2}$/.test(due) ||
            !Number.isFinite(Date.parse(due)) ||
            new Date(due).toISOString().slice(0, 10) !== due)
        )
          fail(400, "Fecha no válida.");
        if (!["normal", "alta"].includes(body.priority))
          fail(400, "Prioridad no válida.");
        run(
          "INSERT INTO tasks VALUES (?, ?, ?, ?, ?, 0, ?)",
          randomUUID(),
          id,
          clean(body.title),
          due,
          body.priority,
          date(),
        );
        event(id, `Tarea añadida: ${clean(body.title)}`);
      } else if (action.startsWith("tasks/") && method === "PATCH") {
        const task = one(
          "SELECT * FROM tasks WHERE id = ? AND project_id = ?",
          action.split("/")[1],
          id,
        );
        if (!task || typeof body.done !== "boolean")
          fail(400, "Tarea no válida.");
        run(
          "UPDATE tasks SET done = ? WHERE id = ?",
          Number(body.done),
          task.id,
        );
        event(id, `${body.done ? "Completada" : "Reabierta"}: ${task.title}`);
      } else if (action === "events" && method === "POST") {
        if (!clean(body.label)) fail(400, "Actividad vacía.");
        event(id, clean(body.label));
      } else if (action === "documents" && method === "POST") {
        if (!clean(body.name) || typeof body.data !== "string")
          fail(400, "Archivo no válido.");
        const data = Buffer.from(body.data, "base64");
        if (data.length > 20 * 1024 * 1024)
          fail(413, "Cada documento puede ocupar hasta 20 MB.");
        run(
          "INSERT INTO documents VALUES (?, ?, ?, ?, ?, ?)",
          randomUUID(),
          id,
          clean(body.name),
          clean(body.mime) || "application/octet-stream",
          data,
          date(),
        );
        event(id, `Documento guardado: ${clean(body.name)}`);
      } else if (action.startsWith("documents/") && method === "GET") {
        const doc = one(
          "SELECT * FROM documents WHERE id = ? AND project_id = ?",
          action.split("/")[1],
          id,
        );
        if (!doc) fail(404, "Documento no encontrado.");
        res.writeHead(200, {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
        });
        return res.end(Buffer.from(doc.data));
      } else fail(404, "Ruta no encontrada.");
      return respond(
        200,
        projectData(one("SELECT * FROM projects WHERE id = ?", id)),
      );
    } catch (error) {
      if (!error.status) console.error("Workspace API:", error);
      respond(error.status || 500, {
        error: error.status
          ? error.message
          : "No se pudo completar la operación. Los cambios no se han confirmado.",
      });
    }
  }
  return { middleware, close: () => db.close() };
}
import {validateParcelXsd} from './xsd.mjs';
