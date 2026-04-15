import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import {
  ScanLine, Camera, PackagePlus, History, AlertTriangle,
  Search, Package, CheckCircle, XCircle, TrendingDown,
} from "lucide-react";

async function apiFetch(url: string) {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new Error("Erro");
  return res.json();
}

function BigButton({ icon, label, sub, color, onClick }: {
  icon: React.ReactNode;
  label: string;
  sub?: string;
  color: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full rounded-2xl p-6 flex items-center gap-5 text-left active:scale-95 transition-transform border ${color}`}
    >
      <div className="w-14 h-14 rounded-xl flex items-center justify-center bg-white/10 flex-shrink-0">
        {icon}
      </div>
      <div>
        <p className="text-white text-lg font-bold leading-tight">{label}</p>
        {sub && <p className="text-white/70 text-sm mt-0.5">{sub}</p>}
      </div>
    </button>
  );
}

export default function MobilePage() {
  const [, navigate] = useLocation();
  const { user } = useAuth();

  const { data: summary } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => apiFetch("/api/dashboard/summary"),
    refetchInterval: 30_000,
  });

  const { data: lowStock = [] } = useQuery<Array<{ id: number; productName: string; productColor: string; size: string; quantity: number; status: string }>>({
    queryKey: ["low-stock"],
    queryFn: () => apiFetch("/api/dashboard/low-stock"),
    refetchInterval: 60_000,
  });

  const zeroCount = lowStock.filter(i => i.status === "zero").length;
  const lowCount  = lowStock.filter(i => i.status === "low").length;

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-md mx-auto px-4 py-6 space-y-5">
        {/* Header */}
        <div className="text-center pb-2">
          <p className="text-muted-foreground text-sm">Olá, {user?.name?.split(" ")[0] ?? user?.username} 👋</p>
          <h1 className="text-2xl font-bold text-white mt-1">Galpão 27</h1>
          <p className="text-muted-foreground text-xs mt-0.5">Modo Operador</p>
        </div>

        {/* Mini stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-card border border-border rounded-xl p-4 text-center">
            <p className="text-2xl font-black text-white">{summary?.totalUnits ?? "—"}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Em estoque</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 text-center">
            <p className="text-2xl font-black text-amber-400">{lowCount}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Est. baixo</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 text-center">
            <p className="text-2xl font-black text-red-400">{zeroCount}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Zerados</p>
          </div>
        </div>

        {/* Quick actions */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Ações rápidas</p>

          <BigButton
            icon={<Camera size={28} className="text-white" />}
            label="Escanear com Câmera"
            sub="Registrar entrada ou saída"
            color="bg-indigo-600/90 border-indigo-500/50 hover:bg-indigo-600"
            onClick={() => navigate("/camera-scan")}
          />

          <BigButton
            icon={<ScanLine size={28} className="text-white" />}
            label="Scanner Rápido"
            sub="Leitor externo de código de barras"
            color="bg-blue-700/80 border-blue-600/50 hover:bg-blue-700"
            onClick={() => navigate("/scan")}
          />

          <BigButton
            icon={<Search size={28} className="text-white" />}
            label="Consultar SKU"
            sub="Ver saldo sem registrar movimentação"
            color="bg-emerald-700/80 border-emerald-600/50 hover:bg-emerald-700"
            onClick={() => navigate("/lookup")}
          />

          <BigButton
            icon={<PackagePlus size={28} className="text-white" />}
            label="Movimentação Manual"
            sub="Entrada ou saída sem câmera"
            color="bg-violet-700/80 border-violet-600/50 hover:bg-violet-700"
            onClick={() => navigate("/movements")}
          />

          <BigButton
            icon={<History size={28} className="text-white" />}
            label="Histórico"
            sub="Ver últimas movimentações"
            color="bg-slate-700/80 border-slate-600/50 hover:bg-slate-700"
            onClick={() => navigate("/history")}
          />
        </div>

        {/* Alert strip */}
        {lowStock.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
              <AlertTriangle size={12} className="text-amber-400" /> Atenção — Estoque crítico
            </p>
            <div className="space-y-2">
              {lowStock.slice(0, 6).map(item => (
                <div key={item.id} className={`flex items-center justify-between px-4 py-3 rounded-xl border ${
                  item.status === "zero"
                    ? "bg-red-900/20 border-red-700/40"
                    : "bg-amber-900/20 border-amber-700/40"
                }`}>
                  <div>
                    <p className="text-white text-sm font-semibold leading-tight">{item.productName}</p>
                    <p className="text-muted-foreground text-xs">{item.productColor} · Tam. {item.size}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                    <span className={`text-xl font-black ${item.status === "zero" ? "text-red-400" : "text-amber-400"}`}>
                      {item.quantity}
                    </span>
                    {item.status === "zero"
                      ? <XCircle size={16} className="text-red-400" />
                      : <AlertTriangle size={16} className="text-amber-400" />
                    }
                  </div>
                </div>
              ))}
              {lowStock.length > 6 && (
                <button onClick={() => navigate("/alerts")}
                  className="w-full text-center text-xs text-indigo-400 hover:text-indigo-300 py-2">
                  Ver mais {lowStock.length - 6} itens →
                </button>
              )}
            </div>
          </div>
        )}

        {/* Today exits */}
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <TrendingDown size={16} className="text-indigo-400" />
            <p className="text-sm font-semibold text-white">Saídas hoje</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-center flex-1">
              <p className="text-3xl font-black text-white">{summary?.unitsSoldToday ?? 0}</p>
              <p className="text-xs text-muted-foreground">unidades</p>
            </div>
            <div className="w-px h-10 bg-border" />
            <div className="text-center flex-1">
              <p className="text-3xl font-black text-white">{summary?.unitsSoldMonth ?? 0}</p>
              <p className="text-xs text-muted-foreground">este mês</p>
            </div>
            <div className="w-px h-10 bg-border" />
            <div className="text-center flex-1">
              {summary?.totalProducts ?? 0 > 0
                ? <CheckCircle size={24} className="text-green-400 mx-auto" />
                : <Package size={24} className="text-muted-foreground mx-auto" />
              }
              <p className="text-xs text-muted-foreground mt-1">{summary?.totalProducts ?? 0} produtos</p>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground/50 pb-4">
          Galpão 27 — Sistema de Controle de Estoque
        </p>
      </div>
    </div>
  );
}
