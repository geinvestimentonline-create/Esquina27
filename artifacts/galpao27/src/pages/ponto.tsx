import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import {
  LogIn, LogOut, Coffee, RotateCcw, QrCode,
  Clock, AlertTriangle, MapPin, RefreshCw, Users,
  ShieldCheck, Timer, Settings, CheckCircle2, Navigation, Loader2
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

// ─── API helpers ──────────────────────────────────────────────────────────────
async function apiFetch<T>(url: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "include", ...opts });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || `Erro ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function getLocation(timeoutMs = 3000): Promise<{ lat: number; lng: number } | null> {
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

// ─── Labels ──────────────────────────────────────────────────────────────────
const TYPE_LABELS: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  entrada:          { label: "Entrada",           icon: <LogIn size={16} />,     color: "text-emerald-400" },
  saida:            { label: "Saída",              icon: <LogOut size={16} />,    color: "text-red-400" },
  intervalo_inicio: { label: "Início intervalo",   icon: <Coffee size={16} />,    color: "text-amber-400" },
  intervalo_fim:    { label: "Fim intervalo",      icon: <RotateCcw size={16} />, color: "text-blue-400" },
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  ok:              { label: "OK",               color: "text-emerald-400" },
  fora_do_local:   { label: "Fora do local",    color: "text-amber-400" },
  sem_localizacao: { label: "Sem localização",  color: "text-muted-foreground" },
};

// ─── Main page ────────────────────────────────────────────────────────────────
type Tab = "bater" | "qr" | "historico" | "admin";

export default function PontoPage() {
  const { isMaster } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("bater");

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Controle de Ponto</h1>
        <p className="text-muted-foreground text-sm">Registre entrada, saída e intervalos</p>
      </div>

      <div className="flex gap-1 bg-card border border-card-border rounded-xl p-1">
        <TabBtn active={activeTab === "bater"} onClick={() => setActiveTab("bater")}>
          <Clock size={14} /> Bater ponto
        </TabBtn>
        <TabBtn active={activeTab === "qr"} onClick={() => setActiveTab("qr")}>
          <QrCode size={14} /> QR code
        </TabBtn>
        <TabBtn active={activeTab === "historico"} onClick={() => setActiveTab("historico")}>
          <Clock size={14} /> Histórico
        </TabBtn>
        {isMaster && (
          <TabBtn active={activeTab === "admin"} onClick={() => setActiveTab("admin")}>
            <Users size={14} /> Equipe
          </TabBtn>
        )}
      </div>

      {activeTab === "bater"    && <ClockInPanel />}
      {activeTab === "qr"       && <QRPanel />}
      {activeTab === "historico" && <MyHistoryPanel />}
      {activeTab === "admin"    && isMaster && <AdminPanel />}
    </div>
  );
}

function TabBtn({ active, onClick, children }: {
  active: boolean; onClick: () => void; children: React.ReactNode;
}) {
  return (
    <button
      type="button" onClick={onClick}
      className={cn(
        "flex-1 flex items-center justify-center gap-1.5 text-xs py-2 px-2 rounded-lg font-medium transition-colors",
        active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

// ─── Clock-in panel ───────────────────────────────────────────────────────────
function ClockInPanel() {
  const { toast } = useToast();
  const [selectedType, setSelectedType] = useState("entrada");
  const [scanning, setScanning] = useState(false);
  const [manualToken, setManualToken] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [loading, setLoading] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<{ dist: number; inside: boolean } | null>(null);
  const scannerRef = useRef<HTMLDivElement>(null);
  const html5QrRef = useRef<unknown>(null);
  const qc = useQueryClient();

  const { data: qrCfg } = useQuery<QrData>({
    queryKey: ["ponto-qr"],
    queryFn: () => apiFetch("/api/ponto/qr"),
    staleTime: 0,
  });

  const { data: myRecords = [] } = useQuery<TimeRecord[]>({
    queryKey: ["ponto-my-records"],
    queryFn: () => apiFetch("/api/ponto/my-records?days=1"),
    refetchInterval: 30000,
  });

  // Live GPS distance indicator (poll every 15s if location configured)
  useEffect(() => {
    if (!qrCfg?.hasLocation) { setGpsStatus(null); return; }
    let cancelled = false;
    async function poll() {
      const loc = await getLocation(4000);
      if (cancelled || !loc) return;
      // we need cfg lat/lng — fetch from config endpoint
      const cfg = await apiFetch<CompanyConfig>("/api/ponto/config").catch(() => null);
      if (!cfg?.lat || !cfg.lng || cancelled) return;
      const R = 6371000;
      const dLat = (loc.lat - cfg.lat) * Math.PI / 180;
      const dLng = (loc.lng - cfg.lng) * Math.PI / 180;
      const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(cfg.lat * Math.PI / 180) * Math.cos(loc.lat * Math.PI / 180) *
        Math.sin(dLng / 2) ** 2;
      const dist = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
      if (!cancelled) setGpsStatus({ dist, inside: dist <= cfg.radiusMeters });
    }
    poll();
    const iv = setInterval(poll, 15000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [qrCfg?.hasLocation]);

  async function clockInByGps() {
    setGpsLoading(true);
    try {
      const loc = await getLocation(6000);
      if (!loc) {
        toast({ title: "GPS não disponível", description: "Ative a localização e tente novamente.", variant: "destructive" });
        return;
      }
      const data = await apiFetch<{ ok: boolean; message: string; distance: number }>(
        "/api/ponto/geofence",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: selectedType, lat: loc.lat, lng: loc.lng }),
        }
      );
      toast({ title: data.message, description: `Você está a ${data.distance}m da empresa` });
      qc.invalidateQueries({ queryKey: ["ponto-my-records"] });
      qc.invalidateQueries({ queryKey: ["ponto-admin"] });
    } catch (err: unknown) {
      toast({ title: "Não foi possível registrar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setGpsLoading(false);
    }
  }

  async function clockIn(token: string) {
    setLoading(true);
    try {
      const loc = await getLocation();
      const data = await apiFetch<{ ok: boolean; message: string; status: string; locationWarning?: string }>(
        "/api/ponto/clock",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, type: selectedType, lat: loc?.lat, lng: loc?.lng }),
        }
      );
      toast({ title: data.message });
      if (data.locationWarning) {
        toast({ title: "Aviso de localização", description: data.locationWarning, variant: "destructive" });
      }
      qc.invalidateQueries({ queryKey: ["ponto-my-records"] });
      qc.invalidateQueries({ queryKey: ["ponto-admin"] });
    } catch (err: unknown) {
      toast({ title: "Erro", description: (err as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
      setScanning(false);
      setManualToken("");
      setShowManual(false);
      stopScanner();
    }
  }

  async function startScanner() {
    setScanning(true);
    setTimeout(async () => {
      if (!scannerRef.current) return;
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        const scanner = new Html5Qrcode("ponto-qr-reader");
        html5QrRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          async (decoded) => {
            if (decoded.startsWith("GALPAO27:")) {
              const token = decoded.replace("GALPAO27:", "");
              await scanner.stop();
              html5QrRef.current = null;
              await clockIn(token);
            }
          },
          () => {}
        );
      } catch {
        toast({ title: "Câmera indisponível", description: "Use o código manual.", variant: "destructive" });
        setScanning(false);
        setShowManual(true);
      }
    }, 100);
  }

  function stopScanner() {
    if (html5QrRef.current) {
      (html5QrRef.current as { stop: () => Promise<void> }).stop().catch(() => {});
      html5QrRef.current = null;
    }
    setScanning(false);
  }

  useEffect(() => () => { stopScanner(); }, []);

  const todayRecords = myRecords.filter(r =>
    new Date(r.recordedAt).toDateString() === new Date().toDateString()
  );

  const busy = loading || gpsLoading;

  return (
    <div className="space-y-4">
      {/* Type selector */}
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(TYPE_LABELS).map(([type, { label, icon, color }]) => (
          <button
            key={type} type="button" onClick={() => setSelectedType(type)}
            className={cn(
              "flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition-all",
              selectedType === type
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:border-border/60 hover:text-foreground"
            )}
          >
            <span className={selectedType === type ? "text-primary" : color}>{icon}</span>
            {label}
          </button>
        ))}
      </div>

      {/* ── GPS button (primary method when location is configured) ── */}
      {qrCfg?.hasLocation && (
        <div className="space-y-2">
          {/* Distance indicator */}
          {gpsStatus && (
            <div className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-2 text-xs border",
              gpsStatus.inside
                ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-400"
                : "border-amber-500/30 bg-amber-500/5 text-amber-400"
            )}>
              <Navigation size={12} className="shrink-0" />
              {gpsStatus.inside
                ? `Você está dentro da empresa (${gpsStatus.dist}m) — pode registrar pelo GPS`
                : `Você está a ${gpsStatus.dist}m da empresa — fora do raio permitido`
              }
            </div>
          )}

          <Button
            className={cn(
              "w-full h-14 text-base gap-2",
              gpsStatus?.inside
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : ""
            )}
            disabled={busy}
            onClick={clockInByGps}
          >
            {gpsLoading
              ? <Loader2 size={20} className="animate-spin" />
              : <Navigation size={20} />
            }
            {gpsLoading
              ? "Verificando localização..."
              : `Registrar pelo GPS — ${TYPE_LABELS[selectedType]?.label}`
            }
          </Button>

          <div className="relative flex items-center gap-2">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted-foreground">ou</span>
            <div className="flex-1 h-px bg-border" />
          </div>
        </div>
      )}

      {/* ── QR scanner ── */}
      {scanning ? (
        <div className="space-y-3">
          <div id="ponto-qr-reader" ref={scannerRef} className="rounded-xl overflow-hidden border border-border" />
          <Button variant="outline" className="w-full" onClick={stopScanner}>Cancelar</Button>
        </div>
      ) : (
        <div className="space-y-2">
          <Button
            variant={qrCfg?.hasLocation ? "outline" : "default"}
            className="w-full h-14 text-base gap-2"
            disabled={busy}
            onClick={startScanner}
          >
            <QrCode size={20} />
            {loading ? "Registrando..." : `Escanear QR — ${TYPE_LABELS[selectedType]?.label}`}
          </Button>
          <button
            type="button"
            className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors py-2"
            onClick={() => setShowManual(v => !v)}
          >
            Câmera não funciona? Digite o código manualmente
          </button>
        </div>
      )}

      {showManual && !scanning && (
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Código de 8 dígitos"
            value={manualToken}
            onChange={e => setManualToken(e.target.value.toUpperCase())}
            className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono tracking-widest text-center"
            maxLength={8}
          />
          <Button disabled={manualToken.length < 6 || busy} onClick={() => clockIn(manualToken)}>
            OK
          </Button>
        </div>
      )}

      {/* Today's records */}
      {todayRecords.length > 0 && (
        <div className="bg-card border border-card-border rounded-xl p-4 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Seus registros de hoje</p>
          <div className="space-y-1.5">
            {todayRecords.map(r => {
              const tl = TYPE_LABELS[r.type];
              const sl = STATUS_LABELS[r.status] ?? STATUS_LABELS.ok;
              return (
                <div key={r.id} className="flex items-center gap-2 text-sm">
                  <span className={tl?.color}>{tl?.icon}</span>
                  <span className="font-medium text-foreground">{tl?.label}</span>
                  <span className="text-muted-foreground ml-auto font-mono">{format(parseISO(r.recordedAt), "HH:mm")}</span>
                  <span className={cn("text-xs", sl.color)}>{sl.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── QR display panel (always available) ──────────────────────────────────────
function QRPanel() {
  const { isMaster } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [showSettings, setShowSettings] = useState(false);
  const [savingLocation, setSavingLocation] = useState(false);
  const [radiusInput, setRadiusInput] = useState("200");

  const { data: qrData, refetch: refetchQr } = useQuery<QrData>({
    queryKey: ["ponto-qr"],
    queryFn: () => apiFetch("/api/ponto/qr"),
    refetchInterval: 30000,
    staleTime: 0,
  });

  const { data: cfg } = useQuery<CompanyConfig>({
    queryKey: ["ponto-config"],
    queryFn: () => apiFetch("/api/ponto/config"),
    enabled: isMaster,
  });

  // Countdown
  const [countdown, setCountdown] = useState(30);
  useEffect(() => {
    if (!qrData) return;
    const initial = Math.ceil(qrData.expiresInMs / 1000);
    setCountdown(initial);
    const iv = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) { refetchQr(); return 30; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [qrData?.token, refetchQr]);

  async function saveLocation() {
    setSavingLocation(true);
    try {
      const loc = await getLocation();
      if (!loc) {
        toast({ title: "Localização não disponível", description: "Ative o GPS e tente novamente.", variant: "destructive" });
        return;
      }
      await apiFetch("/api/ponto/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: loc.lat, lng: loc.lng, radiusMeters: parseInt(radiusInput) || 200 }),
      });
      toast({ title: "Localização da empresa salva!" });
      qc.invalidateQueries({ queryKey: ["ponto-config"] });
      qc.invalidateQueries({ queryKey: ["ponto-qr"] });
      setShowSettings(false);
    } catch (err: unknown) {
      toast({ title: "Erro", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSavingLocation(false);
    }
  }

  async function clearLocation() {
    try {
      await apiFetch("/api/ponto/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: null, lng: null, radiusMeters: 200 }),
      });
      toast({ title: "Localização removida — validação de GPS desativada" });
      qc.invalidateQueries({ queryKey: ["ponto-config"] });
      qc.invalidateQueries({ queryKey: ["ponto-qr"] });
    } catch (err: unknown) {
      toast({ title: "Erro", description: (err as Error).message, variant: "destructive" });
    }
  }

  if (!qrData) {
    return <div className="text-center py-12 text-muted-foreground text-sm">Carregando QR...</div>;
  }

  return (
    <div className="space-y-4">
      {/* QR card */}
      <div className="bg-card border border-card-border rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-semibold text-foreground">QR Code do Ponto</p>
            <p className="text-xs text-muted-foreground">Atualiza automaticamente a cada 30s</p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Timer size={12} />
            <span className={cn("font-mono font-bold", countdown <= 5 ? "text-red-400" : "text-foreground")}>
              {countdown}s
            </span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-4">
          <div className="bg-white p-4 rounded-xl shadow-sm">
            <QRCodeSVG value={qrData.qrData} size={220} level="M" includeMargin={false} />
          </div>
          <div className="text-center">
            <p className="font-mono text-2xl font-bold tracking-[0.4em] text-foreground">
              {qrData.token}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Código para entrada manual</p>
          </div>

          {/* Countdown bar */}
          <div className="w-full h-1.5 bg-border rounded-full overflow-hidden">
            <div
              className={cn("h-full rounded-full transition-all", countdown <= 5 ? "bg-red-500" : "bg-primary")}
              style={{ width: `${(countdown / 30) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {/* Anti-fraud info */}
      <div className="bg-card border border-card-border rounded-xl p-4 space-y-2 text-sm">
        <p className="font-semibold text-foreground flex items-center gap-2">
          <ShieldCheck size={14} className="text-primary" /> Anti-fraude
        </p>
        <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
          <li>Código muda a cada <strong className="text-foreground">30 segundos</strong> — foto não funciona</li>
          <li>Qualquer funcionário pode abrir esta tela e mostrar para colegas</li>
          {qrData.hasLocation
            ? <li><span className="text-emerald-400">Localização ativa</span> — raio de {qrData.radiusMeters}m validado</li>
            : <li>Localização não configurada — GPS não validado</li>
          }
        </ul>
      </div>

      {/* Location settings (master only) */}
      {isMaster && (
        <div className="bg-card border border-card-border rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowSettings(v => !v)}
            className="w-full flex items-center gap-2 px-4 py-3 text-sm font-medium text-foreground hover:bg-border/20 transition-colors"
          >
            <Settings size={14} className="text-muted-foreground" />
            Configurar localização da empresa
            <span className={cn(
              "ml-auto text-xs px-2 py-0.5 rounded-full",
              qrData.hasLocation ? "bg-emerald-500/20 text-emerald-400" : "bg-muted text-muted-foreground"
            )}>
              {qrData.hasLocation ? "Ativa" : "Desativada"}
            </span>
          </button>

          {showSettings && (
            <div className="px-4 pb-4 space-y-3 border-t border-border/50">
              <p className="text-xs text-muted-foreground pt-3">
                Salva as coordenadas do celular agora como localização da empresa. Funcionários fora do raio serão marcados como "Fora do local".
              </p>
              {cfg?.lat && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <MapPin size={12} className="text-primary" />
                  Salvo: {cfg.lat.toFixed(5)}, {cfg.lng?.toFixed(5)} · raio {cfg.radiusMeters}m
                </div>
              )}
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground whitespace-nowrap">Raio (m):</label>
                <input
                  type="number" value={radiusInput}
                  onChange={e => setRadiusInput(e.target.value)}
                  className="w-20 bg-background border border-border rounded px-2 py-1 text-sm"
                  min="50" max="2000"
                />
              </div>
              <div className="flex gap-2">
                <Button className="flex-1 gap-2" onClick={saveLocation} disabled={savingLocation}>
                  <MapPin size={14} />
                  {savingLocation ? "Salvando..." : "Usar minha localização atual"}
                </Button>
                {cfg?.lat && (
                  <Button variant="outline" className="border-destructive/30 text-destructive" onClick={clearLocation}>
                    Remover
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── My history panel ─────────────────────────────────────────────────────────
function MyHistoryPanel() {
  const { data: records = [], isLoading } = useQuery<TimeRecord[]>({
    queryKey: ["ponto-my-records-7d"],
    queryFn: () => apiFetch("/api/ponto/my-records?days=7"),
    refetchInterval: 60000,
  });

  const byDay = records.reduce<Record<string, TimeRecord[]>>((acc, r) => {
    const day = r.recordedAt.slice(0, 10);
    if (!acc[day]) acc[day] = [];
    acc[day].push(r);
    return acc;
  }, {});

  if (isLoading) return <div className="text-center text-muted-foreground py-8 text-sm">Carregando...</div>;

  if (records.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground text-sm">
        <Clock size={36} className="mx-auto mb-3 opacity-30" />
        <p>Nenhum registro nos últimos 7 dias</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {Object.entries(byDay).sort(([a], [b]) => b.localeCompare(a)).map(([day, dayRecords]) => (
        <div key={day} className="bg-card border border-card-border rounded-xl p-4 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase">
            {format(parseISO(day), "EEEE, dd/MM", { locale: ptBR })}
          </p>
          {dayRecords.map(r => {
            const tl = TYPE_LABELS[r.type];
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

// ─── Admin panel ──────────────────────────────────────────────────────────────
function AdminPanel() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const { data: records = [], isLoading, refetch } = useQuery<TimeRecord[]>({
    queryKey: ["ponto-admin", date],
    queryFn: () => apiFetch(`/api/ponto/admin?date=${date}`),
    refetchInterval: 30000,
  });

  const byUser = records.reduce<Record<string, { name: string; records: TimeRecord[] }>>((acc, r) => {
    const key = String(r.userId);
    if (!acc[key]) acc[key] = { name: r.userName ?? "", records: [] };
    acc[key].records.push(r);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <input
          type="date" value={date} onChange={e => setDate(e.target.value)}
          className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm"
        />
        <Button variant="outline" size="icon" onClick={() => refetch()}>
          <RefreshCw size={14} />
        </Button>
      </div>

      {isLoading ? (
        <div className="text-center text-muted-foreground py-8 text-sm">Carregando...</div>
      ) : Object.keys(byUser).length === 0 ? (
        <div className="text-center py-12 text-muted-foreground text-sm">
          <Users size={36} className="mx-auto mb-3 opacity-30" />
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
              <span className="ml-auto text-xs text-muted-foreground">{userRecs.length} registro(s)</span>
            </div>
            <div className="space-y-1.5 pt-1 border-t border-border/50">
              {userRecs.map(r => {
                const tl = TYPE_LABELS[r.type];
                const sl = STATUS_LABELS[r.status] ?? STATUS_LABELS.ok;
                return (
                  <div key={r.id} className="flex items-center gap-2 text-sm">
                    <span className={tl?.color}>{tl?.icon}</span>
                    <span className="text-foreground">{tl?.label}</span>
                    {r.status !== "ok" && <AlertTriangle size={12} className={cn("ml-0.5", sl.color)} />}
                    <span className="text-muted-foreground ml-auto font-mono">{format(parseISO(r.recordedAt), "HH:mm")}</span>
                    <span className={cn("text-xs", sl.color)}>{sl.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
