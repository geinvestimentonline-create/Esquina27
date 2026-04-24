import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import {
  LogIn, LogOut, Coffee, RotateCcw,
  Clock, MapPin, Navigation, Loader2, Settings, X,
  RefreshCw, Users, ShieldCheck, Timer, AlertTriangle,
  Trash2, Pencil, Check, Download, UserX, BarChart2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

// ─── Types ────────────────────────────────────────────────────────────────────
interface QrData {
  token: string;
  qrData: string;
  expiresInMs: number;
  hasLocation: boolean;
  radiusMeters: number;
}

interface CompanyConfig {
  lat: number | null;
  lng: number | null;
  radiusMeters: number;
  updatedAt: string;
}

interface TimeRecord {
  id: number;
  type: string;
  recordedAt: string;
  status: string;
  notes?: string;
  userName?: string;
  userId?: number;
}

interface UserItem { id: number; name: string; }

interface ReportDay { date: string; records: number; workedMinutes: number | null; complete: boolean; overtime: boolean; }
interface ReportUser { userId: number; name: string; days: ReportDay[]; totalMinutes: number; }

function fmtMinutes(m: number): string {
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${h}h${String(min).padStart(2, "0")}`;
}

// ─── API helpers ──────────────────────────────────────────────────────────────
async function apiFetch<T>(url: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "include", ...opts });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || `Erro ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function getLocation(timeoutMs = 4000): Promise<{ lat: number; lng: number } | null> {
  return new Promise(resolve => {
    if (!navigator.geolocation) { resolve(null); return; }
    const timer = setTimeout(() => resolve(null), timeoutMs);
    navigator.geolocation.getCurrentPosition(
      pos => { clearTimeout(timer); resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
      () => { clearTimeout(timer); resolve(null); },
      { timeout: timeoutMs, maximumAge: 30000 }
    );
  });
}

// ─── Type logic ───────────────────────────────────────────────────────────────
const TYPE_META: Record<string, { label: string; verb: string; icon: React.ReactNode; color: string; bg: string }> = {
  entrada:          { label: "Entrada",          verb: "Registrar Entrada",          icon: <LogIn size={22} />,     color: "text-emerald-400", bg: "bg-emerald-600 hover:bg-emerald-700" },
  intervalo_inicio: { label: "Início Intervalo", verb: "Iniciar Intervalo",          icon: <Coffee size={22} />,    color: "text-amber-400",   bg: "bg-amber-600 hover:bg-amber-700" },
  intervalo_fim:    { label: "Fim Intervalo",    verb: "Retornar do Intervalo",      icon: <RotateCcw size={22} />, color: "text-blue-400",    bg: "bg-blue-600 hover:bg-blue-700" },
  saida:            { label: "Saída",            verb: "Registrar Saída",            icon: <LogOut size={22} />,    color: "text-red-400",     bg: "bg-red-600 hover:bg-red-700" },
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  ok:              { label: "OK",             color: "text-emerald-400" },
  fora_do_local:   { label: "Fora do local",  color: "text-amber-400" },
  sem_localizacao: { label: "Sem GPS",        color: "text-muted-foreground" },
};

function nextType(todayRecords: TimeRecord[]): string {
  if (todayRecords.length === 0) return "entrada";
  const last = todayRecords[todayRecords.length - 1].type;
  if (last === "entrada")          return "intervalo_inicio";
  if (last === "intervalo_inicio") return "intervalo_fim";
  if (last === "intervalo_fim")    return "saida";
  return "entrada"; // after saída → next entry (overtime / next day)
}

// ─── Live clock ───────────────────────────────────────────────────────────────
function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const iv = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(iv);
  }, []);
  return now;
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function PontoPage() {
  const { isMaster } = useAuth();
  const [showAdmin, setShowAdmin] = useState(false);
  const now = useClock();

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Ponto</h1>
          <p className="text-muted-foreground text-sm">
            {format(now, "EEEE, dd 'de' MMMM", { locale: ptBR })}
          </p>
        </div>
        {isMaster && (
          <button
            type="button"
            onClick={() => setShowAdmin(v => !v)}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-border/30 transition-colors"
          >
            {showAdmin ? <X size={18} /> : <Settings size={18} />}
          </button>
        )}
      </div>

      {showAdmin && isMaster ? (
        <AdminView onClose={() => setShowAdmin(false)} />
      ) : (
        <ClockInView />
      )}
    </div>
  );
}

