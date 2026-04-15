import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DollarSign,
  TrendingUp,
  ShoppingCart,
  Receipt,
  Plus,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  Eye,
  Trash2,
  PackageSearch,
  CheckCircle2,
  XCircle,
  Tag,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

function toReal(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function parseCentsFromInput(val: string): number {
  const cleaned = val.replace(/[^\d,]/g, "").replace(",", ".");
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : Math.round(num * 100);
}

function realToCentsInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

const STATUS_LABELS: Record<string, string> = { open: "Aberto", closed: "Fechado", cancelled: "Cancelado" };
const STATUS_COLORS: Record<string, string> = {
  open: "bg-blue-500/20 text-blue-300 border-blue-500/30",
  closed: "bg-green-500/20 text-green-300 border-green-500/30",
  cancelled: "bg-red-500/20 text-red-300 border-red-500/30",
};

interface OrderItem {
  variationId: number;
  sku: string;
  productName: string;
  productColor: string;
  size: string;
  quantity: number;
  unitPriceCents: number;
  costPriceCents: number;
  unitPrice: string;
  costPrice: string;
  subtotalCents: number;
  subtotal: string;
}

interface Order {
  id: number;
  orderNumber: string;
  customerName: string | null;
  status: string;
  notes: string | null;
  totalCents: number;
  costTotalCents: number;
  total: string;
  costTotal: string;
  profit: string;
  userName: string;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

interface NewItem {
  variationId: number;
  sku: string;
  productName: string;
  productColor: string;
  size: string;
  quantity: number;
  unitPriceCents: number;
  costPriceCents: number;
  unitPriceInput: string;
  costPriceInput: string;
}

async function apiFetch(url: string, options: RequestInit = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    credentials: "include",
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw Object.assign(new Error(data.error ?? "Erro"), { response: { data } });
  }
  if (res.status === 204) return null;
  return res.json();
}

export default function BillingPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const isMaster = user?.role === "master";

  const [page, setPage] = useState(1);
  const [showNew, setShowNew] = useState(false);
  const [showDetail, setShowDetail] = useState<Order | null>(null);
  const [showPrices, setShowPrices] = useState(false);

  // New order state
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<NewItem[]>([]);
  const [skuSearch, setSkuSearch] = useState("");
  const [skuResult, setSkuResult] = useState<any>(null);
  const [skuLoading, setSkuLoading] = useState(false);
  const [skuError, setSkuError] = useState("");
  const [addQty, setAddQty] = useState(1);
  const [addUnitPrice, setAddUnitPrice] = useState("");
  const [addCostPrice, setAddCostPrice] = useState("");

  // Prices modal state
  const [priceSearch, setPriceSearch] = useState("");
  const [priceResult, setPriceResult] = useState<any>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [editCost, setEditCost] = useState("");
  const [editSale, setEditSale] = useState("");
  const [savingPrices, setSavingPrices] = useState(false);

  const { data: summary } = useQuery({
    queryKey: ["billing-summary"],
    queryFn: () => apiFetch("/api/orders/summary"),
  });

  const { data: ordersData, isLoading } = useQuery({
    queryKey: ["orders", page],
    queryFn: () => apiFetch(`/api/orders?page=${page}&limit=15`),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => apiFetch("/api/orders", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["billing-summary"] });
      setShowNew(false);
      resetNewForm();
      toast({ title: "Pedido criado com sucesso!" });
    },
    onError: (e: any) => toast({ title: "Erro ao criar pedido", description: (e as any).response?.data?.error, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, ...data }: any) => apiFetch(`/api/orders/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["billing-summary"] });
      setShowDetail(data as Order);
      toast({ title: "Pedido atualizado" });
    },
    onError: (e: any) => toast({ title: "Erro", description: (e as any).response?.data?.error, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/orders/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["billing-summary"] });
      setShowDetail(null);
      toast({ title: "Pedido excluído" });
    },
  });

  function resetNewForm() {
    setCustomerName(""); setNotes(""); setItems([]);
    setSkuSearch(""); setSkuResult(null); setSkuError("");
    setAddQty(1); setAddUnitPrice(""); setAddCostPrice("");
  }

  async function searchSku() {
    if (!skuSearch.trim()) return;
    setSkuLoading(true); setSkuError(""); setSkuResult(null);
    try {
      const v = await apiFetch(`/api/variations/scan?code=${encodeURIComponent(skuSearch.trim())}`);
      setSkuResult(v);
      setAddUnitPrice(realToCentsInput(v.salePriceCents ?? 0));
      setAddCostPrice(realToCentsInput(v.costPriceCents ?? 0));
      setAddQty(1);
    } catch {
      setSkuError("SKU não encontrado");
    } finally {
      setSkuLoading(false);
    }
  }

  function addItem() {
    if (!skuResult) return;
    const existing = items.findIndex(i => i.variationId === skuResult.id);
    const unitCents = parseCentsFromInput(addUnitPrice);
    const costCents = parseCentsFromInput(addCostPrice);
    if (existing >= 0) {
      setItems(prev => prev.map((item, idx) => idx === existing
        ? { ...item, quantity: item.quantity + addQty, unitPriceCents: unitCents, costPriceCents: costCents, unitPriceInput: addUnitPrice, costPriceInput: addCostPrice }
        : item
      ));
    } else {
      setItems(prev => [...prev, {
        variationId: skuResult.id,
        sku: skuResult.sku,
        productName: skuResult.productName,
        productColor: skuResult.productColor,
        size: skuResult.size,
        quantity: addQty,
        unitPriceCents: unitCents,
        costPriceCents: costCents,
        unitPriceInput: addUnitPrice,
        costPriceInput: addCostPrice,
      }]);
    }
    setSkuSearch(""); setSkuResult(null); setSkuError("");
    setAddQty(1); setAddUnitPrice(""); setAddCostPrice("");
  }

  function removeItem(idx: number) {
    setItems(prev => prev.filter((_, i) => i !== idx));
  }

  function updateItemQty(idx: number, qty: number) {
    if (qty < 1) return;
    setItems(prev => prev.map((item, i) => i === idx ? { ...item, quantity: qty } : item));
  }

  function updateItemPrice(idx: number, field: "unitPriceInput" | "costPriceInput", val: string) {
    setItems(prev => prev.map((item, i) => {
      if (i !== idx) return item;
      const cents = parseCentsFromInput(val);
      return {
        ...item,
        [field]: val,
        [field === "unitPriceInput" ? "unitPriceCents" : "costPriceCents"]: cents,
      };
    }));
  }

  const newTotal = items.reduce((s, i) => s + i.unitPriceCents * i.quantity, 0);
  const newCost = items.reduce((s, i) => s + i.costPriceCents * i.quantity, 0);

  function submitOrder() {
    createMutation.mutate({
      customerName: customerName || null,
      notes: notes || null,
      items: items.map(i => ({
        variationId: i.variationId,
        quantity: i.quantity,
        unitPriceCents: i.unitPriceCents,
        costPriceCents: i.costPriceCents,
      })),
    });
  }

  async function searchPriceSku() {
    if (!priceSearch.trim()) return;
    setPriceLoading(true); setPriceResult(null);
    try {
      const v = await apiFetch(`/api/variations/scan?code=${encodeURIComponent(priceSearch.trim())}`);
      setPriceResult(v);
      setEditCost(realToCentsInput(v.costPriceCents ?? 0));
      setEditSale(realToCentsInput(v.salePriceCents ?? 0));
    } catch {
      toast({ title: "SKU não encontrado", variant: "destructive" });
    } finally {
      setPriceLoading(false);
    }
  }

  async function savePrices() {
    if (!priceResult) return;
    setSavingPrices(true);
    try {
      await apiFetch(`/api/variations/${priceResult.id}/prices`, {
        method: "PATCH",
        body: JSON.stringify({
          costPriceCents: parseCentsFromInput(editCost),
          salePriceCents: parseCentsFromInput(editSale),
        }),
      });
      toast({ title: "Preços atualizados!" });
      setPriceResult(null); setPriceSearch(""); setEditCost(""); setEditSale("");
    } catch (e: any) {
      toast({ title: "Erro", description: (e as any).response?.data?.error, variant: "destructive" });
    } finally {
      setSavingPrices(false);
    }
  }

  const totalPages = Math.ceil((ordersData?.total ?? 0) / 15);

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Pedidos & Faturamento</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Gerencie pedidos e acompanhe o faturamento</p>
        </div>
        <div className="flex gap-2">
          {isMaster && (
            <Button variant="outline" size="sm" onClick={() => setShowPrices(true)} className="gap-1.5">
              <Tag size={15} /> Editar Preços
            </Button>
          )}
          <Button size="sm" onClick={() => setShowNew(true)} className="gap-1.5 bg-indigo-600 hover:bg-indigo-700">
            <Plus size={15} /> Novo Pedido
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Total Vendido", value: summary ? toReal(summary.totalCents) : "—", icon: <DollarSign size={16} />, color: "text-green-400" },
          { label: "Custo Total", value: summary ? toReal(summary.costTotalCents) : "—", icon: <Receipt size={16} />, color: "text-amber-400" },
          { label: "Lucro Bruto", value: summary ? toReal(summary.profitCents) : "—", icon: <TrendingUp size={16} />, color: "text-emerald-400" },
          { label: "Margem", value: summary ? `${summary.margin}%` : "—", icon: <TrendingUp size={16} />, color: "text-indigo-400" },
          { label: "Ticket Médio", value: summary ? toReal(summary.avgTicketCents) : "—", icon: <ShoppingCart size={16} />, color: "text-blue-400" },
          { label: "Pedidos Abertos", value: summary?.openCount ?? "—", icon: <Receipt size={16} />, color: "text-orange-400" },
        ].map((card, i) => (
          <div key={i} className="bg-card border border-border rounded-xl p-4">
            <div className={`flex items-center gap-1.5 ${card.color} text-xs font-medium mb-2`}>
              {card.icon} {card.label}
            </div>
            <div className="text-xl font-bold text-white">{card.value}</div>
          </div>
        ))}
      </div>

      {/* Orders Table */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <span className="text-sm font-medium text-white">
            Pedidos ({ordersData?.total ?? 0})
          </span>
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground text-sm">Carregando...</div>
        ) : !ordersData?.items?.length ? (
          <div className="p-12 text-center">
            <PackageSearch size={40} className="mx-auto mb-3 text-muted-foreground/40" />
            <p className="text-muted-foreground text-sm">Nenhum pedido ainda. Clique em "Novo Pedido" para começar.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Nº</th>
                    <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Cliente</th>
                    <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
                    <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">Total</th>
                    <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Vendedor</th>
                    <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Data</th>
                    <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground"></th>
                  </tr>
                </thead>
                <tbody>
                  {ordersData.items.map((order: Order) => (
                    <tr key={order.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-indigo-300">{order.orderNumber}</td>
                      <td className="px-4 py-3 text-white">{order.customerName || <span className="text-muted-foreground italic">—</span>}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_COLORS[order.status]}`}>
                          {STATUS_LABELS[order.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-green-300">{toReal(order.totalCents)}</td>
                      <td className="px-4 py-3 text-muted-foreground">{order.userName}</td>
                      <td className="px-4 py-3 text-muted-foreground text-xs">
                        {format(new Date(order.createdAt), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => setShowDetail(order)} className="h-7 w-7 p-0">
                          <Eye size={14} />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-border">
                <span className="text-xs text-muted-foreground">Página {page} de {totalPages}</span>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)} className="h-7 w-7 p-0">
                    <ChevronLeft size={14} />
                  </Button>
                  <Button variant="ghost" size="sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)} className="h-7 w-7 p-0">
                    <ChevronRight size={14} />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ─── New Order Modal ─── */}
      <Dialog open={showNew} onOpenChange={v => { if (!v) { setShowNew(false); resetNewForm(); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Novo Pedido</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Cliente (opcional)</label>
                <Input placeholder="Nome do cliente" value={customerName} onChange={e => setCustomerName(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Observações</label>
                <Input placeholder="Observações" value={notes} onChange={e => setNotes(e.target.value)} />
              </div>
            </div>

            {/* SKU Search */}
            <div className="border border-border rounded-lg p-3 space-y-3">
              <p className="text-sm font-medium text-white">Adicionar item por SKU</p>
              <div className="flex gap-2">
                <Input
                  placeholder="Digite ou escaneie o SKU..."
                  value={skuSearch}
                  onChange={e => setSkuSearch(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && searchSku()}
                  className="font-mono"
                />
                <Button variant="outline" size="sm" onClick={searchSku} disabled={skuLoading} className="shrink-0">
                  <Search size={14} />
                </Button>
              </div>
              {skuError && <p className="text-red-400 text-xs">{skuError}</p>}
              {skuResult && (
                <div className="bg-muted/30 rounded-lg p-3 space-y-3">
                  <div className="text-sm">
                    <span className="font-semibold text-white">{skuResult.productName}</span>
                    <span className="text-muted-foreground"> · {skuResult.productColor} · Tam. {skuResult.size}</span>
                    <span className="ml-2 font-mono text-xs text-indigo-300">{skuResult.sku}</span>
                    <span className="ml-2 text-xs text-muted-foreground">Estoque: {skuResult.quantity}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Qtd</label>
                      <Input type="number" min={1} value={addQty} onChange={e => setAddQty(parseInt(e.target.value) || 1)} />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Preço Venda (R$)</label>
                      <Input placeholder="0,00" value={addUnitPrice} onChange={e => setAddUnitPrice(e.target.value)} />
                    </div>
                    {isMaster && (
                      <div>
                        <label className="text-xs text-muted-foreground mb-1 block">Custo (R$)</label>
                        <Input placeholder="0,00" value={addCostPrice} onChange={e => setAddCostPrice(e.target.value)} />
                      </div>
                    )}
                  </div>
                  <Button size="sm" onClick={addItem} className="w-full bg-indigo-600 hover:bg-indigo-700">
                    <Plus size={14} className="mr-1" /> Adicionar ao Pedido
                  </Button>
                </div>
              )}
            </div>

            {/* Items list */}
            {items.length > 0 && (
              <div className="border border-border rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border">
                      <th className="px-3 py-2 text-left text-muted-foreground">Produto</th>
                      <th className="px-3 py-2 text-right text-muted-foreground">Qtd</th>
                      <th className="px-3 py-2 text-right text-muted-foreground">Venda</th>
                      {isMaster && <th className="px-3 py-2 text-right text-muted-foreground">Custo</th>}
                      <th className="px-3 py-2 text-right text-muted-foreground">Subtotal</th>
                      <th className="px-3 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => (
                      <tr key={idx} className="border-b border-border/50">
                        <td className="px-3 py-2">
                          <div className="text-white font-medium">{item.productName}</div>
                          <div className="text-muted-foreground">{item.productColor} · {item.size}</div>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Input
                            type="number" min={1} value={item.quantity}
                            onChange={e => updateItemQty(idx, parseInt(e.target.value) || 1)}
                            className="w-16 h-7 text-xs text-right"
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Input
                            value={item.unitPriceInput}
                            onChange={e => updateItemPrice(idx, "unitPriceInput", e.target.value)}
                            className="w-24 h-7 text-xs text-right"
                          />
                        </td>
                        {isMaster && (
                          <td className="px-3 py-2 text-right">
                            <Input
                              value={item.costPriceInput}
                              onChange={e => updateItemPrice(idx, "costPriceInput", e.target.value)}
                              className="w-24 h-7 text-xs text-right"
                            />
                          </td>
                        )}
                        <td className="px-3 py-2 text-right text-green-300 font-semibold">
                          {toReal(item.unitPriceCents * item.quantity)}
                        </td>
                        <td className="px-3 py-2">
                          <button onClick={() => removeItem(idx)} className="text-red-400 hover:text-red-300">
                            <X size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="px-3 py-2 bg-muted/20 flex items-center justify-between">
                  <div className="text-xs text-muted-foreground">
                    {items.length} {items.length === 1 ? "item" : "itens"}
                    {isMaster && <span className="ml-3">Custo: <span className="text-amber-300">{toReal(newCost)}</span> · Lucro: <span className="text-emerald-300">{toReal(newTotal - newCost)}</span></span>}
                  </div>
                  <div className="text-sm font-bold text-green-300">Total: {toReal(newTotal)}</div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => { setShowNew(false); resetNewForm(); }}>Cancelar</Button>
              <Button
                onClick={submitOrder}
                disabled={items.length === 0 || createMutation.isPending}
                className="bg-indigo-600 hover:bg-indigo-700"
              >
                {createMutation.isPending ? "Salvando..." : "Criar Pedido"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Order Detail Modal ─── */}
      {showDetail && (
        <Dialog open={!!showDetail} onOpenChange={v => !v && setShowDetail(null)}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span className="font-mono text-indigo-300">{showDetail.orderNumber}</span>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_COLORS[showDetail.status]}`}>
                  {STATUS_LABELS[showDetail.status]}
                </span>
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              {showDetail.customerName && (
                <p className="text-sm text-muted-foreground">Cliente: <span className="text-white">{showDetail.customerName}</span></p>
              )}
              {showDetail.notes && (
                <p className="text-sm text-muted-foreground">Obs: <span className="text-white">{showDetail.notes}</span></p>
              )}
              <p className="text-xs text-muted-foreground">
                Criado por <span className="text-white">{showDetail.userName}</span> em{" "}
                {format(new Date(showDetail.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
              </p>

              {/* Items */}
              <div className="border border-border rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border">
                      <th className="px-3 py-2 text-left text-muted-foreground">Produto</th>
                      <th className="px-3 py-2 text-right text-muted-foreground">Qtd</th>
                      <th className="px-3 py-2 text-right text-muted-foreground">Preço</th>
                      <th className="px-3 py-2 text-right text-muted-foreground">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {showDetail.items.map((item: OrderItem, i: number) => (
                      <tr key={i} className="border-b border-border/40">
                        <td className="px-3 py-2">
                          <div className="text-white">{item.productName}</div>
                          <div className="text-muted-foreground font-mono">{item.sku}</div>
                        </td>
                        <td className="px-3 py-2 text-right text-white">{item.quantity}</td>
                        <td className="px-3 py-2 text-right text-white">{toReal(item.unitPriceCents)}</td>
                        <td className="px-3 py-2 text-right text-green-300 font-semibold">{toReal(item.subtotalCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="px-3 py-2 bg-muted/20 space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Total Vendido</span>
                    <span className="text-green-300 font-bold">{toReal(showDetail.totalCents)}</span>
                  </div>
                  {isMaster && (
                    <>
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Custo Total</span>
                        <span className="text-amber-300">{toReal(showDetail.costTotalCents)}</span>
                      </div>
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-muted-foreground">Lucro Bruto</span>
                        <span className="text-emerald-300">{toReal(showDetail.totalCents - showDetail.costTotalCents)}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap gap-2 pt-1">
                {showDetail.status === "open" && (
                  <>
                    <Button
                      size="sm" variant="outline"
                      className="gap-1.5 border-green-500/40 text-green-300 hover:bg-green-500/10"
                      onClick={() => updateMutation.mutate({ id: showDetail.id, status: "closed" })}
                      disabled={updateMutation.isPending}
                    >
                      <CheckCircle2 size={14} /> Fechar Pedido
                    </Button>
                    <Button
                      size="sm" variant="outline"
                      className="gap-1.5 border-red-500/40 text-red-400 hover:bg-red-500/10"
                      onClick={() => updateMutation.mutate({ id: showDetail.id, status: "cancelled" })}
                      disabled={updateMutation.isPending}
                    >
                      <XCircle size={14} /> Cancelar
                    </Button>
                  </>
                )}
                {showDetail.status === "cancelled" && (
                  <Button
                    size="sm" variant="outline"
                    className="gap-1.5 border-blue-500/40 text-blue-300 hover:bg-blue-500/10"
                    onClick={() => updateMutation.mutate({ id: showDetail.id, status: "open" })}
                    disabled={updateMutation.isPending}
                  >
                    Reabrir Pedido
                  </Button>
                )}
                {isMaster && (
                  <Button
                    size="sm" variant="ghost"
                    className="gap-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 ml-auto"
                    onClick={() => { if (confirm("Excluir este pedido?")) deleteMutation.mutate(showDetail.id); }}
                    disabled={deleteMutation.isPending}
                  >
                    <Trash2 size={14} /> Excluir
                  </Button>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* ─── Edit Prices Modal (master only) ─── */}
      {isMaster && (
        <Dialog open={showPrices} onOpenChange={v => { if (!v) { setShowPrices(false); setPriceResult(null); setPriceSearch(""); } }}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><Tag size={16} /> Editar Preços por SKU</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground">Digite o SKU de uma variação para editar seu preço de custo e de venda padrão.</p>
              <div className="flex gap-2">
                <Input
                  placeholder="Digite ou escaneie o SKU..."
                  value={priceSearch}
                  onChange={e => setPriceSearch(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && searchPriceSku()}
                  className="font-mono"
                />
                <Button variant="outline" size="sm" onClick={searchPriceSku} disabled={priceLoading} className="shrink-0">
                  <Search size={14} />
                </Button>
              </div>
              {priceResult && (
                <div className="space-y-3">
                  <div className="bg-muted/30 rounded-lg p-3 text-sm">
                    <div className="font-semibold text-white">{priceResult.productName}</div>
                    <div className="text-muted-foreground">{priceResult.productColor} · Tam. {priceResult.size} · <span className="font-mono text-indigo-300">{priceResult.sku}</span></div>
                    <div className="text-xs text-muted-foreground mt-1">Estoque: {priceResult.quantity}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Preço de Custo (R$)</label>
                      <Input placeholder="0,00" value={editCost} onChange={e => setEditCost(e.target.value)} />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Preço de Venda (R$)</label>
                      <Input placeholder="0,00" value={editSale} onChange={e => setEditSale(e.target.value)} />
                    </div>
                  </div>
                  {parseCentsFromInput(editCost) > 0 && parseCentsFromInput(editSale) > 0 && (
                    <div className="text-xs text-muted-foreground bg-muted/20 rounded p-2">
                      Margem: <span className="text-emerald-300 font-semibold">
                        {(((parseCentsFromInput(editSale) - parseCentsFromInput(editCost)) / parseCentsFromInput(editSale)) * 100).toFixed(1)}%
                      </span>
                    </div>
                  )}
                  <Button className="w-full bg-indigo-600 hover:bg-indigo-700" onClick={savePrices} disabled={savingPrices}>
                    {savingPrices ? "Salvando..." : "Salvar Preços"}
                  </Button>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
