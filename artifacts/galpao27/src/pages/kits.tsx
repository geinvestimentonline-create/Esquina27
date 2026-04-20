import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { Search, Plus, Trash2, Package, X, ChevronDown, ChevronRight, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { printKitLabels } from "@/lib/print-labels";

interface KitItem {
  id: number;
  variationId: number;
  quantity: number;
  sku: string;
  size: string;
  stockQty: number;
  productName: string;
  productColor: string;
}

interface Kit {
  id: number;
  name: string;
  kitSku: string;
  createdAt: string;
  items: KitItem[];
}

interface Variation {
  id: number;
  sku: string;
  size: string;
  quantity: number;
  productName: string;
  productColor: string;
}

async function apiFetch(url: string, options: RequestInit = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    credentials: "include",
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.error || "Erro");
  }
  if (res.status === 204) return null;
  return res.json();
}

async function fetchVariations(): Promise<Variation[]> {
  const data = await apiFetch("/api/variations?page=1&limit=5000");
  return (data.items ?? []).map((v: { id: number; sku: string; size: string; quantity: number; productName: string; productColor: string }) => ({
    id: v.id,
    sku: v.sku,
    size: v.size,
    quantity: v.quantity,
    productName: v.productName,
    productColor: v.productColor,
  }));
}

