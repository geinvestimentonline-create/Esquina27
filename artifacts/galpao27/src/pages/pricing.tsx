import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Calculator, ChevronDown, ChevronUp, Search, Save, Pencil, Check, X } from "lucide-react";

const MARKETPLACES = [
  { key: "shopee",    label: "Shopee",          color: "bg-orange-500/20 text-orange-300",  defaultFee: 16 },
  { key: "amazon",    label: "Amazon",           color: "bg-yellow-500/20 text-yellow-300",  defaultFee: 15 },
  { key: "ml",        label: "Mercado Livre",    color: "bg-yellow-400/20 text-yellow-200",  defaultFee: 16 },
  { key: "shein",     label: "Shein",            color: "bg-pink-500/20 text-pink-300",       defaultFee: 20 },
  { key: "temu",      label: "Temu",             color: "bg-red-500/20 text-red-300",         defaultFee: 8  },
];

const STORAGE_KEY = "galpao27_pricing_cfg";

interface PricingConfig {
  tax: number;
  fees: Record<string, number>;
  margin: number;
}

function loadConfig(): PricingConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    tax: 12,
    fees: Object.fromEntries(MARKETPLACES.map(m => [m.key, m.defaultFee])),
    margin: 20,
  };
}

function saveConfig(cfg: PricingConfig) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}

function calcSalePrice(costCents: number, feePct: number, taxPct: number, marginPct: number): number {
  const denominator = 1 - (feePct + taxPct + marginPct) / 100;
  if (denominator <= 0) return 0;
  return Math.ceil(costCents / denominator);
}

