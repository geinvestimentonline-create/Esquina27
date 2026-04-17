import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Calculator, ChevronDown, ChevronUp, Search, Save, Pencil, Check, X, Info } from "lucide-react";

interface MarketplaceDef {
  key: string;
  label: string;
  shortLabel: string;
  color: string;
  defaultFee: number;
  note?: string;
}

const MARKETPLACES: MarketplaceDef[] = [
  { key: "shopee",      label: "Shopee",               shortLabel: "Shopee",      color: "bg-orange-500/20 text-orange-300",  defaultFee: 16 },
  { key: "amazon",      label: "Amazon",               shortLabel: "Amazon",      color: "bg-yellow-500/20 text-yellow-300",  defaultFee: 15 },
  { key: "ml_premium",  label: "ML Premium",            shortLabel: "ML Premium",  color: "bg-yellow-400/20 text-yellow-200",  defaultFee: 16,
    note: "Frete grátis incluso. Para itens abaixo de R$79, ML cobra frete adicional do vendedor." },
  { key: "ml_classico", label: "ML Clássico",           shortLabel: "ML Clássico", color: "bg-yellow-300/20 text-yellow-100",  defaultFee: 11,
    note: "Comprador paga o frete. Vendedor não arca com custo de envio." },
  { key: "shein",       label: "Shein",                shortLabel: "Shein",       color: "bg-pink-500/20 text-pink-300",      defaultFee: 20 },
  { key: "temu",        label: "Temu",                 shortLabel: "Temu",        color: "bg-red-500/20 text-red-300",        defaultFee: 8  },
];

// Shopee 2026 — Tabela de Comissões (Vendedor CNPJ)
const SHOPEE_TIERS = [
  { label: "Até R$79,99",         maxCents:  7999, pct: 18, fixedCents:  400 },
  { label: "R$80,00 – R$99,99",   maxCents:  9999, pct: 12, fixedCents: 1600 },
  { label: "R$100,00 – R$199,99", maxCents: 19999, pct: 12, fixedCents: 2000 },
  { label: "R$200,00 – R$499,99", maxCents: 49999, pct: 12, fixedCents: 2600 },
  { label: "Acima de R$500,00",   maxCents: Infinity, pct: 12, fixedCents: 2600 },
] as const;

function getShopeeTier(priceCents: number) {
  return SHOPEE_TIERS.find(t => priceCents <= t.maxCents) ?? SHOPEE_TIERS[SHOPEE_TIERS.length - 1];
}

/** Calcula preço Shopee iterativamente (taxa + fixo dependem do próprio preço) */
function calcShopeePrice(
  costCents: number,
  packagingCents: number,
  taxPct: number,
  adsPct: number,
  returnPct: number,
  marginPct: number,
): number {
  // Chuta inicial com a faixa mais alta de comissão para não subestimar
  let p = calcSalePrice(costCents, packagingCents, 400, 18, taxPct, adsPct, returnPct, marginPct);
  for (let i = 0; i < 15; i++) {
    const tier = getShopeeTier(p);
    const next = calcSalePrice(costCents, packagingCents, tier.fixedCents, tier.pct, taxPct, adsPct, returnPct, marginPct);
    if (next === p) break;
    p = next;
  }
  return p;
}

const STORAGE_KEY = "galpao27_pricing_cfg_v3";

interface PricingConfig {
  tax: number;
  fees: Record<string, number>;
  margin: number;
  ads: number;
  returnRate: number;
  packagingCents: number;
  mlPremiumShippingCents: number;
}

function loadConfig(): PricingConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        tax:                    p.tax                    ?? 12,
        fees:                   p.fees                   ?? Object.fromEntries(MARKETPLACES.map(m => [m.key, m.defaultFee])),
        margin:                 p.margin                 ?? 20,
        ads:                    p.ads                    ?? 0,
        returnRate:             p.returnRate             ?? 0,
        packagingCents:         p.packagingCents         ?? 0,
        mlPremiumShippingCents: p.mlPremiumShippingCents ?? 0,
      };
    }
  } catch {}
  return {
    tax: 12,
    fees: Object.fromEntries(MARKETPLACES.map(m => [m.key, m.defaultFee])),
    margin: 20,
    ads: 0,
    returnRate: 0,
    packagingCents: 0,
    mlPremiumShippingCents: 0,
  };
}

