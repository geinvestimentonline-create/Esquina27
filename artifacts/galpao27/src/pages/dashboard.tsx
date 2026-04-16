import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useGetDashboardSummary, useGetRecentActivity, useGetTopProducts, useGetLowStockItems } from "@workspace/api-client-react";
import {
  Package, Layers, Archive, AlertTriangle, TrendingDown,
  ArrowUpRight, ArrowDownRight, MessageCircle, BarChart2, RefreshCw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDistanceToNow, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip as RTooltip, ResponsiveContainer, Legend,
  BarChart as HBarChart,
} from "recharts";

async function apiFetch(url: string) {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new Error("Erro");
  return res.json();
}

function toReal(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function StatCard({ title, value, icon, color }: { title: string; value: number | string; icon: React.ReactNode; color: string }) {
  return (
    <Card className="border-card-border">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide mb-1">{title}</p>
            <p className="text-2xl font-bold text-foreground">{value}</p>
          </div>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color}`}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: "healthy" | "low" | "zero" }) {
  if (status === "zero") return <Badge variant="destructive" className="text-xs">Sem estoque</Badge>;
  if (status === "low") return <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30 text-xs">Baixo</Badge>;
  return <Badge className="bg-green-500/20 text-green-300 border-green-500/30 text-xs">Normal</Badge>;
}

const CHART_TOOLTIP_STYLE = {
  contentStyle: { background: "#1e2a45", border: "1px solid #2d3f6b", borderRadius: 8, fontSize: 12 },
  labelStyle: { color: "#94a3b8" },
};

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary, refetch: refetchSummary } = useGetDashboardSummary();
  const { data: activity } = useGetRecentActivity({ limit: 8 });
  const { data: topToday } = useGetTopProducts({ period: "today", limit: 5 });
  const { data: topMonth } = useGetTopProducts({ period: "month", limit: 5 });
  const { data: lowStock } = useGetLowStockItems();
  const [chartPeriod, setChartPeriod] = useState<30 | 7>(30);

  const { data: movementsChart = [], isLoading: loadingChart } = useQuery<
    Array<{ date: string; entries: number; exits: number }>
  >({
    queryKey: ["chart-movements"],
    queryFn: () => apiFetch("/api/dashboard/charts/movements"),
  });

  const { data: topChart = [] } = useQuery<
    Array<{ productId: number; productName: string; entries: number; exits: number; total: number }>
  >({
    queryKey: ["chart-top-products", chartPeriod],
    queryFn: () => apiFetch(`/api/dashboard/charts/top-products?days=${chartPeriod}`),
  });

  const chartData = chartPeriod === 7 ? movementsChart.slice(-7) : movementsChart;

  function openWhatsApp() {
    const s = summary;
    const totalAlerts = (s?.lowStockCount ?? 0) + (s?.zeroStockCount ?? 0);
    const lowItems = (lowStock ?? []).slice(0, 5).map(i => `  • ${i.productName} ${i.productColor} ${i.size}: *${i.quantity} un*${i.status === "zero" ? " 🔴" : " 🟡"}`).join("\n");

    const text = [
      `📦 *Galpão 27 — Relatório de Estoque*`,
      `📅 ${format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`,
      ``,
      `*📊 Resumo Geral*`,
      `• Produtos cadastrados: ${s?.totalProducts ?? 0}`,
      `• Total em estoque: *${s?.totalUnits ?? 0} unidades*`,
      `• Variações (SKUs): ${s?.totalVariations ?? 0}`,
      ``,
      `*📉 Movimentação*`,
      `• Saídas hoje: *${s?.unitsSoldToday ?? 0} un*`,
      `• Saídas no mês: *${s?.unitsSoldMonth ?? 0} un*`,
      s?.costMonthCents ? `• Custo das saídas (mês): *${toReal(s.costMonthCents)}*` : null,
      ``,
      totalAlerts > 0
        ? [`*⚠️ Alertas de Estoque (${totalAlerts} itens)*`, lowItems, lowStock && lowStock.length > 5 ? `  ...e mais ${lowStock.length - 5} itens` : null].filter(Boolean).join("\n")
        : `*✅ Estoque em ordem — sem alertas*`,
      ``,
      `_Gerado pelo sistema Galpão 27_`,
    ].filter(l => l !== null).join("\n");

    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Visão geral do estoque</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetchSummary()} className="gap-1.5">
            <RefreshCw size={14} /> Atualizar
          </Button>
          <Button
            size="sm"
            onClick={openWhatsApp}
            className="gap-2 bg-green-600 hover:bg-green-700 text-white"
          >
            <MessageCircle size={16} /> Enviar por WhatsApp
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Produtos" value={loadingSummary ? "..." : (summary?.totalProducts ?? 0)}
          icon={<Package size={20} className="text-primary" />} color="bg-primary/10" />
        <StatCard title="Variações" value={loadingSummary ? "..." : (summary?.totalVariations ?? 0)}
          icon={<Layers size={20} className="text-blue-400" />} color="bg-blue-500/10" />
        <StatCard title="Unidades em Estoque" value={loadingSummary ? "..." : (summary?.totalUnits ?? 0)}
          icon={<Archive size={20} className="text-green-400" />} color="bg-green-500/10" />
        <StatCard title="Estoque Baixo" value={loadingSummary ? "..." : ((summary?.lowStockCount ?? 0) + (summary?.zeroStockCount ?? 0))}
          icon={<AlertTriangle size={20} className="text-amber-400" />} color="bg-amber-500/10" />
      </div>

      {/* Sales stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-card-border">
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <ArrowDownRight size={16} className="text-blue-400" />
              <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Saídas Hoje</p>
            </div>
            <p className="text-3xl font-bold text-foreground">{summary?.unitsSoldToday ?? 0}</p>
            <p className="text-muted-foreground text-xs mt-1">unidades</p>
          </CardContent>
        </Card>
        <Card className="border-card-border">
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <ArrowDownRight size={16} className="text-indigo-400" />
              <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Saídas no Mês</p>
            </div>
            <p className="text-3xl font-bold text-foreground">{summary?.unitsSoldMonth ?? 0}</p>
            <p className="text-muted-foreground text-xs mt-1">unidades</p>
          </CardContent>
        </Card>
        <Card className="border-card-border">
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <ArrowUpRight size={16} className="text-amber-400" />
              <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Custo Saídas Hoje</p>
            </div>
            <p className="text-xl font-bold text-foreground">
              {summary?.costTodayCents != null ? toReal(summary.costTodayCents) : "R$ 0,00"}
            </p>
            <p className="text-muted-foreground text-xs mt-1">custo das saídas</p>
          </CardContent>
        </Card>
        <Card className="border-card-border">
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <ArrowUpRight size={16} className="text-rose-400" />
              <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Custo Saídas Mês</p>
            </div>
            <p className="text-xl font-bold text-foreground">
              {summary?.costMonthCents != null ? toReal(summary.costMonthCents) : "R$ 0,00"}
            </p>
            <p className="text-muted-foreground text-xs mt-1">custo do mês</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Movements chart */}
        <Card className="border-card-border lg:col-span-3">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <BarChart2 size={16} className="text-indigo-400" /> Entradas e Saídas
              </CardTitle>
              <div className="flex gap-1">
                {([7, 30] as const).map(d => (
                  <button key={d} onClick={() => setChartPeriod(d)}
                    className={`text-xs px-2.5 py-1 rounded-md transition-colors ${
                      chartPeriod === d ? "bg-indigo-600 text-white" : "text-muted-foreground hover:text-white"
                    }`}>
                    {d === 7 ? "7d" : "30d"}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loadingChart ? (
              <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">Carregando...</div>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={chartData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748b" }}
                    tickFormatter={d => { const [,m,day] = d.split("-"); return `${day}/${m}`; }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} allowDecimals={false} />
                  <RTooltip {...CHART_TOOLTIP_STYLE}
                    labelFormatter={d => { const [,m,day] = d.split("-"); return `${day}/${m}`; }}
                    formatter={(v: number, name: string) => [v, name === "entries" ? "Entradas" : "Saídas"]}
                  />
                  <Legend formatter={v => v === "entries" ? "Entradas" : "Saídas"} wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="entries" fill="#22c55e" radius={[3, 3, 0, 0]} maxBarSize={20} />
                  <Bar dataKey="exits"   fill="#6366f1" radius={[3, 3, 0, 0]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Top products chart */}
        <Card className="border-card-border lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <TrendingDown size={16} className="text-indigo-400" />
              Top Produtos ({chartPeriod}d)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <HBarChart data={topChart.slice(0, 6)} layout="vertical" margin={{ top: 0, right: 8, left: 4, bottom: 0 }}>
                <XAxis type="number" tick={{ fontSize: 10, fill: "#64748b" }} allowDecimals={false} />
                <YAxis type="category" dataKey="productName" tick={{ fontSize: 9, fill: "#94a3b8" }} width={72}
                  tickFormatter={n => n.length > 10 ? n.slice(0, 10) + "…" : n} />
                <RTooltip {...CHART_TOOLTIP_STYLE}
                  formatter={(v: number, name: string) => [v, name === "entries" ? "Entradas" : "Saídas"]}
                />
                <Bar dataKey="entries" fill="#22c55e" radius={[0, 3, 3, 0]} maxBarSize={14} stackId="a" />
                <Bar dataKey="exits"   fill="#6366f1" radius={[0, 3, 3, 0]} maxBarSize={14} stackId="a" />
              </HBarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Activity + Low stock */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="border-card-border lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Atividade Recente</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {activity && activity.length > 0 ? activity.map(item => (
                <div key={item.id} className="flex items-start gap-3 px-5 py-3 hover:bg-muted/30 transition-colors">
                  <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${item.action.includes("Entrada") ? "bg-green-500" : "bg-indigo-500"}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground truncate">
                        {item.action}{item.productName && ` — ${item.productName}`}{item.size && ` ${item.size}`}
                      </p>
                      {item.quantity != null && (
                        <span className={`text-xs font-semibold flex-shrink-0 ${item.action.includes("Entrada") ? "text-green-400" : "text-indigo-400"}`}>
                          {item.action.includes("Entrada") ? "+" : "-"}{item.quantity}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="text-xs text-muted-foreground">{item.userName}</p>
                      <span className="text-muted-foreground/50">·</span>
                      <p className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(item.createdAt), { locale: ptBR, addSuffix: true })}
                      </p>
                    </div>
                  </div>
                </div>
              )) : (
                <div className="px-5 py-8 text-center text-muted-foreground text-sm">Nenhuma atividade registrada</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-card-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <AlertTriangle size={16} className="text-amber-500" /> Estoque Crítico
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border max-h-64 overflow-y-auto">
              {lowStock && lowStock.length > 0 ? lowStock.slice(0, 8).map(item => (
                <div key={item.id} className="flex items-center justify-between px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{item.productName}</p>
                    <p className="text-xs text-muted-foreground">{item.productColor} · {item.size}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                    <span className="text-sm font-bold text-foreground">{item.quantity}</span>
                    <StatusBadge status={item.status as "healthy" | "low" | "zero"} />
                  </div>
                </div>
              )) : (
                <div className="px-5 py-8 text-center text-muted-foreground text-sm">Estoque em ordem ✓</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Top products (detailed) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-card-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <TrendingDown size={16} className="text-primary" /> Mais Saídas Hoje
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {topToday && topToday.length > 0 ? topToday.map((p, i) => (
                <div key={p.productId} className="flex items-center gap-3 px-5 py-3">
                  <span className="text-sm font-bold text-muted-foreground w-5">{i + 1}</span>
                  <div className="w-8 h-8 rounded-md bg-muted flex-shrink-0 overflow-hidden">
                    {p.productImageUrl
                      ? <img src={p.productImageUrl} alt="" className="w-full h-full object-cover" />
                      : <div className="w-full h-full flex items-center justify-center"><Package size={14} className="text-muted-foreground" /></div>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{p.productName}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {p.productColor}{p.size ? ` · Tam. ${p.size}` : ""}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-primary">{p.totalSold}</span>
                </div>
              )) : (
                <div className="px-5 py-6 text-center text-muted-foreground text-sm">Sem saídas hoje</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-card-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <TrendingDown size={16} className="text-indigo-400" /> Mais Saídas no Mês
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {topMonth && topMonth.length > 0 ? topMonth.map((p, i) => (
                <div key={p.productId} className="flex items-center gap-3 px-5 py-3">
                  <span className="text-sm font-bold text-muted-foreground w-5">{i + 1}</span>
                  <div className="w-8 h-8 rounded-md bg-muted flex-shrink-0 overflow-hidden">
                    {p.productImageUrl
                      ? <img src={p.productImageUrl} alt="" className="w-full h-full object-cover" />
                      : <div className="w-full h-full flex items-center justify-center"><Package size={14} className="text-muted-foreground" /></div>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{p.productName}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {p.productColor}{p.size ? ` · Tam. ${p.size}` : ""}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-indigo-400">{p.totalSold}</span>
                </div>
              )) : (
                <div className="px-5 py-6 text-center text-muted-foreground text-sm">Sem saídas este mês</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
