import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { format, startOfMonth, endOfMonth, addMonths, subMonths, addDays, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus, Trash2, Package, TrendingUp, Users, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface PickingSummary {
  userId: number;
  name: string;
  total: number;
  entries: number;
}

interface PickingLog {
  id: number;
  userId: number;
  userName: string;
  quantity: number;
  note: string | null;
  createdAt: string;
}

interface PickingData {
  period: string;
  from: string;
  to: string;
  summary: PickingSummary[];
  logs: PickingLog[];
}

interface UserOption {
  id: number;
  name: string;
}

async function fetchPickingData(period: string, date: string): Promise<PickingData> {
  const res = await fetch(`/api/picking?period=${period}&date=${date}`, { credentials: "include" });
  if (!res.ok) throw new Error("Erro ao carregar dados");
  return res.json();
}

async function fetchUsers(): Promise<UserOption[]> {
  const res = await fetch("/api/users", { credentials: "include" });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.items ?? data).map((u: { id: number; name: string }) => ({ id: u.id, name: u.name }));
}

const COLORS = [
  "bg-indigo-500/20 text-indigo-300 border-indigo-500/30",
  "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  "bg-amber-500/20 text-amber-300 border-amber-500/30",
  "bg-pink-500/20 text-pink-300 border-pink-500/30",
];

export default function PickingPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isMaster } = useAuth();

  const [period, setPeriod] = useState<"day" | "month">("day");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [showForm, setShowForm] = useState(false);

  const [formUserId, setFormUserId] = useState<string>("");
  const [formQty, setFormQty] = useState<number>(1);
  const [formNote, setFormNote] = useState("");

  const dateStr = format(currentDate, "yyyy-MM-dd");

  const { data, isLoading } = useQuery<PickingData>({
    queryKey: ["picking", period, dateStr],
    queryFn: () => fetchPickingData(period, dateStr),
    enabled: isMaster,
  });

  const { data: users = [] } = useQuery<UserOption[]>({
    queryKey: ["users-picking"],
    queryFn: fetchUsers,
    enabled: isMaster,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/picking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ userId: parseInt(formUserId), quantity: formQty, note: formNote || undefined }),
      });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || "Erro"); }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["picking"] });
      toast({ title: "Separação registrada!" });
      setFormUserId("");
      setFormQty(1);
      setFormNote("");
      setShowForm(false);
    },
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/picking/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Erro ao excluir");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["picking"] }),
  });

  const navigate = (dir: number) => {
    setCurrentDate(prev =>
      period === "day" ? (dir > 0 ? addDays(prev, 1) : subDays(prev, 1))
                       : (dir > 0 ? addMonths(prev, 1) : subMonths(prev, 1))
    );
  };

  const periodLabel = period === "day"
    ? format(currentDate, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
    : format(currentDate, "MMMM 'de' yyyy", { locale: ptBR });

  const totalItems = data?.summary.reduce((s, r) => s + r.total, 0) ?? 0;

  if (!isMaster) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-muted-foreground text-sm">
        Acesso restrito ao administrador.
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Separações</h1>
          <p className="text-muted-foreground text-sm">Controle de quem bipou/separou pedidos</p>
        </div>
        <Button onClick={() => setShowForm(v => !v)} size="sm">
          <Plus size={14} className="mr-1.5" />
          Registrar separação
        </Button>
      </div>

      {/* Register form */}
      {showForm && (
        <div className="bg-card border border-card-border rounded-xl p-4 space-y-4">
          <p className="text-sm font-semibold text-foreground">Nova separação</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-sm">Operador</Label>
              <Select value={formUserId} onValueChange={setFormUserId}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {users.map(u => (
                    <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm">Quantidade de itens</Label>
              <Input
                type="number"
                min={1}
                value={formQty}
                onChange={e => setFormQty(parseInt(e.target.value) || 1)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm">Observação (opcional)</Label>
            <Textarea
              value={formNote}
              onChange={e => setFormNote(e.target.value)}
              placeholder="Ex: Lote da manhã, pedidos Shopee..."
              rows={2}
              className="resize-none"
            />
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" size="sm" onClick={() => setShowForm(false)}>Cancelar</Button>
            <Button
              size="sm"
              disabled={!formUserId || formQty < 1 || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </div>
      )}

      {/* Period toggle + navigation */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex rounded-lg overflow-hidden border border-border">
          <button
            onClick={() => setPeriod("day")}
            className={cn("px-3 py-1.5 text-sm font-medium transition-colors flex items-center gap-1.5", period === "day" ? "bg-primary text-white" : "text-muted-foreground hover:bg-muted")}
          >
            <CalendarDays size={13} /> Dia
          </button>
          <button
            onClick={() => setPeriod("month")}
            className={cn("px-3 py-1.5 text-sm font-medium transition-colors flex items-center gap-1.5", period === "month" ? "bg-primary text-white" : "text-muted-foreground hover:bg-muted")}
          >
            <TrendingUp size={13} /> Mês
          </button>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => navigate(-1)}>
            <ChevronLeft size={14} />
          </Button>
          <span className="text-sm font-medium text-foreground capitalize min-w-max">{periodLabel}</span>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => navigate(1)}>
            <ChevronRight size={14} />
          </Button>
          <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={() => setCurrentDate(new Date())}>
            Hoje
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      {isLoading ? (
        <div className="text-center text-muted-foreground py-12 text-sm">Carregando...</div>
      ) : data?.summary.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground text-sm">
          <Package size={36} className="mx-auto mb-3 opacity-20" />
          <p>Nenhuma separação registrada neste período</p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Total */}
          <div className="bg-card border border-card-border rounded-xl p-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
              <Package size={18} className="text-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{totalItems.toLocaleString("pt-BR")}</p>
              <p className="text-xs text-muted-foreground">total de itens separados</p>
            </div>
            <div className="ml-auto text-right">
              <p className="text-lg font-semibold text-foreground">{data?.summary.length ?? 0}</p>
              <p className="text-xs text-muted-foreground">operador{(data?.summary.length ?? 0) !== 1 ? "es" : ""}</p>
            </div>
          </div>

          {/* Per operator */}
          <div className="grid gap-3 sm:grid-cols-2">
            {data?.summary.map((op, i) => (
              <div key={op.userId} className={cn("border rounded-xl p-4 space-y-2", COLORS[i % COLORS.length])}>
                <div className="flex items-center gap-2">
                  <Users size={14} />
                  <span className="font-semibold text-sm">{op.name}</span>
                </div>
                <p className="text-3xl font-bold">{op.total.toLocaleString("pt-BR")}</p>
                <p className="text-xs opacity-70">{op.entries} registro{op.entries !== 1 ? "s" : ""}</p>
                {totalItems > 0 && (
                  <div className="w-full bg-black/20 rounded-full h-1.5">
                    <div className="h-1.5 rounded-full bg-current opacity-60" style={{ width: `${(op.total / totalItems) * 100}%` }} />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Log list */}
          <div className="bg-card border border-card-border rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border text-sm font-medium text-foreground">
              Registros detalhados
            </div>
            <div className="divide-y divide-border/50">
              {data?.logs.map(log => (
                <div key={log.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/30 transition-colors">
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-medium text-foreground">{log.userName}</span>
                    {log.note && <span className="text-xs text-muted-foreground ml-2">— {log.note}</span>}
                  </div>
                  <span className="text-sm font-bold text-indigo-300">{log.quantity} itens</span>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(log.createdAt), "HH:mm", { locale: ptBR })}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(log.id)}
                    className="text-muted-foreground hover:text-red-400 transition-colors ml-1"
                    title="Excluir"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
