import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, ShieldAlert, Pencil, Check, X, TrendingUp, DollarSign, PackageSearch, Copy } from "lucide-react";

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
  return res.json();
}

function toReal(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function parseCents(val: string): number {
  const cleaned = val.replace(/[^\d,]/g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : Math.round(n * 100);
}

interface Variation {
  id: number;
  sku: string;
  size: string;
  quantity: number;
  costPriceCents: number;
  salePriceCents: number;
}

interface Product {
  id: number;
  code: string;
  name: string;
  color: string;
  imageUrl: string | null;
  variations: Variation[];
}

type PriceField = "cost" | "sale";

// Generic inline edit cell
function EditableCell({
  value,
  onCommit,
  inputClass = "h-5 w-24 text-xs py-0",
  display,
  uppercase = false,
  numeric = false,
}: {
  value: string;
  onCommit: (val: string) => void;
  inputClass?: string;
  display: React.ReactNode;
  uppercase?: boolean;
  numeric?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  function start() {
    setDraft(value);
    setEditing(true);
  }

  function commit() {
    const v = uppercase ? draft.trim().toUpperCase() : draft.trim();
    if (v) onCommit(v);
    setEditing(false);
  }

  function cancel() { setEditing(false); }

  if (editing) {
    return (
      <div className="flex items-center gap-1">
        <Input
          value={draft}
          type={numeric ? "number" : "text"}
          min={numeric ? 0 : undefined}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") cancel(); }}
          className={inputClass}
          autoFocus
        />
        <button onClick={commit} className="text-green-400 hover:text-green-300"><Check size={12} /></button>
        <button onClick={cancel} className="text-red-400 hover:text-red-300"><X size={12} /></button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 group cursor-pointer" onClick={start}>
      {display}
      <Pencil size={10} className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-white flex-shrink-0" />
    </div>
  );
}

export default function MasterProductsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const qc = useQueryClient();

  const [search, setSearch] = useState("");

  // Price editing (replicated across siblings)
  const [editingPriceId, setEditingPriceId] = useState<number | null>(null);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [editField, setEditField] = useState<PriceField | null>(null);
  const [editValue, setEditValue] = useState("");

  if (user?.role !== "master") {
    return (
      <div className="p-10 flex flex-col items-center gap-4 text-center">
        <ShieldAlert size={40} className="text-red-400" />
        <p className="text-lg font-semibold text-white">Acesso restrito</p>
        <p className="text-muted-foreground text-sm">Esta página é exclusiva para o usuário master.</p>
        <Button onClick={() => navigate("/")} variant="outline" size="sm">Voltar ao início</Button>
      </div>
    );
  }

  const { data: products = [], isLoading } = useQuery<Product[]>({
    queryKey: ["master-products"],
    queryFn: () => apiFetch("/api/pricing/products"),
  });

  // --- Product mutation (name, color) ---
  const productMutation = useMutation({
    mutationFn: ({ id, ...body }: { id: number; name?: string; color?: string }) =>
      apiFetch(`/api/products/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["master-products"] }),
    onError: () => toast({ title: "Erro ao salvar", variant: "destructive" }),
  });

  // --- Variation mutation (size, sku, quantity) ---
  const variationMutation = useMutation({
    mutationFn: ({ id, ...body }: { id: number; size?: string; sku?: string; quantity?: number }) =>
      apiFetch(`/api/variations/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["master-products"] }),
    onError: () => toast({ title: "Erro ao salvar", variant: "destructive" }),
  });

  // --- Price mutation (replicates to all siblings) ---
  const savePriceMutation = useMutation({
    mutationFn: ({ id, costPriceCents, salePriceCents }: { id: number; costPriceCents?: number; salePriceCents?: number }) =>
      apiFetch(`/api/pricing/variation/${id}`, { method: "PATCH", body: JSON.stringify({ costPriceCents, salePriceCents }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["master-products"] });
      qc.invalidateQueries({ queryKey: ["pricing-products"] });
    },
    onError: () => toast({ title: "Erro ao salvar preço", variant: "destructive" }),
  });

  function startEditPrice(product: Product, v: Variation, field: PriceField) {
    setEditingPriceId(v.id);
    setEditingProductId(product.id);
    setEditField(field);
    const val = field === "cost" ? v.costPriceCents : v.salePriceCents;
    setEditValue((val / 100).toFixed(2).replace(".", ","));
  }

  async function commitPrice(v: Variation) {
    const cents = parseCents(editValue);
    const field = editField;
    if (!field) return;
    const productId = editingProductId;
    setEditingPriceId(null); setEditField(null); setEditingProductId(null);

    await savePriceMutation.mutateAsync({
      id: v.id,
      ...(field === "cost" ? { costPriceCents: cents } : { salePriceCents: cents }),
    });

    const product = products.find(p => p.id === productId);
    if (!product) return;
    const siblings = product.variations.filter(s => s.id !== v.id);
    if (siblings.length > 0) {
      await Promise.all(siblings.map(s =>
        apiFetch(`/api/pricing/variation/${s.id}`, {
          method: "PATCH",
          body: JSON.stringify(field === "cost" ? { costPriceCents: cents } : { salePriceCents: cents }),
        })
      ));
      qc.invalidateQueries({ queryKey: ["master-products"] });
      qc.invalidateQueries({ queryKey: ["pricing-products"] });
    }

    toast({
      title: `${field === "cost" ? "Custo" : "Venda"} atualizado!`,
      description: siblings.length > 0 ? `Replicado para mais ${siblings.length} variação(ões).` : undefined,
    });
  }

  function cancelPrice() { setEditingPriceId(null); setEditField(null); setEditingProductId(null); }

  const filtered = products.filter(p => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) ||
      p.color.toLowerCase().includes(q) || p.variations.some(v => v.sku.toLowerCase().includes(q));
  });

  const totalSkus = products.flatMap(p => p.variations).length;
  const totalUnits = products.flatMap(p => p.variations).reduce((s, v) => s + v.quantity, 0);
  const totalCostStock = products.flatMap(p => p.variations).reduce((s, v) => s + v.costPriceCents * v.quantity, 0);
  const totalSaleStock = products.flatMap(p => p.variations).reduce((s, v) => s + v.salePriceCents * v.quantity, 0);
  const withCost = products.flatMap(p => p.variations).filter(v => v.costPriceCents > 0).length;
  const withSale = products.flatMap(p => p.variations).filter(v => v.salePriceCents > 0).length;

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <ShieldAlert size={20} className="text-indigo-400" /> Produtos — Visão Master
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Clique em qualquer campo para editar diretamente na tabela.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-muted-foreground text-xs mb-1">Total SKUs</p>
          <p className="text-2xl font-bold text-white">{totalSkus}</p>
          <p className="text-xs text-muted-foreground">{products.length} produtos</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-muted-foreground text-xs mb-1">Total em Estoque</p>
          <p className="text-2xl font-bold text-white">{totalUnits}</p>
          <p className="text-xs text-muted-foreground">unidades</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-1.5 mb-1">
            <DollarSign size={12} className="text-red-400" />
            <p className="text-muted-foreground text-xs">Custo Total em Estoque</p>
          </div>
          <p className="text-xl font-bold text-red-300">{toReal(totalCostStock)}</p>
          <p className="text-xs text-muted-foreground">{withCost}/{totalSkus} SKUs com custo</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-1.5 mb-1">
            <TrendingUp size={12} className="text-green-400" />
            <p className="text-muted-foreground text-xs">Valor de Venda em Estoque</p>
          </div>
          <p className="text-xl font-bold text-green-300">{toReal(totalSaleStock)}</p>
          <p className="text-xs text-muted-foreground">{withSale}/{totalSkus} SKUs com preço</p>
        </div>
      </div>

      <div className="relative">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar produto, código, cor ou SKU..."
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div className="flex items-start gap-2 text-xs text-muted-foreground bg-indigo-500/5 border border-indigo-500/20 rounded-lg px-3 py-2.5">
        <Copy size={13} className="text-indigo-400 mt-0.5 shrink-0" />
        <span>
          Passe o mouse sobre qualquer campo e clique no <strong className="text-white">lápis</strong> para editar.
          Editar <strong className="text-red-300">Custo</strong> ou <strong className="text-green-300">Venda</strong> replica automaticamente para todas as variações do produto.
        </span>
      </div>

      {isLoading ? (
        <div className="text-center py-16 text-muted-foreground text-sm">Carregando produtos...</div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <PackageSearch size={36} className="text-muted-foreground/40" />
          <p className="text-muted-foreground text-sm">{search ? "Nenhum produto encontrado." : "Nenhum produto cadastrado."}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(product => {
            const prodCost = product.variations.reduce((s, v) => s + v.costPriceCents * v.quantity, 0);
            const prodSale = product.variations.reduce((s, v) => s + v.salePriceCents * v.quantity, 0);

            return (
              <div key={product.id} className="bg-card border border-border rounded-xl overflow-hidden">
                {/* Product header */}
                <div className="px-4 py-3 bg-muted/20 border-b border-border flex items-center gap-3 flex-wrap">
                  <div className="flex-1 min-w-0 flex items-center gap-2 flex-wrap">
                    {/* Editable name */}
                    <EditableCell
                      value={product.name}
                      inputClass="h-6 w-44 text-sm py-0 font-semibold"
                      display={<span className="font-semibold text-white text-sm">{product.name}</span>}
                      onCommit={val => productMutation.mutate({ id: product.id, name: val })}
                    />
                    <span className="text-muted-foreground text-xs">#{product.code} ·</span>
                    {/* Editable color */}
                    <EditableCell
                      value={product.color}
                      inputClass="h-5 w-28 text-xs py-0"
                      uppercase
                      display={<span className="text-muted-foreground text-xs">{product.color}</span>}
                      onCommit={val => productMutation.mutate({ id: product.id, color: val })}
                    />
                  </div>
                  <div className="flex items-center gap-4 text-xs shrink-0">
                    <span className="text-muted-foreground">
                      Custo: <span className="text-red-300 font-semibold">{toReal(prodCost)}</span>
                    </span>
                    <span className="text-muted-foreground">
                      Venda: <span className="text-green-300 font-semibold">{toReal(prodSale)}</span>
                    </span>
                    <span className="text-muted-foreground">{product.variations.length} var.</span>
                  </div>
                </div>

                {/* Variations table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/50 text-muted-foreground">
                        <th className="px-4 py-2.5 text-left font-medium">SKU</th>
                        <th className="px-4 py-2.5 text-left font-medium">Tamanho</th>
                        <th className="px-4 py-2.5 text-right font-medium">Estoque</th>
                        <th className="px-4 py-2.5 text-right font-medium">Preço de Custo</th>
                        <th className="px-4 py-2.5 text-right font-medium">Preço de Venda</th>
                        <th className="px-4 py-2.5 text-right font-medium">Margem</th>
                      </tr>
                    </thead>
                    <tbody>
                      {product.variations.map(v => {
                        const isEditingPrice = editingPriceId === v.id;
                        const hasCost = v.costPriceCents > 0;
                        const hasSale = v.salePriceCents > 0;
                        const margin = hasCost && hasSale
                          ? ((v.salePriceCents - v.costPriceCents) / v.salePriceCents * 100).toFixed(1)
                          : null;

                        return (
                          <tr key={v.id} className="border-b border-border/30 hover:bg-muted/10 transition-colors">

                            {/* SKU — editable */}
                            <td className="px-4 py-2.5">
                              <EditableCell
                                value={v.sku}
                                inputClass="h-5 w-36 text-xs py-0 font-mono"
                                uppercase
                                display={<span className="font-mono text-indigo-300">{v.sku}</span>}
                                onCommit={val => variationMutation.mutate({ id: v.id, sku: val })}
                              />
                            </td>

                            {/* Size — editable */}
                            <td className="px-4 py-2.5 text-white">
                              <EditableCell
                                value={v.size}
                                inputClass="h-5 w-16 text-xs py-0"
                                uppercase
                                display={<span className="text-white">{v.size}</span>}
                                onCommit={val => variationMutation.mutate({ id: v.id, size: val })}
                              />
                            </td>

                            {/* Stock — editable */}
                            <td className="px-4 py-2.5 text-right">
                              <div className="flex justify-end">
                                <EditableCell
                                  value={String(v.quantity)}
                                  inputClass="h-5 w-16 text-xs py-0 text-right"
                                  numeric
                                  display={
                                    <span className={v.quantity === 0 ? "text-red-400" : v.quantity <= 5 ? "text-amber-400" : "text-green-400"}>
                                      {v.quantity}
                                    </span>
                                  }
                                  onCommit={val => variationMutation.mutate({ id: v.id, quantity: parseInt(val) || 0 })}
                                />
                              </div>
                            </td>

                            {/* Cost price */}
                            <td className="px-4 py-2.5 text-right">
                              {isEditingPrice && editField === "cost" ? (
                                <div className="flex items-center justify-end gap-1">
                                  <span className="text-muted-foreground">R$</span>
                                  <Input value={editValue} onChange={e => setEditValue(e.target.value)}
                                    onKeyDown={e => { if (e.key === "Enter") commitPrice(v); if (e.key === "Escape") cancelPrice(); }}
                                    className="w-24 h-6 text-xs text-right py-0" autoFocus />
                                  <button onClick={() => commitPrice(v)} className="text-green-400 hover:text-green-300 ml-1"><Check size={13} /></button>
                                  <button onClick={cancelPrice} className="text-red-400 hover:text-red-300"><X size={13} /></button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-end gap-1.5 group">
                                  <span className={hasCost ? "text-red-300 font-semibold" : "text-muted-foreground italic"}>
                                    {hasCost ? toReal(v.costPriceCents) : "—"}
                                  </span>
                                  <button onClick={() => startEditPrice(product, v, "cost")}
                                    className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-white">
                                    <Pencil size={11} />
                                  </button>
                                </div>
                              )}
                            </td>

                            {/* Sale price */}
                            <td className="px-4 py-2.5 text-right">
                              {isEditingPrice && editField === "sale" ? (
                                <div className="flex items-center justify-end gap-1">
                                  <span className="text-muted-foreground">R$</span>
                                  <Input value={editValue} onChange={e => setEditValue(e.target.value)}
                                    onKeyDown={e => { if (e.key === "Enter") commitPrice(v); if (e.key === "Escape") cancelPrice(); }}
                                    className="w-24 h-6 text-xs text-right py-0" autoFocus />
                                  <button onClick={() => commitPrice(v)} className="text-green-400 hover:text-green-300 ml-1"><Check size={13} /></button>
                                  <button onClick={cancelPrice} className="text-red-400 hover:text-red-300"><X size={13} /></button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-end gap-1.5 group">
                                  <span className={hasSale ? "text-green-300 font-semibold" : "text-muted-foreground italic"}>
                                    {hasSale ? toReal(v.salePriceCents) : "—"}
                                  </span>
                                  <button onClick={() => startEditPrice(product, v, "sale")}
                                    className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-white">
                                    <Pencil size={11} />
                                  </button>
                                </div>
                              )}
                            </td>

                            {/* Margin */}
                            <td className="px-4 py-2.5 text-right">
                              {margin !== null ? (
                                <span className={parseFloat(margin) >= 20 ? "text-emerald-400 font-semibold" : parseFloat(margin) >= 10 ? "text-amber-400" : "text-red-400"}>
                                  {margin}%
                                </span>
                              ) : (
                                <span className="text-muted-foreground italic">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