function saveConfig(cfg: PricingConfig) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}

/**
 * Fórmula:
 *   Preço = (Custo + Embalagem + FreteExtra) ÷ (1 − Taxa − Imposto − Ads − Devolução − Margem)
 *
 * "FreteExtra" é usado apenas no ML Premium para itens abaixo do limiar de frete grátis.
 */
function calcSalePrice(
  costCents: number,
  packagingCents: number,
  extraFixedCents: number,
  feePct: number,
  taxPct: number,
  adsPct: number,
  returnPct: number,
  marginPct: number,
): number {
  const denominator = 1 - (feePct + taxPct + adsPct + returnPct + marginPct) / 100;
  if (denominator <= 0) return 0;
  return Math.ceil((costCents + packagingCents + extraFixedCents) / denominator);
}

function toReal(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function parseCents(val: string): number {
  const cleaned = val.replace(/[^\d,]/g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : Math.round(n * 100);
}

function parsePct(val: string): number {
  const n = parseFloat(val.replace(",", "."));
  return isNaN(n) ? 0 : Math.max(0, Math.min(99, n));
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

  function set<K extends keyof PricingConfig>(key: K, val: PricingConfig[K]) {
    setCfg(prev => ({ ...prev, [key]: val }));
  }

  function setFee(mkey: string, val: string) {
    setCfg(prev => ({ ...prev, fees: { ...prev.fees, [mkey]: parsePct(val) } }));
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
    savePriceMutation.mutate({ id: v.id, costPriceCents: parseCents(editCost) });
  }

  function getExtraFixed(mkey: string): number {
    return mkey === "ml_premium" ? cfg.mlPremiumShippingCents : 0;
  }

  const fixedPct = cfg.tax + cfg.ads + cfg.returnRate + cfg.margin;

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

  const exampleCost = 2500;
  const exampleMlPremium = calcSalePrice(exampleCost, cfg.packagingCents, cfg.mlPremiumShippingCents, cfg.fees.ml_premium ?? 16, cfg.tax, cfg.ads, cfg.returnRate, cfg.margin);

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Calculator size={22} className="text-indigo-400" /> Precificação para Marketplaces
        </h1>
        <p className="text-muted-foreground text-sm mt-0.5">
          Calcule automaticamente o preço de anúncio com base em custo, taxas, impostos e margem
        </p>
      </div>

      {/* Settings Panel */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <button
          className="w-full flex items-center justify-between px-5 py-3.5 text-sm font-semibold text-white hover:bg-muted/20 transition-colors"
          onClick={() => setShowSettings(s => !s)}
        >
          <span>Taxas e Configurações Operacionais</span>
          {showSettings ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {showSettings && (
          <div className="border-t border-border px-5 pb-5 pt-4 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

              {/* Col 1: Marketplace fees */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                  Taxas dos Marketplaces (%)
                </p>
                <div className="space-y-3">
                  {/* Shopee — tabela de comissões tiered (não editável) */}
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="px-2 py-0.5 rounded text-xs font-semibold w-28 shrink-0 bg-orange-500/20 text-orange-300">Shopee</span>
                      <span className="text-[10px] text-orange-300/70 italic">Tabela 2026 (CNPJ) — automático</span>
                    </div>
                    <div className="ml-[7.5rem] border border-orange-500/20 rounded-md overflow-hidden text-[10px]">
                      <div className="grid grid-cols-3 gap-0 bg-orange-500/10 text-orange-200/60 font-semibold px-2 py-1">
                        <span>Faixa de preço</span><span className="text-center">Comissão</span><span className="text-right">Taxa Fixa</span>
                      </div>
                      {SHOPEE_TIERS.map((t, i) => (
                        <div key={i} className="grid grid-cols-3 gap-0 px-2 py-1 border-t border-orange-500/10 text-muted-foreground">
                          <span>{t.label}</span>
                          <span className="text-center text-orange-300">{t.pct}%</span>
                          <span className="text-right text-orange-200">{toReal(t.fixedCents)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Demais marketplaces — fee editável */}
                  {MARKETPLACES.filter(m => m.key !== "shopee").map(m => {
                    const total = (cfg.fees[m.key] ?? m.defaultFee) + fixedPct;
                    const invalid = total >= 100;
                    return (
                      <div key={m.key}>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-xs font-semibold w-28 shrink-0 ${m.color}`}>{m.shortLabel}</span>
                          <Input
                            value={String(cfg.fees[m.key] ?? m.defaultFee)}
                            onChange={e => setFee(m.key, e.target.value)}
                            className={`w-20 h-8 text-sm text-right ${invalid ? "border-red-500" : ""}`}
                            type="number" min={0} max={99} step={0.1}
                          />
                          <span className="text-muted-foreground text-sm">%</span>
                          {invalid && <span className="text-xs text-red-400">soma ≥ 100%</span>}
                        </div>
                        {m.note && (
                          <div className="flex items-start gap-1 mt-1 ml-30 pl-[7.5rem]">
                            <Info size={10} className="text-muted-foreground/60 mt-0.5 shrink-0" />
                            <p className="text-[10px] text-muted-foreground/60 leading-tight">{m.note}</p>
                          </div>
                        )}
                        {m.key === "ml_premium" && (
                          <div className="ml-[7.5rem] mt-1.5 flex items-center gap-2">
                            <span className="text-[10px] text-muted-foreground whitespace-nowrap">+ Frete extra (itens &lt; R$79)</span>
                            <span className="text-muted-foreground text-xs">R$</span>
                            <Input
                              value={(cfg.mlPremiumShippingCents / 100).toFixed(2).replace(".", ",")}
                              onChange={e => set("mlPremiumShippingCents", parseCents(e.target.value))}
                              className="w-20 h-7 text-xs text-right"
                              placeholder="0,00"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Col 2: Operational costs */}
              <div className="space-y-4">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Custos Operacionais (todos os canais)
                </p>

                <div>
                  <label className="text-xs text-muted-foreground mb-1.5 block">
                    Alíquota de Imposto (%)
                    <span className="ml-1 text-muted-foreground/60">· Simples ≈ 6–15%</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <Input value={String(cfg.tax)} onChange={e => set("tax", parsePct(e.target.value))}
                      className="w-24 h-8 text-sm text-right" type="number" min={0} max={50} step={0.1} />
                    <span className="text-muted-foreground text-sm">%</span>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-muted-foreground mb-1.5 block">
                    Publicidade / Ads (% do preço de venda)
                    <span className="ml-1 text-muted-foreground/60">· investimento em anúncios</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <Input value={String(cfg.ads)} onChange={e => set("ads", parsePct(e.target.value))}
                      className="w-24 h-8 text-sm text-right" type="number" min={0} max={50} step={0.1} />
                    <span className="text-muted-foreground text-sm">%</span>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-muted-foreground mb-1.5 block">
                    Taxa de Devolução (% do preço de venda)
                    <span className="ml-1 text-muted-foreground/60">· provisão para estornos</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <Input value={String(cfg.returnRate)} onChange={e => set("returnRate", parsePct(e.target.value))}
                      className="w-24 h-8 text-sm text-right" type="number" min={0} max={30} step={0.1} />
                    <span className="text-muted-foreground text-sm">%</span>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-muted-foreground mb-1.5 block">
                    Embalagem (R$ fixo por unidade)
                    <span className="ml-1 text-muted-foreground/60">· caixa, saco, etiqueta, fita…</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground text-sm">R$</span>
                    <Input
                      value={(cfg.packagingCents / 100).toFixed(2).replace(".", ",")}
                      onChange={e => set("packagingCents", parseCents(e.target.value))}
                      className="w-24 h-8 text-sm text-right" placeholder="0,00"
                    />
                    <span className="text-xs text-muted-foreground">por unidade</span>
                  </div>
                </div>
              </div>

              {/* Col 3: Margin + formula */}
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Margem de Lucro Líquida</p>
                    <span className="text-2xl font-bold text-indigo-300">{cfg.margin}%</span>
                  </div>
                  <Slider min={5} max={50} step={1} value={[cfg.margin]}
                    onValueChange={([v]) => set("margin", v)} className="w-full" />
                  <div className="flex justify-between text-xs text-muted-foreground mt-1">
                    <span>5%</span><span>25%</span><span>50%</span>
                  </div>
                </div>

                <div className="bg-muted/20 border border-border rounded-lg p-3 text-xs space-y-1.5">
                  <p className="text-white font-semibold text-sm">Fórmula</p>
                  <p className="text-muted-foreground font-mono text-[10px] leading-relaxed">
                    Preço = (Custo + Embalagem + Frete*) ÷ (1 − Taxas)
                  </p>
                  <p className="text-muted-foreground/60 text-[9px]">* Frete extra só no ML Premium</p>
                  <div className="border-t border-border/50 pt-1.5 space-y-0.5 text-muted-foreground">
                    <div className="flex justify-between"><span>Imposto</span><span className="text-white">{cfg.tax}%</span></div>
                    <div className="flex justify-between"><span>Publicidade</span><span className="text-white">{cfg.ads}%</span></div>
                    <div className="flex justify-between"><span>Devolução</span><span className="text-white">{cfg.returnRate}%</span></div>
                    <div className="flex justify-between"><span>Embalagem</span><span className="text-white">{toReal(cfg.packagingCents)}/un</span></div>
                    <div className="flex justify-between"><span>Frete ML Premium</span><span className="text-yellow-300">{toReal(cfg.mlPremiumShippingCents)}/un</span></div>
                    <div className="flex justify-between"><span>Margem líquida</span><span className="text-indigo-300">{cfg.margin}%</span></div>
                  </div>
                  <div className="border-t border-border/50 pt-1.5 text-muted-foreground text-[10px]">
                    Exemplo ML Premium (custo R$25):
                    <span className="text-green-300 font-bold ml-1">
                      {exampleMlPremium > 0 ? toReal(exampleMlPremium) : "inválido"}
                    </span>
                  </div>
                </div>

                <Button onClick={handleSaveConfig} size="sm" className="w-full gap-1.5 bg-indigo-600 hover:bg-indigo-700">
                  <Save size={14} /> Salvar Configurações
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick margin slider */}
      <div className="bg-card border border-border rounded-xl px-5 py-4 flex items-center gap-5 flex-wrap">
        <span className="text-sm font-semibold text-white shrink-0">Margem rápida:</span>
        <div className="flex-1 min-w-48">
          <Slider min={5} max={50} step={1} value={[cfg.margin]}
            onValueChange={([v]) => setCfg(prev => ({ ...prev, margin: v }))} />
        </div>
        <span className="text-2xl font-bold text-indigo-300 w-16 text-center">{cfg.margin}%</span>
        <span className="text-xs text-muted-foreground">Mude e os preços recalculam em tempo real</span>
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar produto, código ou SKU..."
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {/* ML info banner */}
      <div className="bg-yellow-900/20 border border-yellow-600/30 rounded-lg px-4 py-3 text-xs text-yellow-200/80 flex gap-2">
        <Info size={13} className="text-yellow-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-yellow-300">Mercado Livre — diferença entre Premium e Clássico:</span>{" "}
          <span className="text-yellow-200/70">
            No <strong>Premium</strong> (≈16%) o frete é grátis para o comprador — o vendedor arca com o envio embutido na taxa.
            Para produtos abaixo de R$79, o ML cobra um frete adicional fixo (~R$6–12) do vendedor; configure esse valor acima.
            No <strong>Clássico</strong> (≈11%) o comprador paga o frete, por isso a taxa da plataforma é menor.
          </span>
        </div>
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
              <div className="px-4 py-3 bg-muted/20 border-b border-border flex items-center gap-3">
                <div className="flex-1">
                  <span className="font-semibold text-white text-sm">{product.name}</span>
                  <span className="text-muted-foreground text-xs ml-2">#{product.code} · {product.color}</span>
                </div>
                <span className="text-xs text-muted-foreground">{product.variations.length} variação(ões)</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/50 text-muted-foreground">
                      <th className="px-4 py-2.5 text-left font-medium">SKU</th>
                      <th className="px-4 py-2.5 text-left font-medium">Tam.</th>
                      <th className="px-4 py-2.5 text-right font-medium">Estoque</th>
                      <th className="px-4 py-2.5 text-right font-medium">Custo</th>
                      {MARKETPLACES.map(m => (
                        <th key={m.key} className="px-4 py-2.5 text-right font-medium whitespace-nowrap">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${m.color}`}>{m.shortLabel}</span>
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

                          {/* Cost — editable by master */}
                          <td className="px-4 py-2.5 text-right">
                            {isEditing ? (
                              <div className="flex items-center justify-end gap-1">
                                <span className="text-muted-foreground">R$</span>
                                <Input
                                  value={editCost}
                                  onChange={e => setEditCost(e.target.value)}
                                  onKeyDown={e => { if (e.key === "Enter") commitEdit(v); if (e.key === "Escape") setEditingId(null); }}
                                  className="w-24 h-6 text-xs text-right py-0" autoFocus
                                />
                                <button onClick={() => commitEdit(v)} className="text-green-400 hover:text-green-300 ml-1"><Check size={13} /></button>
                                <button onClick={() => setEditingId(null)} className="text-red-400 hover:text-red-300"><X size={13} /></button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5 group">
                                <span className={hasCost ? "text-white font-semibold" : "text-muted-foreground italic"}>
                                  {hasCost ? toReal(cost) : "não definido"}
                                </span>
                                {isMaster && (
                                  <button onClick={() => startEdit(v)}
                                    className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-white">
                                    <Pencil size={11} />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Calculated price per marketplace */}
                          {MARKETPLACES.map(m => {
                            if (!hasCost) {
                              return <td key={m.key} className="px-4 py-2.5 text-right text-muted-foreground italic">—</td>;
                            }

                            // Shopee usa cálculo tiered 2026
                            if (m.key === "shopee") {
                              const price = calcShopeePrice(cost, cfg.packagingCents, cfg.tax, cfg.ads, cfg.returnRate, cfg.margin);
                              const tier  = getShopeeTier(price);
                              const feeAmt    = Math.round(price * tier.pct / 100) + tier.fixedCents;
                              const taxAmt    = Math.round(price * cfg.tax / 100);
                              const adsAmt    = Math.round(price * cfg.ads / 100);
                              const returnAmt = Math.round(price * cfg.returnRate / 100);
                              const netProfit = price - cost - cfg.packagingCents - feeAmt - taxAmt - adsAmt - returnAmt;
                              return (
                                <td key={m.key} className="px-4 py-2.5 text-right">
                                  <div className="font-bold text-green-300">{toReal(price)}</div>
                                  <div className="text-muted-foreground text-[10px]">
                                    lucro: <span className="text-emerald-400">{toReal(netProfit)}</span>
                                  </div>
                                  <div className="text-orange-400/60 text-[9px]">
                                    {tier.pct}% + {toReal(tier.fixedCents)} fixo
                                  </div>
                                </td>
                              );
                            }

                            const feePct = cfg.fees[m.key] ?? m.defaultFee;
                            const totalPct = feePct + fixedPct;
                            const invalid = totalPct >= 100;
                            const extra = getExtraFixed(m.key);

                            if (invalid) {
                              return <td key={m.key} className="px-4 py-2.5 text-right text-red-400 text-[10px]">inválido</td>;
                            }

                            const price = calcSalePrice(cost, cfg.packagingCents, extra, feePct, cfg.tax, cfg.ads, cfg.returnRate, cfg.margin);
                            const feeAmt    = Math.round(price * feePct / 100);
                            const taxAmt    = Math.round(price * cfg.tax / 100);
                            const adsAmt    = Math.round(price * cfg.ads / 100);
                            const returnAmt = Math.round(price * cfg.returnRate / 100);
                            const netProfit = price - cost - cfg.packagingCents - extra - feeAmt - taxAmt - adsAmt - returnAmt;

                            return (
                              <td key={m.key} className="px-4 py-2.5 text-right">
                                <div className="font-bold text-green-300">{toReal(price)}</div>
                                <div className="text-muted-foreground text-[10px]">
                                  lucro: <span className="text-emerald-400">{toReal(netProfit)}</span>
                                </div>
                                {m.key === "ml_premium" && extra > 0 && (
                                  <div className="text-yellow-400/70 text-[9px]">
                                    +{toReal(extra)} frete
                                  </div>
                                )}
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
