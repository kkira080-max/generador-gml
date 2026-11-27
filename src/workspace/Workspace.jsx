import Auth from "./Auth";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCheck,
  ChevronRight,
  Clock3,
  Download,
  FileText,
  FolderOpen,
  History,
  Layers3,
  ListTodo,
  Loader2,
  LogOut,
  Map,
  Plus,
  Search,
  ShieldCheck,
  Undo2,
  Redo2,
  X,
} from "lucide-react";
import { api, fileBase64 } from "./api";
import "./workspace.css";

const Editor = lazy(() => import("../App"));
const statuses = {
  preparacion: "En preparación",
  revision: "En revisión",
  listo: "Listo para entregar",
  entregado: "Entregado",
  archivado: "Archivado",
};
const fmt = (value) =>
  new Date(value).toLocaleString("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const Brand = () => (
  <div className="ws-brand">
    <span>
      <Layers3 size={23} />
    </span>
    <div>
      GML<span className="ws-brand-sub">ESPACIO TÉCNICO</span>
    </div>
  </div>
);
const Badge = ({ status }) => (
  <span className={`ws-badge ${status}`}>{statuses[status]}</span>
);

export default function Workspace() {
  const [showWorkspace, setShowWorkspace] = useState(false);
  useEffect(() => {
    if (!showWorkspace) window.dispatchEvent(new Event("resize"));
  }, [showWorkspace]);
  return (
    <>
      <div className="ws-guest" style={{ display: showWorkspace ? "none" : undefined }}>
        <div className="ws-guest-canvas">
          <Suspense fallback={<div className="ws-loading">Abriendo visor…</div>}>
            <Editor />
          </Suspense>
        </div>
      </div>
      {showWorkspace && <PrivateWorkspace onOpenViewer={() => setShowWorkspace(false)} />}
    </>
  );
}