// ─── Employee clock-in view ────────────────────────────────────────────────────
function ClockInView() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const now = useClock();
  const [loading, setLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<{ dist: number; inside: boolean } | null>(null);
  const [gpsChecking, setGpsChecking] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const { data: todayRecords = [], isLoading: loadingRecords } = useQuery<TimeRecord[]>({
    queryKey: ["ponto-today"],
    queryFn: () => apiFetch("/api/ponto/my-records?days=1"),
    refetchInterval: 30000,
  });

  const { data: cfg } = useQuery<CompanyConfig>({
    queryKey: ["ponto-config"],
    queryFn: () => apiFetch("/api/ponto/config"),
  });

  const today = new Date().toDateString();
  const todayOnly = todayRecords.filter(r => new Date(r.recordedAt).toDateString() === today);
  const todayAsc = [...todayOnly].sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());
  const type = nextType(todayAsc);
  const meta = TYPE_META[type];

  // Poll GPS distance if location configured
  useEffect(() => {
    if (!cfg?.lat) { setGpsStatus(null); return; }
    let cancelled = false;

    async function check() {
      setGpsChecking(true);
      const loc = await getLocation(5000);
      if (cancelled || !loc || !cfg?.lat || !cfg.lng) {
        if (!cancelled) setGpsChecking(false);
        return;
      }
      const R = 6371000;
      const dLat = (loc.lat - cfg.lat) * Math.PI / 180;
      const dLng = (loc.lng - cfg.lng) * Math.PI / 180;
      const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(cfg.lat * Math.PI / 180) * Math.cos(loc.lat * Math.PI / 180) *
        Math.sin(dLng / 2) ** 2;
      const dist = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
      if (!cancelled) {
        setGpsStatus({ dist, inside: dist <= cfg.radiusMeters });
        setGpsChecking(false);
      }
    }

    check();
    const iv = setInterval(check, 20000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [cfg?.lat, cfg?.lng, cfg?.radiusMeters]);

  async function register() {
    setLoading(true);
    try {
      const loc = await getLocation(6000);
      if (!loc) {
        toast({ title: "GPS não disponível", description: "Ative a localização no celular e tente novamente.", variant: "destructive" });
        return;
      }
      const data = await apiFetch<{ ok: boolean; message: string; distance: number }>(
        "/api/ponto/geofence",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type, lat: loc.lat, lng: loc.lng }),
        }
      );
      toast({ title: data.message, description: `${format(now, "HH:mm")} — a ${data.distance}m da empresa` });
      qc.invalidateQueries({ queryKey: ["ponto-today"] });
      qc.invalidateQueries({ queryKey: ["ponto-admin"] });
    } catch (err: unknown) {
      toast({ title: "Não foi possível registrar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  const locationConfigured = !!cfg?.lat;
  const canRegister = !locationConfigured || gpsStatus?.inside;

  return (
    <div className="space-y-4">
      {/* Big clock */}
      <div className="bg-card border border-card-border rounded-2xl p-6 text-center space-y-1">
        <p className="font-mono text-6xl font-bold tracking-tight text-foreground tabular-nums">
          {format(now, "HH:mm")}
        </p>
        <p className="font-mono text-lg text-muted-foreground tabular-nums">
          {format(now, "ss")}s
        </p>
      </div>

      {/* GPS status badge */}
      {locationConfigured && (
        <div className={cn(
          "flex items-center gap-2 rounded-xl px-4 py-3 text-sm border",
          gpsChecking
            ? "border-border bg-card text-muted-foreground"
            : gpsStatus?.inside
              ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-400"
              : gpsStatus
                ? "border-amber-500/30 bg-amber-500/5 text-amber-400"
                : "border-border bg-card text-muted-foreground"
        )}>
          {gpsChecking
            ? <Loader2 size={16} className="animate-spin shrink-0" />
            : <Navigation size={16} className="shrink-0" />
          }
          <span>
            {gpsChecking
              ? "Verificando sua localização..."
              : gpsStatus?.inside
                ? `Você está na empresa (${gpsStatus.dist}m)`
                : gpsStatus
                  ? `Você está a ${gpsStatus.dist}m — fora do raio de ${cfg?.radiusMeters}m`
                  : "Aguardando GPS..."
            }
          </span>
        </div>
      )}

      {/* Main action button */}
      <button
        type="button"
        onClick={register}
        disabled={loading || (locationConfigured && !canRegister)}
        className={cn(
          "w-full rounded-2xl p-6 flex flex-col items-center gap-3 transition-all text-white font-semibold",
          "disabled:opacity-40 disabled:cursor-not-allowed",
          canRegister || !locationConfigured
            ? meta.bg
            : "bg-muted text-muted-foreground"
        )}
      >
        {loading
          ? <Loader2 size={32} className="animate-spin" />
          : <span className={canRegister || !locationConfigured ? "text-white" : meta.color}>{meta.icon}</span>
        }
        <span className="text-xl">
          {loading ? "Registrando..." : meta.verb}
        </span>
        {locationConfigured && !gpsStatus && !gpsChecking && (
          <span className="text-sm font-normal opacity-70">Aguardando GPS para liberar</span>
        )}
        {locationConfigured && gpsStatus && !gpsStatus.inside && (
          <span className="text-sm font-normal opacity-70">Aproxime-se da empresa para registrar</span>
        )}
      </button>

      {/* Today's records */}
      {loadingRecords ? null : todayOnly.length > 0 ? (
        <div className="bg-card border border-card-border rounded-xl p-4 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Hoje</p>
          <div className="space-y-2">
            {todayOnly.map(r => {
              const tl = TYPE_META[r.type];
              const sl = STATUS_LABELS[r.status] ?? STATUS_LABELS.ok;
              return (
                <div key={r.id} className="flex items-center gap-2 text-sm">
                  <span className={tl?.color}>{tl?.icon}</span>
                  <span className="text-foreground">{tl?.label}</span>
                  <span className="text-muted-foreground ml-auto font-mono">{format(parseISO(r.recordedAt), "HH:mm")}</span>
                  {r.status !== "ok" && <span className={cn("text-xs", sl.color)}>{sl.label}</span>}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="text-center py-4 text-muted-foreground text-sm">
          <Clock size={28} className="mx-auto mb-2 opacity-30" />
          <p>Nenhum registro hoje</p>
        </div>
      )}

      {/* History toggle */}
      <button
        type="button"
        className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors py-2"
        onClick={() => setShowHistory(v => !v)}
      >
        {showHistory ? "Ocultar histórico" : "Ver histórico dos últimos 7 dias"}
      </button>

      {showHistory && <HistoryList />}
    </div>
  );
}

// ─── History list ─────────────────────────────────────────────────────────────
function HistoryList() {
  const { data: records = [], isLoading } = useQuery<TimeRecord[]>({
    queryKey: ["ponto-7d"],
    queryFn: () => apiFetch("/api/ponto/my-records?days=7"),
  });

  const byDay = records.reduce<Record<string, TimeRecord[]>>((acc, r) => {
    const day = r.recordedAt.slice(0, 10);
    if (!acc[day]) acc[day] = [];
    acc[day].push(r);
    return acc;
  }, {});

  if (isLoading) return <div className="text-center text-muted-foreground text-sm py-4">Carregando...</div>;

  return (
    <div className="space-y-3">
      {Object.entries(byDay).sort(([a], [b]) => b.localeCompare(a)).map(([day, recs]) => (
        <div key={day} className="bg-card border border-card-border rounded-xl p-4 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase">
            {format(parseISO(day), "EEEE, dd/MM", { locale: ptBR })}
          </p>
          {recs.map(r => {
            const tl = TYPE_META[r.type];
            const sl = STATUS_LABELS[r.status] ?? STATUS_LABELS.ok;
            return (
              <div key={r.id} className="flex items-center gap-2 text-sm">
                <span className={tl?.color}>{tl?.icon}</span>
                <span className="text-foreground">{tl?.label}</span>
                <span className="text-muted-foreground ml-auto font-mono">{format(parseISO(r.recordedAt), "HH:mm")}</span>
                <span className={cn("text-xs", sl.color)}>{sl.label}</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ─── Admin view (master only) ─────────────────────────────────────────────────
function AdminView({ onClose }: { onClose: () => void }) {
  const [activeTab, setActiveTab] = useState<"equipe" | "relatorio" | "qr" | "local">("equipe");

  const TAB_LABELS: Record<string, string> = { equipe: "Equipe", relatorio: "Relatório", qr: "QR Code", local: "Localização" };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-1 bg-card border border-card-border rounded-xl p-1">
        {(["equipe", "relatorio", "qr", "local"] as const).map(t => (
          <button
            key={t} type="button" onClick={() => setActiveTab(t)}
            className={cn(
              "text-[11px] py-2 px-1 rounded-lg font-medium transition-colors",
              activeTab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {activeTab === "equipe" && <TeamPanel />}
      {activeTab === "relatorio" && <RelatorioPanel />}
      {activeTab === "qr" && <QRPanel />}
      {activeTab === "local" && <LocationPanel onDone={onClose} />}
    </div>
  );
}

// ─── Team panel ────────────────────────────────────────────────────────────────
function TeamPanel() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTime, setEditTime] = useState("");
  const [editType, setEditType] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [exportStart, setExportStart] = useState(() => {
    const d = new Date(); d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [exportEnd, setExportEnd] = useState(new Date().toISOString().slice(0, 10));

  const { data: records = [], isLoading } = useQuery<TimeRecord[]>({
    queryKey: ["ponto-admin", date],
    queryFn: () => apiFetch(`/api/ponto/admin?date=${date}`),
    refetchInterval: 30000,
  });

  const { data: allUsers = [] } = useQuery<UserItem[]>({
    queryKey: ["ponto-all-users"],
    queryFn: () => apiFetch("/api/ponto/all-users"),
  });

  const usersWithRecords = new Set(records.map(r => r.userId));
  const absentUsers = allUsers.filter(u => !usersWithRecords.has(u.id));

  const byUser = records.reduce<Record<string, { name: string; records: TimeRecord[] }>>((acc, r) => {
    const key = String(r.userId);
    if (!acc[key]) acc[key] = { name: r.userName ?? "", records: [] };
    acc[key].records.push(r);
    return acc;
  }, {});

  async function deleteRecord(id: number) {
    try {
      await apiFetch(`/api/ponto/records/${id}`, { method: "DELETE" });
      setConfirmDeleteId(null);
      qc.invalidateQueries({ queryKey: ["ponto-admin", date] });
      toast({ title: "Registro excluído" });
    } catch (e: unknown) {
      toast({ title: "Erro ao excluir", description: (e as Error).message, variant: "destructive" });
    }
  }

  async function saveEdit(r: TimeRecord) {
    try {
      // Build date string from LOCAL date of the record, combine with the
      // user-entered LOCAL time, then let Date parse it as local time → UTC
      const localDate = format(parseISO(r.recordedAt), "yyyy-MM-dd");
      const localDt = new Date(`${localDate}T${editTime}:00`);
      await apiFetch(`/api/ponto/records/${r.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: editType || r.type,
          recordedAt: localDt.toISOString(),
        }),
      });
      setEditingId(null);
      qc.invalidateQueries({ queryKey: ["ponto-admin", date] });
      toast({ title: "Registro atualizado" });
    } catch (e: unknown) {
      toast({ title: "Erro ao salvar", description: (e as Error).message, variant: "destructive" });
    }
  }

  function startEdit(r: TimeRecord) {
    setEditingId(r.id);
    setEditTime(format(parseISO(r.recordedAt), "HH:mm"));
    setEditType(r.type);
    setConfirmDeleteId(null);
  }

  function downloadCsv() {
    const url = `/api/ponto/export?startDate=${exportStart}&endDate=${exportEnd}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = `ponto_${exportStart}_${exportEnd}.csv`;
    a.click();
  }

  return (
    <div className="space-y-4">
      {/* Date + refresh */}
      <div className="flex items-center gap-2">
        <input
          type="date" value={date} onChange={e => setDate(e.target.value)}
          className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm"
        />
        <Button variant="outline" size="icon" onClick={() => qc.invalidateQueries({ queryKey: ["ponto-admin", date] })}>
          <RefreshCw size={14} />
        </Button>
      </div>

      {/* Absent users */}
      {absentUsers.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
          <p className="text-xs font-semibold text-amber-400 flex items-center gap-1.5 mb-2">
            <UserX size={13} /> Sem registro hoje ({absentUsers.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {absentUsers.map(u => (
              <span key={u.id} className="text-xs bg-amber-500/20 text-amber-300 rounded-full px-2 py-0.5">{u.name}</span>
            ))}
          </div>
        </div>
      )}

      {/* Records by user */}
      {isLoading ? (
        <div className="text-center text-muted-foreground py-8 text-sm">Carregando...</div>
      ) : Object.keys(byUser).length === 0 ? (
        <div className="text-center py-8 text-muted-foreground text-sm">
          <Users size={32} className="mx-auto mb-2 opacity-30" />
          <p>Nenhum registro nesta data</p>
        </div>
      ) : (
        Object.entries(byUser).map(([uid, { name, records: userRecs }]) => (
          <div key={uid} className="bg-card border border-card-border rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">
                {name[0]?.toUpperCase()}
              </div>
              <p className="font-semibold text-foreground text-sm">{name}</p>
              <span className="ml-auto text-xs text-muted-foreground">{userRecs.length} reg.</span>
            </div>
            <div className="space-y-1 pt-1 border-t border-border/50">
              {userRecs.map(r => {
                const tl = TYPE_META[r.type];
                const sl = STATUS_LABELS[r.status] ?? STATUS_LABELS.ok;
                const isEditing = editingId === r.id;
                return (
                  <div key={r.id} className="flex items-center gap-1.5 text-sm py-0.5">
                    <span className={tl?.color}>{tl?.icon}</span>
                    {isEditing ? (
                      <>
                        <select
                          value={editType}
                          onChange={e => setEditType(e.target.value)}
                          className="bg-background border border-border rounded px-1 py-0.5 text-xs"
                        >
                          <option value="entrada">Entrada</option>
                          <option value="intervalo_inicio">Saída Almoço</option>
                          <option value="intervalo_fim">Retorno Almoço</option>
                          <option value="saida">Saída</option>
                        </select>
                        <input
                          type="time" value={editTime} onChange={e => setEditTime(e.target.value)}
                          className="bg-background border border-border rounded px-1 py-0.5 text-xs font-mono w-20"
                        />
                        <button onClick={() => saveEdit(r)} className="text-emerald-400 hover:text-emerald-300 ml-auto"><Check size={13} /></button>
                        <button onClick={() => setEditingId(null)} className="text-muted-foreground hover:text-foreground"><X size={13} /></button>
                      </>
                    ) : confirmDeleteId === r.id ? (
                      <>
                        <span className="text-foreground text-xs">{tl?.label}</span>
                        <span className="ml-auto text-xs text-red-400 font-medium">Excluir?</span>
                        <button
                          onClick={() => deleteRecord(r.id)}
                          className="text-xs bg-red-500 text-white rounded px-1.5 py-0.5 hover:bg-red-600"
                        >Sim</button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-xs text-muted-foreground hover:text-foreground"
                        ><X size={13} /></button>
                      </>
                    ) : (
                      <>
                        <span className="text-foreground text-xs">{tl?.label}</span>
                        {r.status !== "ok" && <AlertTriangle size={11} className={cn(sl.color)} />}
                        <button onClick={() => startEdit(r)} className="text-muted-foreground hover:text-primary ml-auto"><Pencil size={12} /></button>
                        <span className="text-muted-foreground font-mono text-xs w-10 text-right">{format(parseISO(r.recordedAt), "HH:mm")}</span>
                        <button onClick={() => setConfirmDeleteId(r.id)} className="text-muted-foreground hover:text-red-400"><Trash2 size={12} /></button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}

      {/* CSV Export */}
      <div className="bg-card border border-card-border rounded-xl p-4 space-y-3">
        <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
          <Download size={13} /> Exportar CSV
        </p>
        <div className="flex gap-2">
          <input type="date" value={exportStart} onChange={e => setExportStart(e.target.value)}
            className="flex-1 bg-background border border-border rounded-lg px-2 py-1.5 text-xs" />
          <input type="date" value={exportEnd} onChange={e => setExportEnd(e.target.value)}
            className="flex-1 bg-background border border-border rounded-lg px-2 py-1.5 text-xs" />
        </div>
        <Button size="sm" className="w-full gap-2" onClick={downloadCsv}>
          <Download size={14} /> Baixar planilha
        </Button>
      </div>
    </div>
  );
}

// ─── Report panel ──────────────────────────────────────────────────────────────
function RelatorioPanel() {
  const [period, setPeriod] = useState<"week" | "month">("week");

  const getRange = () => {
    const end = new Date().toISOString().slice(0, 10);
    const d = new Date();
    if (period === "week") d.setDate(d.getDate() - 6);
    else d.setDate(1);
    return { startDate: d.toISOString().slice(0, 10), endDate: end };
  };

  const range = getRange();

  const { data: report = [], isLoading } = useQuery<ReportUser[]>({
    queryKey: ["ponto-report", period],
    queryFn: () => apiFetch(`/api/ponto/report?startDate=${range.startDate}&endDate=${range.endDate}`),
    refetchInterval: 60000,
  });

  const STANDARD_MINS = 480; // 8h

  return (
    <div className="space-y-4">
      {/* Period toggle */}
      <div className="flex gap-1 bg-background border border-border rounded-xl p-1">
        {(["week", "month"] as const).map(p => (
          <button key={p} type="button" onClick={() => setPeriod(p)}
            className={cn("flex-1 text-xs py-1.5 rounded-lg font-medium transition-colors",
              period === p ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
            {p === "week" ? "Última semana" : "Este mês"}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="text-center text-muted-foreground py-8 text-sm">Carregando...</div>
      ) : report.length === 0 ? (
        <div className="text-center py-10 text-muted-foreground text-sm">
          <BarChart2 size={32} className="mx-auto mb-2 opacity-30" />
          <p>Sem dados no período</p>
        </div>
      ) : (
        report.map(user => {
          const completeDays = user.days.filter(d => d.complete).length;
          const incompleteDays = user.days.filter(d => !d.complete).length;
          const overtimeDays = user.days.filter(d => d.overtime).length;
          const expectedMins = completeDays * STANDARD_MINS;
          const diffMins = user.totalMinutes - expectedMins;
          return (
            <div key={user.userId} className="bg-card border border-card-border rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">
                  {user.name[0]?.toUpperCase()}
                </div>
                <p className="font-semibold text-foreground text-sm">{user.name}</p>
                <span className="ml-auto text-sm font-mono font-bold text-foreground">{fmtMinutes(user.totalMinutes)}</span>
              </div>

              {/* Summary badges */}
              <div className="flex flex-wrap gap-1.5">
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">{completeDays}d completos</span>
                {incompleteDays > 0 && <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400">{incompleteDays}d incompletos</span>}
                {overtimeDays > 0 && <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400">{overtimeDays}d hora extra</span>}
                {diffMins !== 0 && (
                  <span className={cn("text-xs px-2 py-0.5 rounded-full", diffMins > 0 ? "bg-blue-500/15 text-blue-400" : "bg-red-500/15 text-red-400")}>
                    {diffMins > 0 ? "+" : ""}{fmtMinutes(Math.abs(diffMins))} vs padrão
                  </span>
                )}
              </div>

              {/* Per-day breakdown */}
              <div className="space-y-1 pt-1 border-t border-border/50">
                {user.days.map(d => (
                  <div key={d.date} className="flex items-center text-xs gap-2">
                    <span className="text-muted-foreground w-20 shrink-0">{d.date}</span>
                    {d.complete ? (
                      <>
                        <span className="font-mono font-semibold text-foreground">{fmtMinutes(d.workedMinutes!)}</span>
                        {d.overtime && <span className="text-blue-400 text-[10px]">hora extra</span>}
                      </>
                    ) : (
                      <span className="text-amber-400 flex items-center gap-1">
                        <AlertTriangle size={10} /> Incompleto ({d.records} reg.)
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

// ─── QR panel ─────────────────────────────────────────────────────────────────
function QRPanel() {
  const { data: qrData, refetch } = useQuery<QrData>({
    queryKey: ["ponto-qr"],
    queryFn: () => apiFetch("/api/ponto/qr"),
    refetchInterval: 30000,
    staleTime: 0,
  });

  const [countdown, setCountdown] = useState(30);
  useEffect(() => {
    if (!qrData) return;
    setCountdown(Math.ceil(qrData.expiresInMs / 1000));
    const iv = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) { refetch(); return 30; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [qrData?.token, refetch]);

  if (!qrData) return <div className="text-center py-12 text-muted-foreground text-sm">Carregando QR...</div>;

  return (
    <div className="space-y-4">
      <div className="bg-card border border-card-border rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-semibold text-foreground text-sm">QR Code do Ponto</p>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Timer size={12} />
            <span className={cn("font-mono font-bold", countdown <= 5 ? "text-red-400" : "")}>
              {countdown}s
            </span>
          </div>
        </div>
        <div className="flex flex-col items-center gap-4">
          <div className="bg-white p-4 rounded-xl">
            <QRCodeSVG value={qrData.qrData} size={200} level="M" includeMargin={false} />
          </div>
          <p className="font-mono text-2xl font-bold tracking-[0.4em] text-foreground">{qrData.token}</p>
          <div className="w-full h-1.5 bg-border rounded-full overflow-hidden">
            <div
              className={cn("h-full rounded-full transition-all", countdown <= 5 ? "bg-red-500" : "bg-primary")}
              style={{ width: `${(countdown / 30) * 100}%` }}
            />
          </div>
        </div>
      </div>
      <div className="bg-card border border-card-border rounded-xl p-4 text-sm">
        <p className="font-semibold text-foreground flex items-center gap-2 mb-2">
          <ShieldCheck size={14} className="text-primary" /> Anti-fraude
        </p>
        <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
          <li>Código muda a cada <strong className="text-foreground">30 segundos</strong></li>
          <li>Foto salva não funciona para bater o ponto</li>
        </ul>
      </div>
    </div>
  );
}

// ─── Location panel ────────────────────────────────────────────────────────────
function LocationPanel({ onDone }: { onDone: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [radiusInput, setRadiusInput] = useState("200");
  const [mode, setMode] = useState<"gps" | "cep">("gps");

  // CEP state
  const [cep, setCep] = useState("");
  const [numero, setNumero] = useState("");
  const [cepData, setCepData] = useState<{ logradouro: string; bairro: string; localidade: string; uf: string } | null>(null);
  const [cepLoading, setCepLoading] = useState(false);

  // Derived from cepData + numero
  const addressPreview = cepData
    ? [numero && `nº ${numero}`, cepData.logradouro, cepData.bairro, cepData.localidade, cepData.uf].filter(Boolean).join(", ")
    : null;
  const addressComponents = cepData
    ? { street: [numero, cepData.logradouro].filter(Boolean).join(" "), city: cepData.localidade, state: cepData.uf }
    : null;

  const { data: cfg } = useQuery<CompanyConfig>({
    queryKey: ["ponto-config"],
    queryFn: () => apiFetch("/api/ponto/config"),
  });

  async function persist(lat: number, lng: number, description: string) {
    await apiFetch("/api/ponto/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lat, lng, radiusMeters: parseInt(radiusInput) || 200 }),
    });
    toast({ title: "Localização salva!", description: description });
    qc.invalidateQueries({ queryKey: ["ponto-config"] });
    qc.invalidateQueries({ queryKey: ["ponto-qr"] });
    onDone();
  }

  async function saveByGps() {
    setSaving(true);
    try {
      const loc = await getLocation(6000);
      if (!loc) {
        toast({ title: "GPS não disponível", description: "Ative a localização e tente novamente.", variant: "destructive" });
        return;
      }
      await persist(loc.lat, loc.lng, `Raio de ${radiusInput}m — via GPS`);
    } catch (err: unknown) {
      toast({ title: "Erro", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function lookupCep(cepValue: string) {
    const clean = cepValue.replace(/\D/g, "");
    if (clean.length !== 8) return;
    setCepLoading(true);
    setCepData(null);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const data = await res.json() as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
      if (data.erro) {
        toast({ title: "CEP não encontrado", variant: "destructive" });
        return;
      }
      setCepData({
        logradouro: data.logradouro ?? "",
        bairro: data.bairro ?? "",
        localidade: data.localidade ?? "",
        uf: data.uf ?? "",
      });
    } catch {
      toast({ title: "Erro ao buscar CEP", variant: "destructive" });
    } finally {
      setCepLoading(false);
    }
  }

  async function saveByCep() {
    if (!addressPreview || !addressComponents) return;
    setSaving(true);
    try {
      const params = new URLSearchParams({
        street: addressComponents.street,
        city: addressComponents.city,
        state: addressComponents.state,
      });
      const results = await apiFetch<Array<{ lat: string; lon: string; display_name: string }>>(
        `/api/ponto/geocode?${params}`
      );
      if (!results.length) {
        toast({ title: "Endereço não encontrado", description: "Verifique o CEP e o número, ou use o GPS.", variant: "destructive" });
        return;
      }
      const { lat, lon, display_name } = results[0];
      await persist(parseFloat(lat), parseFloat(lon), display_name.split(",").slice(0, 3).join(","));
    } catch (err: unknown) {
      toast({ title: "Erro ao buscar coordenadas", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function clearLocation() {
    try {
      await apiFetch("/api/ponto/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: null, lng: null, radiusMeters: 200 }),
      });
      toast({ title: "Localização removida — GPS desativado" });
      qc.invalidateQueries({ queryKey: ["ponto-config"] });
      qc.invalidateQueries({ queryKey: ["ponto-qr"] });
    } catch (err: unknown) {
      toast({ title: "Erro", description: (err as Error).message, variant: "destructive" });
    }
  }

  const formatCep = (v: string) => {
    const d = v.replace(/\D/g, "").slice(0, 8);
    return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
  };

  return (
    <div className="bg-card border border-card-border rounded-xl p-4 space-y-4">
      <div>
        <p className="font-semibold text-foreground text-sm flex items-center gap-2">
          <MapPin size={14} className="text-primary" /> Localização da empresa
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          Funcionários precisarão estar dentro do raio configurado para bater o ponto.
        </p>
      </div>

      {cfg?.lat && (
        <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-500/10 rounded-lg px-3 py-2">
          <Navigation size={12} />
          Localização configurada — {cfg.radiusMeters}m de raio
        </div>
      )}

      {/* Mode selector */}
      <div className="flex gap-1 bg-background border border-border rounded-lg p-1">
        <button
          type="button"
          onClick={() => setMode("gps")}
          className={cn("flex-1 text-xs py-1.5 rounded-md font-medium transition-colors",
            mode === "gps" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          Minha localização (GPS)
        </button>
        <button
          type="button"
          onClick={() => setMode("cep")}
          className={cn("flex-1 text-xs py-1.5 rounded-md font-medium transition-colors",
            mode === "cep" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          Buscar por CEP
        </button>
      </div>

      {/* Radius */}
      <div className="flex items-center gap-2">
        <label className="text-xs text-muted-foreground whitespace-nowrap">Raio (m):</label>
        <input
          type="number" value={radiusInput}
          onChange={e => setRadiusInput(e.target.value)}
          className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm"
          min="50" max="2000"
        />
      </div>

      {mode === "gps" ? (
        <div className="flex gap-2">
          <Button className="flex-1 gap-2" onClick={saveByGps} disabled={saving}>
            <Navigation size={14} />
            {saving ? "Salvando..." : "Usar minha localização agora"}
          </Button>
          {cfg?.lat && (
            <Button variant="outline" className="border-destructive/30 text-destructive" onClick={clearLocation}>
              Remover
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">CEP</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="00000-000"
                  value={cep}
                  onChange={e => {
                    const formatted = formatCep(e.target.value);
                    setCep(formatted);
                    setCepData(null);
                    if (formatted.replace(/\D/g, "").length === 8) {
                      lookupCep(formatted);
                    }
                  }}
                  className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono"
                  maxLength={9}
                />
                <Button
                  variant="outline"
                  onClick={() => lookupCep(cep)}
                  disabled={cepLoading || cep.replace(/\D/g, "").length !== 8}
                >
                  {cepLoading ? <Loader2 size={14} className="animate-spin" /> : "Buscar"}
                </Button>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Número</label>
              <input
                type="text"
                placeholder="Ex: 142"
                value={numero}
                onChange={e => setNumero(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>

          {addressPreview && !cepLoading && (
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2 text-xs text-emerald-400">
              <p className="font-semibold mb-0.5">Endereço encontrado:</p>
              <p className="text-emerald-300">{addressPreview}</p>
            </div>
          )}

          <div className="flex gap-2">
            <Button
              className="flex-1 gap-2"
              onClick={saveByCep}
              disabled={saving || !addressPreview}
            >
              <MapPin size={14} />
              {saving ? "Buscando coordenadas..." : "Salvar este endereço"}
            </Button>
            {cfg?.lat && (
              <Button variant="outline" className="border-destructive/30 text-destructive" onClick={clearLocation}>
                Remover
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground text-center">
            Digite o CEP para buscar o endereço automaticamente
          </p>
        </div>
      )}
    </div>
  );
}