function toReal(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function parseCents(val: string): number {
  const cleaned = val.replace(/[^\d,]/g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : Math.round(n * 100);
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
  return res.json();
}

interface Variation { id: number; sku: string; size: string; quantity: number; costPriceCents: number; salePriceCents: number; }
interface Product   { id: number; code: string; name: string; color: string; imageUrl: string | null; variations: Variation[]; }

export default function PricingPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const isMaster = user?.role === "master";

  const [cfg, setCfg] = useState<PricingConfig>(loadConfig);
  const [showSettings, setShowSettings] = useState(true);
  const [search, setSearch] = useState("");

  // Editing state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editCost, setEditCost] = useState("");

  const { data: products = [], isLoading } = useQuery<Product[]>({
    queryKey: ["pricing-products"],
    queryFn: () => apiFetch("/api/pricing/products"),
  });

  const savePriceMutation = useMutation({
    mutationFn: ({ id, costPriceCents }: { id: number; costPriceCents: number }) =>
      apiFetch(`/api/pricing/variation/${id}`, { method: "PATCH", body: JSON.stringify({ costPriceCents }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pricing-products"] });
      setEditingId(null);
      toast({ title: "Custo atualizado!" });
    },
    onError: () => toast({ title: "Erro ao salvar", variant: "destructive" }),
  });

  function handleCfgChange<K extends keyof PricingConfig>(key: K, val: PricingConfig[K]) {
    setCfg(prev => ({ ...prev, [key]: val }));
  }

  function handleFeeChange(mkey: string, val: string) {
    const n = parseFloat(val.replace(",", "."));
    setCfg(prev => ({ ...prev, fees: { ...prev.fees, [mkey]: isNaN(n) ? 0 : n } }));
  }

  function handleSaveConfig() {
    saveConfig(cfg);
    toast({ title: "Configurações salvas!" });
  }

  function startEdit(v: Variation) {
    setEditingId(v.id);
    setEditCost((v.costPriceCents / 100).toFixed(2).replace(".", ","));
  }

  function commitEdit(v: Variation) {
    const cents = parseCents(editCost);
    savePriceMutation.mutate({ id: v.id, costPriceCents: cents });
  }

  const filtered = products.filter(p => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      p.color.toLowerCase().includes(q) ||
      p.variations.some(v => v.sku.toLowerCase().includes(q))
    );
  });

  const totalCombination = MARKETPLACES.reduce((s, m) => s + cfg.fees[m.key] / 100, 0) + cfg.tax / 100 + cfg.margin / 100;
  const isInvalid = totalCombination >= 1;

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Calculator size={22} className="text-indigo-400" /> Precificação para Marketplaces
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Calcule automaticamente o preço de anúncio com base no custo, taxas e margem de lucro
          </p>
        </div>
      </div>

      {/* Settings Panel */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <button
          className="w-full flex items-center justify-between px-5 py-3.5 text-sm font-semibold text-white hover:bg-muted/20 transition-colors"
          onClick={() => setShowSettings(s => !s)}
        >
          <span>Taxas e Configurações</span>
          {showSettings ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {showSettings && (
          <div className="px-5 pb-5 space-y-5 border-t border-border pt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Marketplace fees */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Taxas dos Marketplaces (%)</p>
                <div className="space-y-2">
                  {MARKETPLACES.map(m => (
                    <div key={m.key} className="flex items-center gap-3">
                      <span className={`px-2 py-0.5 rounded text-xs font-semibold w-32 shrink-0 ${m.color}`}>{m.label}</span>
                      <div className="flex items-center gap-1">
                        <Input
                          value={String(cfg.fees[m.key] ?? m.defaultFee)}
                          onChange={e => handleFeeChange(m.key, e.target.value)}
                          className="w-20 h-8 text-sm text-right"
                          type="number" min={0} max={99} step={0.1}
                        />
                        <span className="text-muted-foreground text-sm">%</span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        ex: produto R$100 → desconta R${(cfg.fees[m.key] ?? m.defaultFee).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tax + Margin */}
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Alíquota de Imposto (%)</p>
                  <div className="flex items-center gap-2">
                    <Input
                      value={String(cfg.tax)}
                      onChange={e => handleCfgChange("tax", parseFloat(e.target.value.replace(",", ".")) || 0)}
                      className="w-24 h-9 text-sm text-right"
                      type="number" min={0} max={50} step={0.1}
                    />
                    <span className="text-muted-foreground text-sm">%</span>
                    <span className="text-xs text-muted-foreground">(Simples Nacional ≈ 6–15%, Lucro Presumido ≈ 8–11%)</span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Margem de Lucro Líquida</p>
                    <span className="text-lg font-bold text-indigo-300">{cfg.margin}%</span>
                  </div>
                  <Slider
                    min={5} max={50} step={1}
                    value={[cfg.margin]}
                    onValueChange={([v]) => handleCfgChange("margin", v)}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-muted-foreground mt-1">
                    <span>5%</span><span>25%</span><span>50%</span>
                  </div>
                </div>

                {isInvalid && (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2 text-xs text-red-400">
                    A soma das taxas + imposto + margem deve ser menor que 100%. Ajuste os valores.
                  </div>
                )}

                <div className="bg-muted/30 rounded-lg p-3 text-xs space-y-1 font-mono">
                  <p className="text-muted-foreground font-sans font-semibold mb-2">Fórmula de Cálculo:</p>
                  <p className="text-white">Preço = Custo ÷ (1 − Taxa − Imposto − Margem)</p>
                  <p className="text-muted-foreground mt-1 font-sans">
                    Exemplo Shopee: Custo R$25,00 → Preço = 25 ÷ (1 − {(cfg.fees.shopee / 100).toFixed(2)} − {(cfg.tax / 100).toFixed(2)} − {(cfg.margin / 100).toFixed(2)}) ={" "}
                    {isInvalid ? "inválido" : toReal(calcSalePrice(2500, cfg.fees.shopee ?? 16, cfg.tax, cfg.margin))}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button onClick={handleSaveConfig} size="sm" className="gap-1.5 bg-indigo-600 hover:bg-indigo-700">
                <Save size={14} /> Salvar Configurações
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Global margin quick slider */}
      <div className="bg-card border border-border rounded-xl px-5 py-4 flex items-center gap-5 flex-wrap">
        <span className="text-sm font-semibold text-white shrink-0">Margem de lucro rápida:</span>
        <div className="flex-1 min-w-48">
          <Slider
            min={5} max={50} step={1}
            value={[cfg.margin]}
            onValueChange={([v]) => setCfg(prev => ({ ...prev, margin: v }))}
          />
        </div>
        <span className="text-2xl font-bold text-indigo-300 w-16 text-center">{cfg.margin}%</span>
        <span className="text-xs text-muted-foreground">Altere e veja os preços recalcularem abaixo em tempo real</span>
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Buscar produto, código ou SKU..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Products Table */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground text-sm">Carregando produtos...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground text-sm">
          {search ? "Nenhum produto encontrado." : "Nenhum produto cadastrado ainda."}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(product => (
            <div key={product.id} className="bg-card border border-border rounded-xl overflow-hidden">
              {/* Product header */}
              <div className="px-4 py-3 bg-muted/20 border-b border-border flex items-center gap-3">
                <div className="flex-1">
                  <span className="font-semibold text-white text-sm">{product.name}</span>
                  <span className="text-muted-foreground text-xs ml-2">#{product.code} · {product.color}</span>
                </div>
                <span className="text-xs text-muted-foreground">{product.variations.length} variação(ões)</span>
              </div>

              {/* Variations table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/50 text-muted-foreground">
                      <th className="px-4 py-2.5 text-left font-medium">SKU</th>
                      <th className="px-4 py-2.5 text-left font-medium">Tam.</th>
                      <th className="px-4 py-2.5 text-right font-medium">Estoque</th>
                      <th className="px-4 py-2.5 text-right font-medium">Custo</th>
                      {MARKETPLACES.map(m => (
                        <th key={m.key} className="px-4 py-2.5 text-right font-medium">
                          <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${m.color}`}>{m.label}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {product.variations.map(v => {
                      const isEditing = editingId === v.id;
                      const cost = v.costPriceCents;
                      const hasCost = cost > 0;

                      return (
                        <tr key={v.id} className="border-b border-border/30 hover:bg-muted/10 transition-colors">
                          <td className="px-4 py-2.5 font-mono text-indigo-300">{v.sku}</td>
                          <td className="px-4 py-2.5 text-white">{v.size}</td>
                          <td className="px-4 py-2.5 text-right">
                            <span className={v.quantity === 0 ? "text-red-400" : v.quantity <= 5 ? "text-amber-400" : "text-green-400"}>
                              {v.quantity}
                            </span>
                          </td>

                          {/* Cost cell - editable by master */}
                          <td className="px-4 py-2.5 text-right">
                            {isEditing ? (
                              <div className="flex items-center justify-end gap-1">
                                <span className="text-muted-foreground">R$</span>
                                <Input
                                  value={editCost}
                                  onChange={e => setEditCost(e.target.value)}
                                  onKeyDown={e => { if (e.key === "Enter") commitEdit(v); if (e.key === "Escape") setEditingId(null); }}
                                  className="w-24 h-6 text-xs text-right py-0"
                                  autoFocus
                                />
                                <button onClick={() => commitEdit(v)} className="text-green-400 hover:text-green-300 ml-1">
                                  <Check size={13} />
                                </button>
                                <button onClick={() => setEditingId(null)} className="text-red-400 hover:text-red-300">
                                  <X size={13} />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5 group">
                                <span className={hasCost ? "text-white font-semibold" : "text-muted-foreground italic"}>
                                  {hasCost ? toReal(cost) : "não definido"}
                                </span>
                                {isMaster && (
                                  <button
                                    onClick={() => startEdit(v)}
                                    className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-white"
                                  >
                                    <Pencil size={11} />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Calculated prices per marketplace */}
                          {MARKETPLACES.map(m => {
                            if (!hasCost || isInvalid) {
                              return (
                                <td key={m.key} className="px-4 py-2.5 text-right text-muted-foreground italic">
                                  {!hasCost ? "—" : "inválido"}
                                </td>
                              );
                            }
                            const price = calcSalePrice(cost, cfg.fees[m.key] ?? m.defaultFee, cfg.tax, cfg.margin);
                            const feeAmt = Math.round(price * (cfg.fees[m.key] ?? m.defaultFee) / 100);
                            const taxAmt = Math.round(price * cfg.tax / 100);
                            const profit = price - cost - feeAmt - taxAmt;

                            return (
                              <td key={m.key} className="px-4 py-2.5 text-right">
                                <div className="font-bold text-green-300">{toReal(price)}</div>
                                <div className="text-muted-foreground text-[10px]">
                                  lucro: <span className="text-emerald-400">{toReal(profit)}</span>
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