function PrivateWorkspace({ onOpenViewer }) {
  const [user, setUser] = useState(undefined);
  const [projects, setProjects] = useState([]);
  const [project, setProject] = useState(null);
  const [section, setSection] = useState("inicio");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("activos");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState(null);
  const [saveStatus, setSaveStatus] = useState("Guardado");
  const [editorKey, setEditorKey] = useState(0);
  const [history, setHistory] = useState({});
  const [quality, setQuality] = useState([]);
  const [comparison, setComparison] = useState(null);
  const [listTasks, setListTasks] = useState([]);
  const [listEvents, setListEvents] = useState([]);
  const editor = useRef(null);
  const snapshot = useRef(null);
  const saved = useRef("");
  const revision = useRef(0);
  const activeId = useRef(null);
  const saving = useRef(null);
  const saveTimer = useRef(null);
  const activityLabel = useRef("Trabajo actualizado");
  const conflict = useRef(false);

  const refresh = useCallback(async () => {
    setProjects(await api("/projects"));
  }, []);
  useEffect(() => {
    api("/auth/me")
      .then((r) => setUser(r.user))
      .catch((e) => {
        setUser(null);
        setError(e.message);
      });
  }, []);
  useEffect(() => {
    if (user) refresh().catch((e) => setError(e.message));
  }, [user, refresh]);
  useEffect(() => {
    if (!user || !["pendientes", "actividad"].includes(section) || project)
      return;
    let cancelled = false;
    Promise.all(projects.map((p) => api(`/projects/${p.id}`)))
      .then((details) => {
        if (cancelled) return;
        setListTasks(
          details.flatMap((p) =>
            p.tasks.map((t) => ({ ...t, projectName: p.name })),
          ),
        );
        setListEvents(
          details
            .flatMap((p) =>
              p.events.map((e) => ({ ...e, projectName: p.name })),
            )
            .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        );
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [section, projects, user, project]);

  const flush = useCallback(async () => {
    clearTimeout(saveTimer.current);
    if (saving.current) return saving.current;
    if (conflict.current)
      throw new Error(
        "Hay cambios de otra pestaña. Descarga una copia de seguridad y vuelve a abrir el expediente.",
      );
    if (!activeId.current || !snapshot.current) return;
    if (saved.current === JSON.stringify(snapshot.current)) {
      setSaveStatus("Guardado");
      return;
    }
    saving.current = (async () => {
      try {
        while (saved.current !== JSON.stringify(snapshot.current)) {
          setSaveStatus("Guardando…");
          const value = JSON.stringify(snapshot.current);
          const label = activityLabel.current;
          const data = await api(
            `/projects/${activeId.current}/snapshot`,
            "PUT",
            { revision: revision.current, snapshot: JSON.parse(value), label },
          );
          revision.current = data.revision;
          saved.current = value;
          setProject(data);
        }
        setSaveStatus("Guardado");
      } catch (e) {
        if (e.status === 409) conflict.current = true;
        setSaveStatus("Sin guardar");
        setError(e.message);
        throw e;
      } finally {
        saving.current = null;
      }
    })();
    return saving.current;
  }, []);

  const onSnapshot = useCallback(
    (value) => {
      const previous = snapshot.current;
      snapshot.current = value;
      if (
        previous &&
        JSON.stringify(previous.rawParcels) !== JSON.stringify(value.rawParcels)
      ) {
        const oldCount = previous.rawParcels?.length || 0;
        const count = value.rawParcels.length;
        activityLabel.current =
          count > oldCount
            ? `Añadidas ${count - oldCount} parcelas`
            : count < oldCount
              ? "Parcelas eliminadas"
              : "Geometría o datos de parcelas actualizados";
      } else activityLabel.current = "Configuración del trabajo guardada";
      if (saved.current === JSON.stringify(value)) return;
      setSaveStatus("Cambios pendientes");
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => flush().catch(() => {}), 900);
    },
    [flush],
  );

  useEffect(() => {
    const protect = (e) => {
      if (
        activeId.current &&
        saved.current !== JSON.stringify(snapshot.current)
      ) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", protect);
    return () => {
      window.removeEventListener("beforeunload", protect);
      clearTimeout(saveTimer.current);
    };
  }, []);

  async function openProject(id) {
    setBusy(true);
    setError("");
    try {
      await flush();
      const data = await api(`/projects/${id}`);
      activeId.current = id;
      revision.current = data.revision;
      snapshot.current = data.snapshot;
      saved.current = JSON.stringify(data.snapshot);
      conflict.current = false;
      setProject(data);
      setComparison(null);
      setEditorKey((k) => k + 1);
      setPanel(null);
      setSaveStatus("Guardado");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function leave() {
    try {
      await flush();
      activeId.current = null;
      snapshot.current = null;
      setProject(null);
      setPanel(null);
      await refresh();
    } catch (e) {
      setError(e.message);
    }
  }
  async function logout() {
    try {
      await flush();
      await api("/auth/logout", "POST", {});
      activeId.current = null;
      snapshot.current = null;
      setProject(null);
      setProjects([]);
      setUser(null);
      setSection("inicio");
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }
  async function mutate(path, method, body) {
    await flush();
    const result = await api(
      `/projects/${activeId.current}${path}`,
      method,
      body,
    );
    setProject(result);
    revision.current = result.revision;
    return result;
  }
  const onActivity = useCallback(
    async (label) => {
      const id = activeId.current;
      if (!id) return;
      try {
        await flush();
        const result = await api(`/projects/${id}/events`, "POST", { label });
        if (activeId.current === id)
          setProject((p) => ({ ...p, events: result.events }));
      } catch (e) {
        setError(e.message);
      }
    },
    [flush],
  );
  const onDocuments = useCallback(async (files) => {
    const id = activeId.current;
    const downloads = [];
    for (const file of files) {
      try {
        const result = await api(`/projects/${id}/documents`, "POST", {
          name: file.name,
          mime: file.type,
          data: await fileBase64(file),
        });
        const document = result.documents.find(d=>d.name===file.name);
        if (document) downloads.push(`/api/projects/${id}/documents/${document.id}`);
        if (activeId.current === id)
          setProject((p) => ({
            ...p,
            documents: result.documents,
            events: result.events,
          }));
      } catch (e) {
        setError(`No se ha archivado ${file.name}: ${e.message}`);
        throw e;
      }
    }
    return downloads;
  }, []);
  async function action(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function backup() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            format: "gml-workspace-v1",
            project: { ...project, snapshot: snapshot.current },
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.replace(/[^\p{L}\p{N}_-]/gu, "_")}_respaldo.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  async function delivery() {
    await flush();
    const { createDelivery } = await import("./delivery");
    const file = await createDelivery(project, snapshot.current);
    await onDocuments([file]);
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
  }
  async function checkGeometry() {
    await flush();
    const { reviewGeometry } = await import("./quality");
    setQuality(reviewGeometry(snapshot.current));
    setPanel("comprobar");
  }
  const pending = projects.reduce((sum, p) => sum + p.pending, 0);
  const filtered = projects.filter(
    (p) =>
      (filter === "todos" ||
        (filter === "activos"
          ? p.status !== "archivado"
          : p.status === filter)) &&
      `${p.name} ${p.municipality} ${p.reference}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );

  if (user === undefined)
    return (
      <div className="ws-loading">
        <Loader2 className="ws-spin" /> Preparando tu espacio…
      </div>
    );
  if (!user)
    return (
      <>
        <Auth onLogin={setUser} onOpenViewer={onOpenViewer} />
        {error && (
          <div className="ws-server-error" role="alert">
            {error}
          </div>
        )}
      </>
    );
  return (
    <div className="ws-root ws-ui">
      {!project && (
        <aside className="ws-nav">
          <Brand />
          <div className="ws-nav-label">ESPACIO PERSONAL</div>
          <nav>
            <button onClick={onOpenViewer}><Map size={19} /> Volver al visor libre</button>
            {[
              ["inicio", Map, "Vista general"],
              ["expedientes", FolderOpen, "Mis expedientes"],
              ["pendientes", ListTodo, "Pendientes"],
              ["actividad", History, "Actividad"],
            ].map(([key, Icon, name]) => (
              <button
                key={key}
                className={section === key ? "active" : ""}
                onClick={() => setSection(key)}
              >
                <Icon size={19} />
                {name}
                {key === "pendientes" && pending > 0 && <b>{pending}</b>}
              </button>
            ))}
          </nav>
          <div className="ws-nav-bottom">
            <div className="ws-environment">
              <span className="ws-dot" /> Entorno local
            </div>
            <div className="ws-profile">
              <span>{user.name.slice(0, 2).toUpperCase()}</span>
              <div>
                <strong>{user.name}</strong>
                <small>{user.email}</small>
              </div>
              <button
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                onClick={logout}
              >
                <LogOut size={17} />
              </button>
            </div>
          </div>
        </aside>
      )}
      <main className={project ? "ws-editor-page" : "ws-main"}>
        {project ? (
          <>
            <header className="ws-editor-header">
              <button className="ws-back" onClick={leave} disabled={busy}>
                <ArrowLeft size={18} /> Mis expedientes
              </button>
              <div className="ws-editor-title">
                <strong>{project.name}</strong>
                <small>
                  {project.municipality || "Expediente cartográfico"} ·{" "}
                  {project.reference || "Sin referencia"}
                </small>
              </div>
              <Badge status={project.status} />
              <span
                className={`ws-save ${saveStatus === "Sin guardar" ? "failed" : ""}`}
                role="status"
              >
                {saveStatus === "Guardado" ? (
                  <CheckCheck size={16} />
                ) : (
                  <Clock3 size={16} />
                )}{" "}
                {saveStatus}
              </span>
              <button
                title="Guardar ahora"
                aria-label="Guardar ahora"
                disabled={busy}
                onClick={() => action(flush)}
              >
                Guardar
              </button>
            </header>
            <div className="ws-editor-toolbar">
              <div>
                <button
                  onClick={() => editor.current?.undo()}
                  disabled={!history.canUndo}
                  title="Deshacer cambio de parcelas"
                >
                  <Undo2 size={16} />
                  Deshacer
                </button>
                <button
                  onClick={() => editor.current?.redo()}
                  disabled={!history.canRedo}
                  title="Rehacer cambio de parcelas"
                >
                  <Redo2 size={16} />
                  Rehacer
                </button>
              </div>
              <div>
                <button onClick={() => action(checkGeometry)} disabled={busy}>
                  <ShieldCheck size={16} />
                  Comprobar
                </button>
                {[
                  ["datos", FileText, "Expediente"],
                  [
                    "tareas",
                    ListTodo,
                    `Pendientes (${project.tasks.filter((t) => !t.done).length})`,
                  ],
                  ["versiones", History, "Versiones"],
                  ["documentos", FolderOpen, "Documentos"],
                  ["actividad", Clock3, "Actividad"],
                ].map(([key, Icon, label]) => (
                  <button
                    key={key}
                    className={panel === key ? "selected" : ""}
                    onClick={() => setPanel(panel === key ? null : key)}
                  >
                    <Icon size={16} />
                    {label}
                  </button>
                ))}
                <button
                  className="ws-primary"
                  onClick={() => action(delivery)}
                  disabled={busy}
                >
                  <Download size={16} />
                  Preparar entrega
                </button>
              </div>
            </div>
            <div className="ws-editor-canvas">
              <Suspense
                fallback={<div className="ws-loading">Abriendo editor…</div>}
              >
                <Editor
                  key={`${project.id}-${editorKey}`}
                  ref={editor}
                  initialSnapshot={project.snapshot}
                  onSnapshot={onSnapshot}
                  onHistoryChange={setHistory}
                  onActivity={onActivity}
                  onDocuments={onDocuments}
                />
              </Suspense>
            </div>
            {panel && (
              <aside className="ws-detail">
                <div className="ws-detail-heading">
                  <h2>
                    {
                      {
                        comprobar: "Revisión de geometría",
                        datos: "Datos del expediente",
                        tareas: "Próximos pasos",
                        versiones: "Versiones del trabajo",
                        documentos: "Documentos",
                        actividad: "Historial de actividad",
                      }[panel]
                    }
                  </h2>
                  <button
                    aria-label="Cerrar panel"
                    onClick={() => setPanel(null)}
                  >
                    <X size={20} />
                  </button>
                </div>
                {panel === "datos" && (
                  <form
                    key={project.id}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const values = Object.fromEntries(
                        new FormData(e.currentTarget),
                      );
                      action(() => mutate("", "PATCH", values));
                    }}
                  >
                    <label>
                      Nombre
                      <input
                        name="name"
                        defaultValue={project.name}
                        required
                        maxLength={200}
                      />
                    </label>
                    <label>
                      Municipio
                      <input
                        name="municipality"
                        defaultValue={project.municipality}
                      />
                    </label>
                    <label>
                      Referencia catastral
                      <input
                        name="reference"
                        defaultValue={project.reference}
                      />
                    </label>
                    <label>
                      Estado
                      <select name="status" defaultValue={project.status}>
                        {Object.entries(statuses).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Notas
                      <textarea
                        name="notes"
                        rows={7}
                        defaultValue={project.notes}
                        placeholder="Contexto, acuerdos y observaciones del expediente…"
                      />
                    </label>
                    <button className="ws-primary" disabled={busy}>
                      Guardar datos
                    </button>
                    <button
                      type="button"
                      className="ws-secondary"
                      onClick={backup}
                    >
                      <Download size={16} /> Copia de seguridad JSON
                    </button>
                    <label className="ws-import-label">
                      Restaurar copia JSON
                      <input
                        type="file"
                        accept=".json"
                        onChange={(e) => {
                          const file = e.target.files[0];
                          if (!file) return;
                          action(async () => {
                            const data = JSON.parse(await file.text());
                            if (
                              data.format !== "gml-workspace-v1" ||
                              !Array.isArray(data.project?.snapshot?.rawParcels)
                            )
                              throw new Error(
                                "La copia no tiene el formato esperado.",
                              );
                            await mutate("/versions", "POST", {
                              label: "Antes de importar copia de seguridad",
                            });
                            const previousSnapshot = snapshot.current;
                            snapshot.current = data.project.snapshot;
                            activityLabel.current =
                              "Copia de seguridad importada";
                            try {
                              await flush();
                            } catch (error) {
                              snapshot.current = previousSnapshot;
                              throw error;
                            }
                            setEditorKey((k) => k + 1);
                          });
                        }}
                      />
                    </label>
                    <p className="ws-muted">
                      La copia JSON recupera el estado del editor en este
                      expediente. Los archivos adjuntos se conservan por
                      separado.
                    </p>
                  </form>
                )}
                {panel === "tareas" && (
                  <>
                    <form
                      className="ws-task-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const values = Object.fromEntries(new FormData(form));
                        action(async () => {
                          await mutate("/tasks", "POST", values);
                          form.reset();
                        });
                      }}
                    >
                      <label>
                        Nueva tarea
                        <input
                          name="title"
                          required
                          placeholder="Ej. Revisar el lindero norte"
                          maxLength={200}
                        />
                      </label>
                      <div className="ws-form-row">
                        <label>
                          Fecha prevista
                          <input name="due" type="date" />
                        </label>
                        <label>
                          Prioridad
                          <select name="priority">
                            <option value="normal">Normal</option>
                            <option value="alta">Alta</option>
                          </select>
                        </label>
                      </div>
                      <button className="ws-primary" disabled={busy}>
                        <Plus size={16} />
                        Añadir tarea
                      </button>
                    </form>
                    {project.tasks.length === 0 && (
                      <p className="ws-empty-small">
                        Todavía no hay tareas. Anota el siguiente paso de este
                        expediente.
                      </p>
                    )}
                    {project.tasks.map((t) => (
                      <label
                        className={`ws-task ${t.done ? "done" : ""}`}
                        key={t.id}
                      >
                        <input
                          type="checkbox"
                          checked={!!t.done}
                          disabled={busy}
                          onChange={(e) =>
                            action(() =>
                              mutate(`/tasks/${t.id}`, "PATCH", {
                                done: e.target.checked,
                              }),
                            )
                          }
                        />
                        <span>
                          <strong>{t.title}</strong>
                          <small>
                            {t.due
                              ? `Prevista: ${t.due.split("-").reverse().join("/")}`
                              : "Sin fecha"}{" "}
                            {t.priority === "alta" ? " · Prioridad alta" : ""}
                          </small>
                        </span>
                      </label>
                    ))}
                  </>
                )}
                {panel === "versiones" && (
                  <>
                    <p className="ws-muted">
                      El guardado automático mantiene tu último trabajo. Crea
                      una versión antes de un cambio importante para poder
                      volver a ella.
                    </p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const label = new FormData(form).get("label");
                        action(async () => {
                          await mutate("/versions", "POST", { label });
                          form.reset();
                        });
                      }}
                    >
                      <label>
                        Nombre de la versión
                        <input
                          name="label"
                          required
                          placeholder="Ej. Geometría antes del ajuste"
                        />
                      </label>
                      <button className="ws-primary" disabled={busy}>
                        <Plus size={16} />
                        Guardar versión
                      </button>
                    </form>
                    {project.versions.map((v) => (
                      <div className="ws-version" key={v.id}>
                        <History size={18} />
                        <div>
                          <strong>{v.label}</strong>
                          <small>{fmt(v.created_at)}</small>
                        </div>
                        <button
                          disabled={busy}
                          onClick={() =>
                            action(async () => {
                              await flush();
                              const version = await api(
                                `/projects/${project.id}/versions/${v.id}`,
                              );
                              const { compareSnapshots } =
                                await import("./quality");
                              setComparison({
                                label: v.label,
                                rows: compareSnapshots(
                                  snapshot.current,
                                  version.snapshot,
                                ),
                              });
                            })
                          }
                        >
                          Comparar
                        </button>
                        <button
                          disabled={busy}
                          onClick={() =>
                            action(async () => {
                              await flush();
                              const result = await mutate(
                                `/versions/${v.id}`,
                                "POST",
                                { revision: revision.current },
                              );
                              snapshot.current = result.snapshot;
                              saved.current = JSON.stringify(result.snapshot);
                              setEditorKey((k) => k + 1);
                            })
                          }
                        >
                          Restaurar
                        </button>
                      </div>
                    ))}
                    <p className="ws-muted">
                      Al restaurar se conserva una copia de la situación
                      anterior. Las tareas y los documentos no se modifican.
                    </p>
                  </>
                )}
                {panel === "documentos" && (
                  <>
                    <p className="ws-muted">
                      Originales y entregas de este expediente. Hasta 20 MB por
                      documento.
                    </p>
                    <label className="ws-import-label">
                      Adjuntar documentos
                      <input
                        type="file"
                        multiple
                        onChange={(e) => {
                          const files = Array.from(e.target.files);
                          action(() => onDocuments(files));
                        }}
                      />
                    </label>
                    {project.documents.length === 0 && (
                      <p className="ws-empty-small">
                        Los GML y DXF que importes quedarán archivados aquí.
                      </p>
                    )}
                    {project.documents.map((d) => (
                      <a
                        className="ws-document"
                        key={d.id}
                        href={`/api/projects/${project.id}/documents/${d.id}`}
                        download={d.name}
                      >
                        <FileText size={20} />
                        <span>
                          <strong>{d.name}</strong>
                          <small>
                            {(d.size / 1024).toFixed(1)} KB ·{" "}
                            {fmt(d.created_at)}
                          </small>
                        </span>
                        <Download size={16} />
                      </a>
                    ))}
                  </>
                )}
                {panel === "comprobar" && (
                  <>
                    <p className="ws-muted">
                      Comprobación local de cierre, coordenadas y cruces de
                      segmentos. No sustituye a la validación oficial. Repite la
                      comprobación después de editar.
                    </p>
                    <button
                      className="ws-primary"
                      onClick={() => action(checkGeometry)}
                      disabled={busy}
                    >
                      Actualizar comprobación
                    </button>
                    {!quality.length && (
                      <p className="ws-empty-small">
                        Importa o dibuja una parcela para comenzar.
                      </p>
                    )}
                    {quality.map((q) => (
                      <div className="ws-quality" key={q.id}>
                        <strong>{q.name}</strong>
                        <p>
                          {q.issues.length
                            ? q.issues.join(" ")
                            : "Sin incidencias en las comprobaciones realizadas."}
                        </p>
                        <button
                          onClick={() => {
                            editor.current?.focusParcel(q.id);
                            setPanel(null);
                          }}
                        >
                          Localizar en el mapa <ArrowUpRight size={15} />
                        </button>
                      </div>
                    ))}
                  </>
                )}
                {panel === "versiones" && comparison && (
                  <div className="ws-comparison">
                    <h3>Comparar con {comparison.label}</h3>
                    <p className="ws-muted">
                      Superficie anterior → superficie actual. No modifica el
                      trabajo.
                    </p>
                    {comparison.rows.map((row) => (
                      <div key={row.id}>
                        <strong>{row.name}</strong>
                        <p>
                          {row.before === null
                            ? "Nueva"
                            : `${row.before.toFixed(2)} m²`}{" "}
                          →{" "}
                          {row.after === null
                            ? "Eliminada"
                            : `${row.after.toFixed(2)} m²`}
                        </p>
                        <small>
                          {row.changed
                            ? "Geometría modificada"
                            : "Geometría sin cambios"}
                        </small>
                      </div>
                    ))}
                  </div>
                )}
                {panel === "actividad" && (
                  <div className="ws-timeline">
                    {project.events.map((e) => (
                      <div key={e.id}>
                        <span className="ws-timeline-dot" />
                        <strong>{e.label}</strong>
                        <small>{fmt(e.created_at)}</small>
                      </div>
                    ))}
                  </div>
                )}
              </aside>
            )}
          </>
        ) : (
          <>
            <header className="ws-topbar">
              <span>
                Mi espacio <ChevronRight size={14} />{" "}
                {
                  {
                    inicio: "Vista general",
                    expedientes: "Expedientes",
                    pendientes: "Pendientes",
                    actividad: "Actividad",
                  }[section]
                }
              </span>
              <span>
                <span className="ws-dot" /> Guardado en este ordenador
              </span>
            </header>
            <div className="ws-page-content">
              <div className="ws-page-heading">
                <div>
                  <span className="ws-eyebrow">
                    {section === "inicio"
                      ? "CADA TRABAJO, EN SU SITIO"
                      : "TU ESPACIO DE TRABAJO"}
                  </span>
                  <h1>
                    {section === "inicio"
                      ? `Hola, ${user.name.split(" ")[0]}.`
                      : {
                          expedientes: "Mis expedientes",
                          pendientes: "Tareas pendientes",
                          actividad: "Actividad reciente",
                        }[section]}
                  </h1>
                  <p>
                    {section === "inicio"
                      ? "Una visión clara de tus expedientes y de lo que viene después."
                      : section === "pendientes"
                        ? "Los próximos pasos de todos tus expedientes."
                        : section === "actividad"
                          ? "Consulta qué has hecho y cuándo."
                          : "Organiza, encuentra y continúa tus trabajos cartográficos."}
                  </p>
                </div>
                <button
                  className="ws-primary"
                  onClick={() => setCreating(true)}
                >
                  <Plus size={18} />
                  Nuevo expediente
                </button>
              </div>
              {section === "inicio" && (
                <div className="ws-metrics">
                  <div>
                    <FolderOpen />
                    <span>Expedientes activos</span>
                    <strong>
                      {
                        projects.filter(
                          (p) => !["archivado", "entregado"].includes(p.status),
                        ).length
                      }
                    </strong>
                    <small>Trabajos en curso</small>
                  </div>
                  <div>
                    <ListTodo />
                    <span>Tareas pendientes</span>
                    <strong>{pending}</strong>
                    <small>
                      {projects.reduce((s, p) => s + p.overdue, 0)} fuera de
                      fecha
                    </small>
                  </div>
                  <div>
                    <CheckCheck />
                    <span>Entregados</span>
                    <strong>
                      {projects.filter((p) => p.status === "entregado").length}
                    </strong>
                    <small>Trabajo completado</small>
                  </div>
                </div>
              )}
              {["inicio", "expedientes"].includes(section) && (
                <section className="ws-project-section">
                  <div className="ws-section-heading">
                    <h2>
                      {section === "inicio"
                        ? "Tus expedientes"
                        : "Todos tus trabajos"}{" "}
                      <span>{projects.length}</span>
                    </h2>
                    <div className="ws-filters">
                      <label className="ws-search">
                        <Search size={16} />
                        <input
                          aria-label="Buscar expedientes"
                          placeholder="Nombre, municipio o referencia…"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                        />
                      </label>
                      <select
                        aria-label="Filtrar por estado"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      >
                        <option value="activos">Sin archivar</option>
                        <option value="todos">Todos los estados</option>
                        {Object.entries(statuses).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {!filtered.length ? (
                    <div className="ws-empty">
                      <div>
                        <Map size={34} />
                      </div>
                      <h3>
                        {projects.length
                          ? "No hay coincidencias"
                          : "Tu próximo trabajo empieza aquí"}
                      </h3>
                      <p>
                        {projects.length
                          ? "Prueba otro nombre o cambia el filtro de estado."
                          : "Crea un expediente para reunir parcelas, documentos y tareas en un único lugar."}
                      </p>
                      {!projects.length && (
                        <button
                          className="ws-primary"
                          onClick={() => setCreating(true)}
                        >
                          <Plus size={17} />
                          Crear mi primer expediente
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="ws-projects-table">
                      <div className="ws-table-head">
                        <span>EXPEDIENTE</span>
                        <span>ESTADO</span>
                        <span>PENDIENTES</span>
                        <span>ÚLTIMA ACTIVIDAD</span>
                        <span />
                      </div>
                      {filtered.map((p) => (
                        <button
                          key={p.id}
                          className="ws-project-row"
                          disabled={busy}
                          onClick={() => openProject(p.id)}
                        >
                          <span className="ws-project-name">
                            <span className="ws-folder-icon">
                              <FolderOpen size={21} />
                            </span>
                            <span>
                              <strong>{p.name}</strong>
                              <small>
                                {p.municipality || "Sin municipio"}
                                {p.reference ? ` · ${p.reference}` : ""}
                              </small>
                            </span>
                          </span>
                          <Badge status={p.status} />
                          <span className="ws-task-count">
                            {p.pending ? `${p.pending} tareas` : "Al día"}
                          </span>
                          <span className="ws-updated">
                            {fmt(p.updated_at)}
                          </span>
                          <ArrowUpRight size={18} />
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}
              {section === "pendientes" && (
                <section className="ws-list-card">
                  {!listTasks.some((t) => !t.done) && (
                    <div className="ws-empty">
                      <CheckCheck size={32} />
                      <h3>No tienes tareas pendientes</h3>
                      <p>
                        Añade próximos pasos desde el panel de cada expediente.
                      </p>
                    </div>
                  )}
                  {listTasks
                    .filter((t) => !t.done)
                    .sort((a, b) =>
                      (a.due || "9999").localeCompare(b.due || "9999"),
                    )
                    .map((t) => (
                      <button
                        className="ws-global-item"
                        key={t.id}
                        onClick={async () => {
                          await openProject(t.project_id);
                          setPanel("tareas");
                        }}
                      >
                        <ListTodo size={19} />
                        <div>
                          <strong>{t.title}</strong>
                          <small>
                            {t.projectName} · {t.due || "Sin fecha"}
                            {t.priority === "alta" ? " · Prioridad alta" : ""}
                          </small>
                        </div>
                        <ArrowUpRight size={18} />
                      </button>
                    ))}
                </section>
              )}
              {section === "actividad" && (
                <section className="ws-list-card">
                  {!listEvents.length && (
                    <div className="ws-empty">
                      <History size={32} />
                      <h3>Tu historial aparecerá aquí</h3>
                      <p>Empieza creando un expediente.</p>
                    </div>
                  )}
                  {listEvents.slice(0, 100).map((e) => (
                    <button
                      className="ws-global-item"
                      key={e.id}
                      onClick={() => openProject(e.project_id)}
                    >
                      <Clock3 size={18} />
                      <div>
                        <strong>{e.label}</strong>
                        <small>
                          {e.projectName} · {fmt(e.created_at)}
                        </small>
                      </div>
                      <ArrowUpRight size={18} />
                    </button>
                  ))}
                </section>
              )}
              <footer className="ws-footer">
                <span>GENERADOR GML / ESPACIO TÉCNICO</span>
                <span>Organiza. Revisa. Entrega.</span>
              </footer>
            </div>
          </>
        )}
      </main>
      {error && (
        <div className="ws-error-banner" role="alert">
          <span>{error}</span>
          {project && <button onClick={backup}>Descargar copia</button>}
          <button aria-label="Cerrar aviso" onClick={() => setError("")}>
            <X size={17} />
          </button>
        </div>
      )}
      {creating && (
        <div className="ws-modal-backdrop">
          <form
            className="ws-modal"
            onSubmit={(e) => {
              e.preventDefault();
              const values = Object.fromEntries(new FormData(e.currentTarget));
              action(async () => {
                const p = await api("/projects", "POST", values);
                setCreating(false);
                await refresh();
                await openProject(p.id);
              });
            }}
          >
            <div className="ws-detail-heading">
              <h2>Nuevo expediente</h2>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setCreating(false)}
              >
                <X size={20} />
              </button>
            </div>
            <p>
              Un espacio para las geometrías, documentos y próximos pasos de tu
              trabajo.
            </p>
            <label>
              Nombre del expediente
              <input
                name="name"
                required
                autoFocus
                placeholder="Ej. Segregación · Los Olivos"
                maxLength={200}
              />
            </label>
            <label>
              Municipio
              <input
                name="municipality"
                placeholder="Ej. Murcia"
                maxLength={200}
              />
            </label>
            <label>
              Referencia catastral <small>Opcional</small>
              <input name="reference" maxLength={200} />
            </label>
            <button className="ws-primary" disabled={busy}>
              {busy ? "Creando…" : "Crear y abrir expediente"}
              <ArrowUpRight size={17} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
