import { useGetDashboardSummary, useGetRecentActivity, useGetTopProducts, useGetLowStockItems } from "@workspace/api-client-react";
import { Package, Layers, Archive, AlertTriangle, TrendingDown, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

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
  if (status === "low") return <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-xs">Baixo</Badge>;
  return <Badge className="bg-green-100 text-green-800 border-green-200 text-xs">Normal</Badge>;
}

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary();
  const { data: activity } = useGetRecentActivity({ limit: 8 });
  const { data: topToday } = useGetTopProducts({ period: "today", limit: 5 });
  const { data: topMonth } = useGetTopProducts({ period: "month", limit: 5 });
  const { data: lowStock } = useGetLowStockItems();

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground text-sm mt-0.5">Visão geral do estoque</p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Produtos"
          value={loadingSummary ? "..." : (summary?.totalProducts ?? 0)}
          icon={<Package size={20} className="text-primary" />}
          color="bg-primary/10"
        />
        <StatCard
          title="Variações"
          value={loadingSummary ? "..." : (summary?.totalVariations ?? 0)}
          icon={<Layers size={20} className="text-blue-600" />}
          color="bg-blue-50"
        />
        <StatCard
          title="Unidades em Estoque"
          value={loadingSummary ? "..." : (summary?.totalUnits ?? 0)}
          icon={<Archive size={20} className="text-green-600" />}
          color="bg-green-50"
        />
        <StatCard
          title="Estoque Baixo"
          value={loadingSummary ? "..." : ((summary?.lowStockCount ?? 0) + (summary?.zeroStockCount ?? 0))}
          icon={<AlertTriangle size={20} className="text-amber-600" />}
          color="bg-amber-50"
        />
      </div>

      {/* Sales stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-card-border">
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <ArrowDownRight size={16} className="text-blue-600" />
              <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Saídas Hoje</p>
            </div>
            <p className="text-3xl font-bold text-foreground">{summary?.unitsSoldToday ?? 0}</p>
            <p className="text-muted-foreground text-xs mt-1">unidades saídas</p>
          </CardContent>
        </Card>
        <Card className="border-card-border">
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <ArrowDownRight size={16} className="text-indigo-600" />
              <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Saídas no Mês</p>
            </div>
            <p className="text-3xl font-bold text-foreground">{summary?.unitsSoldMonth ?? 0}</p>
            <p className="text-muted-foreground text-xs mt-1">unidades saídas</p>
          </CardContent>
        </Card>
        <Card className="border-card-border">
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <ArrowUpRight size={16} className="text-amber-600" />
              <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Custo de Saídas Hoje</p>
            </div>
            <p className="text-2xl font-bold text-foreground">
              {summary?.costTodayCents != null
                ? (summary.costTodayCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
                : "R$ 0,00"}
            </p>
            <p className="text-muted-foreground text-xs mt-1">custo total das saídas</p>
          </CardContent>
        </Card>
        <Card className="border-card-border">
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <ArrowUpRight size={16} className="text-rose-600" />
              <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Custo de Saídas no Mês</p>
            </div>
            <p className="text-2xl font-bold text-foreground">
              {summary?.costMonthCents != null
                ? (summary.costMonthCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
                : "R$ 0,00"}
            </p>
            <p className="text-muted-foreground text-xs mt-1">custo total do mês</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Activity */}
        <Card className="border-card-border lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Atividade Recente</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {activity && activity.length > 0 ? activity.map(item => (
                <div key={item.id} className="flex items-start gap-3 px-5 py-3 hover:bg-muted/30 transition-colors">
                  <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${item.action.includes("Entrada") ? "bg-green-500" : "bg-blue-500"}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground truncate">
                        {item.action}
                        {item.productName && ` — ${item.productName}`}
                        {item.size && ` ${item.size}`}
                      </p>
                      {item.quantity != null && (
                        <span className={`text-xs font-semibold flex-shrink-0 ${item.action.includes("Entrada") ? "text-green-600" : "text-blue-600"}`}>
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

        {/* Low Stock */}
        <Card className="border-card-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <AlertTriangle size={16} className="text-amber-500" />
              Estoque Critico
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
                <div className="px-5 py-8 text-center text-muted-foreground text-sm">Estoque em ordem</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-card-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <TrendingDown size={16} className="text-primary" />
              Mais Saídas Hoje
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {topToday && topToday.length > 0 ? topToday.map((p, i) => (
                <div key={p.productId} className="flex items-center gap-3 px-5 py-3">
                  <span className="text-sm font-bold text-muted-foreground w-5">{i + 1}</span>
                  <div className="w-8 h-8 rounded-md bg-muted flex-shrink-0 overflow-hidden">
                    {p.productImageUrl ? (
                      <img src={p.productImageUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center"><Package size={14} className="text-muted-foreground" /></div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{p.productName}</p>
                    <p className="text-xs text-muted-foreground">{p.productColor}</p>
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
              <TrendingDown size={16} className="text-indigo-500" />
              Mais Saídas no Mês
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {topMonth && topMonth.length > 0 ? topMonth.map((p, i) => (
                <div key={p.productId} className="flex items-center gap-3 px-5 py-3">
                  <span className="text-sm font-bold text-muted-foreground w-5">{i + 1}</span>
                  <div className="w-8 h-8 rounded-md bg-muted flex-shrink-0 overflow-hidden">
                    {p.productImageUrl ? (
                      <img src={p.productImageUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center"><Package size={14} className="text-muted-foreground" /></div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{p.productName}</p>
                    <p className="text-xs text-muted-foreground">{p.productColor}</p>
                  </div>
                  <span className="text-sm font-bold text-indigo-600">{p.totalSold}</span>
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