export default function KitsPage() {
  const { isMaster } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");

  // Form state
  const [formName, setFormName] = useState("");
  const [formSku, setFormSku] = useState("");
  const [formItems, setFormItems] = useState<{ variationId: number; quantity: number; sku: string; productName: string }[]>([]);
  const [varSearch, setVarSearch] = useState("");

  const { data: kits = [], isLoading } = useQuery<Kit[]>({
    queryKey: ["kits"],
    queryFn: () => apiFetch("/api/kits"),
  });

  const { data: variations = [] } = useQuery<Variation[]>({
    queryKey: ["all-variations-kits"],
    queryFn: fetchVariations,
    enabled: showForm,
  });

  const createMutation = useMutation({
    mutationFn: () => apiFetch("/api/kits", {
      method: "POST",
      body: JSON.stringify({ name: formName, kitSku: formSku, items: formItems }),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kits"] });
      toast({ title: "Kit criado!" });
      setShowForm(false);
      setFormName(""); setFormSku(""); setFormItems([]); setVarSearch("");
    },
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/kits/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["kits"] }),
    onError: (e: Error) => toast({ title: "Erro ao excluir", description: e.message, variant: "destructive" }),
  });

  const filteredVars = varSearch.trim().length < 2 ? [] : variations.filter(v => {
    const q = varSearch.toLowerCase();
    return v.sku.toLowerCase().includes(q) || v.productName.toLowerCase().includes(q) || v.size.toLowerCase().includes(q);
  }).slice(0, 20);

  function addItem(v: Variation) {
    if (formItems.find(i => i.variationId === v.id)) return;
    setFormItems(prev => [...prev, { variationId: v.id, quantity: 1, sku: v.sku, productName: v.productName }]);
    setVarSearch("");
  }

  function removeItem(variationId: number) {
    setFormItems(prev => prev.filter(i => i.variationId !== variationId));
  }

  function updateItemQty(variationId: number, qty: number) {
    setFormItems(prev => prev.map(i => i.variationId === variationId ? { ...i, quantity: qty } : i));
  }

  function toggleExpand(id: number) {
    setExpanded(prev => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

  const filtered = kits.filter(k => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return k.name.toLowerCase().includes(q) || k.kitSku.toLowerCase().includes(q);
  });

  if (!isMaster) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-muted-foreground text-sm">
        Acesso restrito ao administrador.
      </div>
    );
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Kits</h1>
          <p className="text-muted-foreground text-sm">Defina kits com múltiplos SKUs. A baixa desconta cada componente automaticamente.</p>
        </div>
        <Button onClick={() => setShowForm(v => !v)} size="sm">
          <Plus size={14} className="mr-1.5" />
          Novo kit
        </Button>
      </div>

      {/* Create form */}
      {showForm && (
        <div className="bg-card border border-card-border rounded-xl p-4 space-y-4">
          <p className="text-sm font-semibold text-foreground">Criar novo kit</p>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-sm">Nome do kit</Label>
              <Input value={formName} onChange={e => setFormName(e.target.value)} placeholder="Ex: Kit Escorredor 3x20" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm">SKU do kit</Label>
              <Input
                value={formSku}
                onChange={e => setFormSku(e.target.value.toUpperCase())}
                placeholder="Ex: KIT-ESC-3X20"
                className="font-mono"
              />
            </div>
          </div>

          {/* Component search */}
          <div className="space-y-1.5">
            <Label className="text-sm">Componentes do kit</Label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                className="pl-9"
                placeholder="Buscar SKU ou produto para adicionar..."
                value={varSearch}
                onChange={e => setVarSearch(e.target.value)}
              />
              {filteredVars.length > 0 && (
                <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {filteredVars.map(v => (
                    <button
                      key={v.id}
                      type="button"
                      className="w-full text-left px-3 py-2 text-xs hover:bg-muted transition-colors border-b border-border/40 last:border-0"
                      onClick={() => addItem(v)}
                    >
                      <span className="font-mono text-indigo-300">{v.sku}</span>
                      <span className="text-muted-foreground ml-2">{v.productName} — TAM: {v.size}</span>
                      <span className="text-green-400 ml-2">({v.quantity} em estoque)</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">Digite pelo menos 2 caracteres para buscar</p>
          </div>

          {/* Items list */}
          {formItems.length > 0 && (
            <div className="space-y-2">
              {formItems.map(item => (
                <div key={item.variationId} className="flex items-center gap-3 bg-muted/20 rounded-lg px-3 py-2">
                  <span className="font-mono text-indigo-300 text-xs flex-1">{item.sku}</span>
                  <span className="text-xs text-muted-foreground truncate max-w-32">{item.productName}</span>
                  <div className="flex items-center gap-1.5">
                    <Label className="text-xs text-muted-foreground whitespace-nowrap">Qtd/kit:</Label>
                    <Input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={e => updateItemQty(item.variationId, parseInt(e.target.value) || 1)}
                      className="h-6 w-14 text-xs py-0 text-center"
                    />
                  </div>
                  <button onClick={() => removeItem(item.variationId)} className="text-muted-foreground hover:text-red-400 transition-colors">
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-2 justify-end">
            <Button variant="outline" size="sm" onClick={() => { setShowForm(false); setFormName(""); setFormSku(""); setFormItems([]); }}>
              Cancelar
            </Button>
            <Button
              size="sm"
              disabled={!formName || !formSku || formItems.length === 0 || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? "Salvando..." : "Salvar kit"}
            </Button>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar kit..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {/* Kit list */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground text-sm">Carregando...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground text-sm">
          <Package size={36} className="mx-auto mb-3 opacity-20" />
          <p>{search ? "Nenhum kit encontrado." : "Nenhum kit cadastrado ainda."}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(kit => (
            <div key={kit.id} className="bg-card border border-card-border rounded-xl overflow-hidden">
              <div
                className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-muted/20 transition-colors"
                onClick={() => toggleExpand(kit.id)}
              >
                {expanded.has(kit.id) ? <ChevronDown size={14} className="text-muted-foreground" /> : <ChevronRight size={14} className="text-muted-foreground" />}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground">{kit.name}</p>
                  <p className="text-xs font-mono text-indigo-300">{kit.kitSku}</p>
                </div>
                <span className="text-xs text-muted-foreground">{kit.items.length} componente{kit.items.length !== 1 ? "s" : ""}</span>
                <button
                  title="Imprimir etiqueta do kit"
                  onClick={e => {
                    e.stopPropagation();
                    const desc = kit.items.map(i => `${i.quantity}x ${i.sku}`).join(" + ");
                    printKitLabels([{ kitSku: kit.kitSku, name: kit.name, itemsDescription: desc }]);
                  }}
                  className="text-muted-foreground hover:text-orange-400 transition-colors ml-1"
                >
                  <Printer size={14} />
                </button>
                <button
                  onClick={e => { e.stopPropagation(); deleteMutation.mutate(kit.id); }}
                  className="text-muted-foreground hover:text-red-400 transition-colors ml-1"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              {expanded.has(kit.id) && (
                <div className="border-t border-border/50 divide-y divide-border/30">
                  {kit.items.map(item => (
                    <div key={item.id} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                      <span className="font-mono text-indigo-300 w-40 truncate">{item.sku}</span>
                      <span className="text-muted-foreground flex-1 truncate">{item.productName} · TAM: {item.size}</span>
                      <span className="font-semibold text-foreground">{item.quantity}× por kit</span>
                      <span className={item.stockQty === 0 ? "text-red-400" : item.stockQty <= 5 ? "text-amber-400" : "text-green-400"}>
                        {item.stockQty} em estoque
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
