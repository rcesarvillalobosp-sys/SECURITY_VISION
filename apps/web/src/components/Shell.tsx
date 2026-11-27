import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router";
import { useAuth } from "../lib/auth";
import { fmtTime, MISSING_LABEL } from "../lib/format";
import { live, useLiveVersion, type LiveEvent } from "../lib/live";

interface NavItem { to: string; label: string; icon?: string; perm?: string }
const NAV: NavItem[] = [
  { to: "/", label: "Panel", icon: "M3 13h8V3H3zm10 8h8V11h-8zM3 21h8v-6H3zm10-18v6h8V3z" },
  { to: "/monitor", label: "Monitoreo", icon: "M4 5h16v11H4zM8 20h8M12 16v4" },
  { to: "/incidents", label: "Incidentes", icon: "M12 3 2 20h20zM12 10v4m0 3h.01" },
  { to: "/reports", label: "Reportes", icon: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5", perm: "reports:read" },
];
/** Administración: solo se muestra lo que el rol permite (el servidor lo vuelve a comprobar). */
const ADMIN: NavItem[] = [
  { to: "/admin/cameras", label: "Cámaras y zonas", icon: "M3 7h12v10H3zM15 10l6-3v10l-6-3", perm: "cameras:write" },
  { to: "/admin/profiles", label: "Perfiles EPP", icon: "M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6zM9 12l2 2 4-4", perm: "rules:write" },
  { to: "/admin/models", label: "Modelos", icon: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 18l9 5 9-5", perm: "cameras:read" },
  { to: "/admin/alerts", label: "Alertas", icon: "M18 16V11a6 6 0 1 0-12 0v5l-2 2h16zM10 21h4", perm: "alerts:write" },
  { to: "/admin/users", label: "Usuarios", icon: "M16 19v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 19v-1a3 3 0 0 0-2-2.8M17 5.3a3 3 0 0 1 0 5.4", perm: "users:read" },
  { to: "/admin/audit", label: "Auditoría", icon: "M4 4h16v16H4zM8 9h8M8 13h8M8 17h4", perm: "audit:read" },
];

/** Canales del grabador: cada sección es un canal con su número, como en un DVR. */
function Channels({ items, start, small }: { items: NavItem[]; start: number; small?: boolean }) {
  return (
    <>
      {items.map((n, i) => (
        <NavLink key={n.to} to={n.to} end={n.to === "/"} title={n.label}
          className={({ isActive }) => `ch ${small ? "ch-sm" : ""} ${isActive ? "ch-on" : ""}`}>
          <span className="ch-n">CH{String(start + i).padStart(2, "0")}</span><span className="ch-l">{n.label}</span>
        </NavLink>
      ))}
    </>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return <span className="osd-clock num">{now.toLocaleDateString("sv-SE")} {now.toLocaleTimeString("es-ES")}</span>;
}

function ConnState() {
  useLiveVersion();
  const s = live.state;
  const color = s === "open" ? "bg-ok" : s === "connecting" ? "bg-review" : "bg-alert";
  const label = s === "open" ? "En vivo" : s === "connecting" ? "Conectando" : "Sin conexión";
  return (
    <span className="flex items-center gap-2 text-xs text-ink-300" title="Conexión de datos en vivo">
      <span className={`rec-dot ${color}`} /><span className="osd-rec">{s === "open" ? "REC" : "STBY"}</span>{label}
    </span>
  );
}

/** Alertas instantáneas: incidente confirmado -> aviso emergente. */
function AlertToasts() {
  const [toasts, setToasts] = useState<LiveEvent[]>([]);
  const navigate = useNavigate();
  useEffect(() => live.onEvent((e) => {
    if (e.event !== "incident.confirmed.v1") return;
    setToasts((t) => [e, ...t].slice(0, 4));
    window.setTimeout(() => setToasts((t) => t.filter((x) => x !== e)), 12000);
  }), []);
  if (!toasts.length) return null;
  return (
    <div className="fixed top-14 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" role="alert" aria-live="assertive">
      {toasts.map((t) => (
        <button key={t.receivedAt} onClick={() => t.data.incident_id && navigate(`/incidents/${t.data.incident_id}`)}
          className="panel pulse-alert flex flex-col items-start border-alert/70 bg-ink-850 px-3 py-2 text-left">
          <span className="label !text-alert">Incidente confirmado</span>
          <span className="text-sm">{MISSING_LABEL[String(t.data.violation_type)] ?? String(t.data.violation_type)}
            {" "}· confianza {Number(t.data.confidence ?? 0).toFixed(2)}</span>
          <span className="num text-xs text-ink-400">{fmtTime(String(t.data.confirmed_at))}</span>
        </button>
      ))}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { me, logout, can } = useAuth();
  const main = NAV.filter((n) => !n.perm || can(n.perm));
  const admin = ADMIN.filter((n) => !n.perm || can(n.perm));
  useEffect(() => {
    live.start();
  }, []);
  return (
    <div className="grid-bg flex h-full min-h-0 flex-col">
      <header className="osd-bar">
        <nav className="osd-ch" aria-label="Navegación principal">
          <Channels items={main} start={1} />
        </nav>
          {admin.length > 0 && (
            <details className="cfg">
              <summary className="ch ch-sm"><span className="ch-n">CFG</span><span className="ch-l">Configuración</span></summary>
              <div className="cfg-menu" onClick={(e) => (e.currentTarget.parentElement as HTMLDetailsElement).open = false}>
                <Channels items={admin} start={main.length + 1} small />
              </div>
            </details>
          )}
        <div className="osd-right">
          <ConnState />
          <Clock />
          <NavLink to="/account" className="osd-user" title="Mi cuenta">{me?.email}</NavLink>
          <button onClick={logout} className="osd-out">Salir</button>
        </div>
      </header>
      <main className="relative z-[1] min-h-0 flex-1 overflow-auto p-3 sm:p-5">{children}</main>
      <div className="osd-mark" aria-hidden>SECURITY VISION<small>EPP · VIDEO IP</small></div>
      <AlertToasts />
    </div>
  );
}
