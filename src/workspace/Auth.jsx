import { useState } from "react";
import { ArrowUpRight, Check, Layers3, ShieldCheck } from "lucide-react";
import { api } from "./api";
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
export default function Auth({ onLogin, onOpenViewer }) {
  const [mode, setMode] = useState("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await api(
        `/auth/${mode}`,
        "POST",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      if (data.recoveryCode) setResult(data);
      else onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ws-auth ws-ui">
      <section className="ws-auth-story">
        <Brand />
        <div>
          <span className="ws-eyebrow">TU CARTOGRAFÍA. TU ESPACIO.</span>
          <h1>
            Del primer plano
            <br />
            al expediente
            <br />
            <em>terminado.</em>
          </h1>
          <p>
            Prepara geometrías, organiza tus trabajos y continúa exactamente
            donde lo dejaste.
          </p>
          <div className="ws-story-lines">
            <span>
              <Check size={17} /> Expedientes y documentos reunidos
            </span>
            <span>
              <Check size={17} /> Versiones recuperables de tu trabajo
            </span>
            <span>
              <Check size={17} /> Una visión clara de tus pendientes
            </span>
          </div>
        </div>
        <small>GENERADOR GML · ENTORNO LOCAL</small>
      </section>
      <section className="ws-auth-form">
        <button type="button" className="ws-viewer-return" onClick={onOpenViewer}>← Continuar en el visor sin iniciar sesión</button>
        {result ? (
          <div className="ws-auth-card">
            <ShieldCheck size={30} />
            <h2>Tu espacio está preparado</h2>
            <p>
              Guarda este código en un lugar seguro. Te permitirá recuperar tu
              cuenta local si olvidas la contraseña.
            </p>
            <code className="ws-recovery">{result.recoveryCode}</code>
            <p className="ws-muted">
              Solo se muestra ahora. Al recuperar una cuenta se genera un código
              nuevo.
            </p>
            <button className="ws-primary" onClick={() => onLogin(result.user)}>
              He guardado el código. Entrar <ArrowUpRight size={17} />
            </button>
          </div>
        ) : (
          <form className="ws-auth-card" onSubmit={submit}>
            <span className="ws-eyebrow">BIENVENIDO A TU ESPACIO</span>
            <h2>
              {mode === "register"
                ? "Crea tu cuenta"
                : mode === "recover"
                  ? "Recupera tu acceso"
                  : "Retoma tu trabajo"}
            </h2>
            <p>
              {mode === "register"
                ? "Tus expedientes, organizados desde el primer día."
                : "Accede a tus expedientes y próximos pasos."}
            </p>
            {mode === "register" && (
              <label>
                Nombre
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={200}
                />
              </label>
            )}
            <label>
              Correo electrónico
              <input name="email" type="email" autoComplete="email" required />
            </label>
            {mode === "recover" && (
              <label>
                Código de recuperación
                <input name="recoveryCode" required autoComplete="off" />
              </label>
            )}
            <label>
              {mode === "recover" ? "Nueva contraseña" : "Contraseña"}
              <input
                name="password"
                type="password"
                minLength={10}
                maxLength={256}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                required
                placeholder="Al menos 10 caracteres"
              />
            </label>
            {error && (
              <div className="ws-error" role="alert">
                {error}
              </div>
            )}
            <button className="ws-primary" disabled={busy}>
              {busy
                ? "Un momento…"
                : mode === "register"
                  ? "Crear cuenta"
                  : mode === "recover"
                    ? "Recuperar cuenta"
                    : "Entrar a mi espacio"}
              <ArrowUpRight size={17} />
            </button>
            <button
              type="button"
              className="ws-link"
              onClick={() => {
                setMode(mode === "register" ? "login" : "register");
                setError("");
              }}
            >
              {mode === "register" ? "Ya tengo una cuenta" : "Crear una cuenta"}
            </button>
            {mode !== "register" && (
              <button
                type="button"
                className="ws-link"
                onClick={() => {
                  setMode(mode === "recover" ? "login" : "recover");
                  setError("");
                }}
              >
                {mode === "recover"
                  ? "Volver al acceso"
                  : "He olvidado mi contraseña"}
              </button>
            )}
            <div className="ws-local-note">
              <span className="ws-dot" /> Versión local · Los datos se guardan
              en este ordenador.
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
