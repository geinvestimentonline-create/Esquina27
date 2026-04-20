import { useState, useEffect, useRef, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import {
  LogIn, LogOut, Coffee, RotateCcw, Building2, Lock, QrCode,
  Clock, CheckCircle2, AlertTriangle, MapPin, RefreshCw, Users,
  ChevronDown, ShieldCheck, Timer
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

// ─── Types ───────────────────────────────────────────────────────────────────
interface SessionStatus {
  open: boolean;
  sessionId?: number;
  openedAt?: string;
  openedBy?: string;
  lat?: number;
  lng?: number;
  radiusMeters?: number;
}

interface QrData {
  token: string;
  qrData: string;
  expiresInMs: number;
  sessionId: number;
  openedAt: string;
}

interface TimeRecord {
  id: number;
  type: string;
  recordedAt: string;
  status: string;
  notes?: string;
  userName?: string;
}

// ─── API helpers ─────────────────────────────────────────────────────────────
async function apiFetch<T>(url: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "include", ...opts });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Erro ${res.status}`);
  }
  return res.json();
}

function getLocation(): Promise<{ lat: number; lng: number } | null> {
  return new Promise(resolve => {
    if (!navigator.geolocation) { resolve(null); return; }
    const timer = setTimeout(() => resolve(null), 2000);
    navigator.geolocation.getCurrentPosition(
      pos => { clearTimeout(timer); resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
      () => { clearTimeout(timer); resolve(null); },
      { timeout: 2000, maximumAge: 30000 }
    );
  });
}

// ─── Labels ──────────────────────────────────────────────────────────────────
const TYPE_LABELS: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  entrada: { label: "Entrada", icon: <LogIn size={16} />, color: "text-emerald-400" },
  saida: { label: "Saída", icon: <LogOut size={16} />, color: "text-red-400" },
  intervalo_inicio: { label: "Início intervalo", icon: <Coffee size={16} />, color: "text-amber-400" },
  intervalo_fim: { label: "Fim intervalo", icon: <RotateCcw size={16} />, color: "text-blue-400" },
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  ok: { label: "OK", color: "text-emerald-400" },
  fora_do_local: { label: "Fora do local", color: "text-amber-400" },
  sem_abertura: { label: "Aguard. abertura", color: "text-amber-400" },
  sem_localizacao: { label: "Sem localização", color: "text-muted-foreground" },
};

// ─── Main page ────────────────────────────────────────────────────────────────
type Tab = "bater" | "qr" | "historico" | "admin";

export default function PontoPage() {
  const { user, isMaster } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("bater");

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Controle de Ponto</h1>
        <p className="text-muted-foreground text-sm">
          Registre sua entrada, saída e intervalos
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-card border border-card-border rounded-xl p-1">
        <TabBtn active={activeTab === "bater"} onClick={() => setActiveTab("bater")}>
          <Clock size={14} /> Bater ponto
        </TabBtn>
        {isMaster && (
          <TabBtn active={activeTab === "qr"} onClick={() => setActiveTab("qr")}>
            <QrCode size={14} /> QR da empresa
          </TabBtn>
        )}
        <TabBtn active={activeTab === "historico"} onClick={() => setActiveTab("historico")}>
          <Clock size={14} /> Meu histórico
        </TabBtn>
        {isMaster && (
          <TabBtn active={activeTab === "admin"} onClick={() => setActiveTab("admin")}>
            <Users size={14} /> Equipe
          </TabBtn>
        )}
      </div>

      {activeTab === "bater" && <ClockInPanel />}
      {activeTab === "qr" && isMaster && <QRPanel />}
      {activeTab === "historico" && <MyHistoryPanel />}
      {activeTab === "admin" && isMaster && <AdminPanel />}
    </div>
  );
}

function TabBtn({ active, onClick, children }: {
  active: boolean; onClick: () => void; children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex-1 flex items-center justify-center gap-1.5 text-xs py-2 px-2 rounded-lg font-medium transition-colors",
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

// ─── Clock-in panel ──────────────────────────────────────────────────────────
function ClockInPanel() {
  const { toast } = useToast();
  const [selectedType, setSelectedType] = useState<string>("entrada");
  const [scanning, setScanning] = useState(false);
  const [manualToken, setManualToken] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [loading, setLoading] = useState(false);
  const scannerRef = useRef<HTMLDivElement>(null);
  const html5QrRef = useRef<unknown>(null);

  const { data: session } = useQuery<SessionStatus>({
    queryKey: ["ponto-session"],
    queryFn: () => apiFetch("/api/ponto/session"),
    refetchInterval: 30000,
  });

  const { data: myRecords = [] } = useQuery<TimeRecord[]>({
    queryKey: ["ponto-my-records"],
    queryFn: () => apiFetch("/api/ponto/my-records?days=1"),
    refetchInterval: 30000,
  });

  const qc = useQueryClient();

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

  // Cleanup on unmount
  useEffect(() => () => { stopScanner(); }, []);

  const todayRecords = myRecords.filter(r => {
    const d = new Date(r.recordedAt);
    return d.toDateString() === new Date().toDateString();
  });

  return (
    <div className="space-y-4">
      {/* Session status */}
      <div className={cn(
        "flex items-center gap-3 rounded-xl border px-4 py-3",
        session?.open
          ? "border-emerald-500/30 bg-emerald-500/5"
          : "border-amber-500/30 bg-amber-500/5"
      )}>
        {session?.open
          ? <ShieldCheck size={18} className="text-emerald-400" />
          : <Lock size={18} className="text-amber-400" />
        }
        <div>
          <p className="text-sm font-medium text-foreground">
            {session?.open
              ? `Empresa aberta por ${session.openedBy}`
              : "Empresa ainda não foi aberta hoje"
            }
          </p>
          <p className="text-xs text-muted-foreground">
            {session?.open && session.openedAt
              ? `Desde ${format(parseISO(session.openedAt), "HH:mm", { locale: ptBR })}`
              : "Você ainda pode bater o ponto — não contará como atraso"
            }
          </p>
        </div>
      </div>

      {/* Type selector */}
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(TYPE_LABELS).map(([type, { label, icon, color }]) => (
          <button
            key={type}
            type="button"
            onClick={() => setSelectedType(type)}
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

      {/* Scanner area */}
      {scanning ? (
        <div className="space-y-3">
          <div id="ponto-qr-reader" ref={scannerRef} className="rounded-xl overflow-hidden border border-border" />
          <Button variant="outline" className="w-full" onClick={stopScanner}>Cancelar</Button>
        </div>
      ) : (
        <div className="space-y-2">
          <Button
            className="w-full h-14 text-base gap-2"
            disabled={loading}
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
            placeholder="Digite o código de 8 dígitos"
            value={manualToken}
            onChange={e => setManualToken(e.target.value.toUpperCase())}
            className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono tracking-widest text-center"
            maxLength={8}
          />
          <Button
            disabled={manualToken.length < 6 || loading}
            onClick={() => clockIn(manualToken)}
          >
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
                  <span className="text-muted-foreground ml-auto">
                    {format(parseISO(r.recordedAt), "HH:mm")}
                  </span>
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

// ─── QR display panel (master) ───────────────────────────────────────────────
function QRPanel() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [openLoading, setOpenLoading] = useState(false);

  const { data: session, refetch: refetchSession } = useQuery<SessionStatus>({
    queryKey: ["ponto-session"],
    queryFn: () => apiFetch("/api/ponto/session"),
    refetchInterval: 30000,
  });

  const { data: qrData, refetch: refetchQr } = useQuery<QrData>({
    queryKey: ["ponto-qr"],
    queryFn: () => apiFetch("/api/ponto/qr"),
    enabled: session?.open === true,
    refetchInterval: 30000,
    staleTime: 0,
  });

  // Countdown timer
  const [countdown, setCountdown] = useState(30);
  useEffect(() => {
    if (!qrData) return;
    const initial = Math.ceil(qrData.expiresInMs / 1000);
    setCountdown(initial);
    const interval = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          refetchQr();
          return 30;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [qrData?.token, refetchQr]);

  async function openCompany() {
    setOpenLoading(true);
    try {
      const loc = await getLocation();
      await apiFetch("/api/ponto/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: loc?.lat, lng: loc?.lng }),
      });
      toast({ title: "Empresa aberta! QR code disponível." });
      await refetchSession();
      await qc.invalidateQueries({ queryKey: ["ponto-qr"] });
    } catch (err: unknown) {
      toast({ title: "Erro", description: (err as Error).message, variant: "destructive" });
    } finally {
      setOpenLoading(false);
    }
  }

  async function closeCompany() {
    try {
      await apiFetch("/api/ponto/close", { method: "POST" });
      toast({ title: "Empresa fechada." });
      refetchSession();
      qc.invalidateQueries({ queryKey: ["ponto-session"] });
      qc.invalidateQueries({ queryKey: ["ponto-qr"] });
    } catch (err: unknown) {
      toast({ title: "Erro", description: (err as Error).message, variant: "destructive" });
    }
  }

  if (!session?.open) {
    return (
      <div className="space-y-4">
        <div className="bg-card border border-card-border rounded-xl p-6 text-center space-y-4">
          <Building2 size={40} className="mx-auto text-muted-foreground opacity-40" />
          <div>
            <p className="font-semibold text-foreground">Empresa ainda não aberta hoje</p>
            <p className="text-sm text-muted-foreground mt-1">
              Ao abrir, o QR code rotativo ficará disponível na entrada para a equipe bater o ponto
            </p>
          </div>
          <Button
            className="w-full h-12 text-base gap-2"
            onClick={openCompany}
            disabled={openLoading}
          >
            <Building2 size={18} />
            {openLoading ? "Abrindo..." : "Abrir empresa e gerar QR"}
          </Button>
        </div>
        <div className="bg-card border border-card-border rounded-xl p-4 space-y-2 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground flex items-center gap-2">
            <ShieldCheck size={14} className="text-primary" /> Como funciona o anti-fraude
          </p>
          <ul className="space-y-1.5 list-disc list-inside text-xs">
            <li>O QR code só existe depois que você abrir a empresa</li>
            <li>O código troca a cada <strong className="text-foreground">30 segundos</strong> — impossível compartilhar foto</li>
            <li>Quem chegou antes da abertura não é prejudicado (ponto salvo sem marcar atraso)</li>
            <li>Localização do celular é registrada para conferência</li>
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* QR code card */}
      <div className="bg-card border border-card-border rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-semibold text-foreground">QR Code da Empresa</p>
            <p className="text-xs text-muted-foreground">
              Aberto às {session.openedAt ? format(parseISO(session.openedAt), "HH:mm") : ""}
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Timer size={12} />
            <span className={cn("font-mono font-bold", countdown <= 5 ? "text-red-400" : "text-foreground")}>
              {countdown}s
            </span>
          </div>
        </div>

        {qrData && (
          <div className="flex flex-col items-center gap-4">
            {/* Large QR for display at entrance */}
            <div className="bg-white p-4 rounded-xl">
              <QRCodeSVG
                value={qrData.qrData}
                size={220}
                level="M"
                includeMargin={false}
              />
            </div>
            <div className="text-center">
              <p className="font-mono text-2xl font-bold tracking-[0.4em] text-foreground">
                {qrData.token}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Código manual (para quem não consegue escanear)
              </p>
            </div>

            {/* Progress bar */}
            <div className="w-full h-1.5 bg-border rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  countdown <= 5 ? "bg-red-500" : "bg-primary"
                )}
                style={{ width: `${(countdown / 30) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Location indicator */}
      {session.lat && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground bg-card border border-card-border rounded-lg px-3 py-2">
          <MapPin size={12} className="text-primary" />
          Localização registrada — raio de {session.radiusMeters}m
        </div>
      )}

      <Button
        variant="outline"
        className="w-full border-destructive/30 text-destructive hover:bg-destructive/10"
        onClick={closeCompany}
      >
        <Lock size={14} className="mr-2" />
        Fechar empresa
      </Button>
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

  // Group by day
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
                <span className="text-muted-foreground ml-auto font-mono">
                  {format(parseISO(r.recordedAt), "HH:mm")}
                </span>
                <span className={cn("text-xs", sl.color)}>{sl.label}</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ─── Admin panel ─────────────────────────────────────────────────────────────
function AdminPanel() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const { data: records = [], isLoading, refetch } = useQuery<TimeRecord[]>({
    queryKey: ["ponto-admin", date],
    queryFn: () => apiFetch(`/api/ponto/admin?date=${date}`),
    refetchInterval: 30000,
  });

  // Group by user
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
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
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
                    {r.status !== "ok" && (
                      <AlertTriangle size={12} className={cn("ml-0.5", sl.color)} />
                    )}
                    <span className="text-muted-foreground ml-auto font-mono">
                      {format(parseISO(r.recordedAt), "HH:mm")}
                    </span>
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
