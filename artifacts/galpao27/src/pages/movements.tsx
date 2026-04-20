import { useState, useRef, useEffect } from "react";
import { useCreateMovement, getListAllVariationsQueryKey, getGetDashboardSummaryQueryKey, getListHistoryQueryKey } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PackagePlus, Search, X, Package, ChevronDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

const NOTE_PRESETS = ["Reposição fornecedor", "Venda", "Item danificado", "Devolução", "Ajuste de inventário"];

interface Product { id: number; code: string; name: string; color: string; }
interface Variation { id: number; size: string; quantity: number; }
interface KitItem { variationId: number; quantity: number; sku: string; productName: string; size: string; stockQty: number; }
interface Kit { id: number; name: string; kitSku: string; items: KitItem[]; }

async function apiFetch(url: string, options: RequestInit = {}) {
  const res = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...options.headers }, credentials: "include" });
  if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || "Erro"); }
  if (res.status === 204) return null;
  return res.json();
}

async function fetchAllProducts(): Promise<Product[]> {
  const res = await fetch("/api/products?page=1&limit=5000", { credentials: "include" });
  if (!res.ok) throw new Error("Erro");
  return (await res.json()).items ?? [];
}

async function fetchVariations(productId: number): Promise<Variation[]> {
  const res = await fetch(`/api/products/${productId}/variations`, { credentials: "include" });
  if (!res.ok) throw new Error("Erro");
  return res.json();
}

export default function MovementsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Mode: "individual" or "kit"
  const [mode, setMode] = useState<"individual" | "kit">("individual");

  // Individual mode state
  const [type, setType] = useState<"entry" | "exit" | "adjustment">("entry");
  const [variationId, setVariationId] = useState<string>("");
  const [quantity, setQuantity] = useState(1);
  const [newQuantity, setNewQuantity] = useState(0);
  const [note, setNote] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const [adjusting, setAdjusting] = useState(false);

  // Kit mode state
  const [kitSearch, setKitSearch] = useState("");
  const [selectedKit, setSelectedKit] = useState<Kit | null>(null);
  const [kitsQty, setKitsQty] = useState(1);
  const [kitNote, setKitNote] = useState("");
  const [showKitDropdown, setShowKitDropdown] = useState(false);
  const kitSearchRef = useRef<HTMLDivElement>(null);
  const scanInputRef = useRef<HTMLInputElement>(null);
  const [scanValue, setScanValue] = useState("");

  const { data: allProducts = [] } = useQuery<Product[]>({
    queryKey: ["all-products-movements"],
    queryFn: fetchAllProducts,
    staleTime: 1000 * 60 * 5,
  });

  const { data: variations = [] } = useQuery<Variation[]>({
    queryKey: ["variations-for-product", selectedProduct?.id],
    queryFn: () => fetchVariations(selectedProduct!.id),
    enabled: !!selectedProduct,
  });

  const { data: kits = [] } = useQuery<Kit[]>({
    queryKey: ["kits"],
    queryFn: () => apiFetch("/api/kits"),
    enabled: mode === "kit",
  });

  const filteredProducts = productSearch.trim().length < 1 ? [] : allProducts.filter(p => {
    const q = productSearch.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || p.color.toLowerCase().includes(q);
  }).slice(0, 50);

  const filteredKits = kitSearch.trim().length < 1
    ? kits
    : kits.filter(k => k.name.toLowerCase().includes(kitSearch.toLowerCase()) || k.kitSku.toLowerCase().includes(kitSearch.toLowerCase()));

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setShowDropdown(false);
      if (kitSearchRef.current && !kitSearchRef.current.contains(e.target as Node)) setShowKitDropdown(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    if (type === "adjustment" && selectedVariation) setNewQuantity(selectedVariation.quantity);
  }, [variationId, type]);

  function handleScanEnter(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const val = scanValue.trim().toUpperCase();
    if (!val) return;
    const found = kits.find(k => k.kitSku.toUpperCase() === val);
    if (found) {
      setSelectedKit(found);
      setKitSearch(found.name);
      setScanValue("");
      setShowKitDropdown(false);
    } else {
      setScanValue("");
    }
  }

  function selectProduct(p: Product) {
    setSelectedProduct(p);
    setProductSearch(`${p.code} — ${p.name} (${p.color})`);
    setShowDropdown(false);
    setVariationId("");
  }

  function clearProduct() { setSelectedProduct(null); setProductSearch(""); setVariationId(""); }

  const createMovement = useCreateMovement();
  const selectedVariation = variations.find(v => String(v.id) === variationId);

  const kitExitMutation = useMutation({
    mutationFn: ({ kitId, kitsQty, note }: { kitId: number; kitsQty: number; note?: string }) =>
      apiFetch("/api/kits/exit", { method: "POST", body: JSON.stringify({ kitId, kitsQty, note }) }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: getListAllVariationsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListHistoryQueryKey() });
      queryClient.invalidateQueries({ queryKey: ["kits"] });
      const totalDeducted = data.movements.reduce((s: number, m: { deducted: number }) => s + m.deducted, 0);
      toast({
        title: `Baixa de kit registrada!`,
        description: `${kitsQty}x ${selectedKit?.kitSku} — ${totalDeducted} unidades descontadas no total`,
      });
      setSelectedKit(null); setKitSearch(""); setKitsQty(1); setKitNote("");
    },
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const handleIndividualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variationId) { toast({ title: "Selecione uma variação", variant: "destructive" }); return; }
    try {
      if (type === "adjustment") {
        setAdjusting(true);
        const res = await fetch("/api/adjustments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ variationId: parseInt(variationId), newQuantity, note }),
        });
        if (!res.ok) { const body = await res.json().catch(() => ({})); throw new Error(body.error || "Erro ao ajustar"); }
        const result = await res.json();
        const diffLabel = result.diff === 0 ? "sem alteração" : result.diff > 0 ? `+${result.diff}` : String(result.diff);
        toast({ title: "Ajuste registrado!", description: `Contagem: ${result.newQuantity} (${diffLabel})` });
      } else {
        await createMovement.mutateAsync({ data: { variationId: parseInt(variationId), type, quantity, note } });
        toast({ title: "Movimentação registrada!" });
      }
      queryClient.invalidateQueries({ queryKey: getListAllVariationsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListHistoryQueryKey() });
      clearProduct(); setVariationId(""); setQuantity(1); setNewQuantity(0); setNote("");
    } catch (err: unknown) {
      toast({ title: "Erro", description: (err as Error)?.message || "Erro ao registrar", variant: "destructive" });
    } finally { setAdjusting(false); }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Movimentação Manual</h1>
        <p className="text-muted-foreground text-sm">Registrar entrada, saída, ajuste ou baixa de kit</p>
      </div>

      {/* Mode toggle */}
      <div className="flex rounded-xl overflow-hidden border border-border">
        <button
          onClick={() => setMode("individual")}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors ${mode === "individual" ? "bg-primary text-white" : "text-muted-foreground hover:bg-muted"}`}
        >
          <PackagePlus size={15} /> Produto individual
        </button>
        <button
          onClick={() => setMode("kit")}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors ${mode === "kit" ? "bg-orange-500 text-white" : "text-muted-foreground hover:bg-muted"}`}
        >
          <Package size={15} /> Baixa por kit
        </button>
      </div>

      {/* ── KIT MODE ── */}
      {mode === "kit" && (
        <Card className="border-card-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Package size={18} className="text-orange-400" />
              Baixa por Kit
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Scan input */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium flex items-center gap-1.5">
                <span className="text-orange-400">⬛</span> Escanear QR da etiqueta do kit
              </Label>
              <input
                ref={scanInputRef}
                type="text"
                className="w-full rounded-lg border border-orange-500/40 bg-orange-500/5 px-3 py-2.5 text-sm font-mono text-orange-300 placeholder-orange-900/60 focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                placeholder="Escaneie o QR aqui e pressione Enter..."
                value={scanValue}
                onChange={e => setScanValue(e.target.value.toUpperCase())}
                onKeyDown={handleScanEnter}
                autoComplete="off"
              />
              <p className="text-xs text-muted-foreground">O scanner deve estar configurado para enviar Enter ao final da leitura</p>
            </div>

            {/* Kit search */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Ou buscar kit manualmente</Label>
              <div ref={kitSearchRef} className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input
                  className="pl-9 pr-8"
                  placeholder="Buscar kit por nome ou SKU..."
                  value={kitSearch}
                  onChange={e => { setKitSearch(e.target.value); setShowKitDropdown(true); setSelectedKit(null); }}
                  onFocus={() => setShowKitDropdown(true)}
                />
                {kitSearch && (
                  <button type="button" onClick={() => { setKitSearch(""); setSelectedKit(null); }} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white">
                    <X size={14} />
                  </button>
                )}
                {showKitDropdown && filteredKits.length > 0 && !selectedKit && (
                  <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-lg shadow-lg max-h-60 overflow-y-auto">
                    {filteredKits.map(k => (
                      <button
                        key={k.id}
                        type="button"
                        className="w-full text-left px-3 py-2.5 text-sm hover:bg-muted transition-colors border-b border-border/40 last:border-0"
                        onMouseDown={() => { setSelectedKit(k); setKitSearch(k.name); setShowKitDropdown(false); }}
                      >
                        <span className="font-mono text-orange-300 text-xs">{k.kitSku}</span>
                        <span className="text-white ml-2">{k.name}</span>
                        <span className="text-muted-foreground ml-1.5 text-xs">({k.items.length} componente{k.items.length !== 1 ? "s" : ""})</span>
                      </button>
                    ))}
                  </div>
                )}
                {showKitDropdown && kitSearch.trim().length >= 1 && filteredKits.length === 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-lg shadow-lg px-3 py-3 text-sm text-muted-foreground">
                    Nenhum kit encontrado. <a href="/kits" className="text-primary underline">Criar kit</a>
                  </div>
                )}
                {kits.length === 0 && (
                  <p className="text-xs text-muted-foreground mt-1">Nenhum kit cadastrado. <a href="/kits" className="text-primary underline">Criar kit</a></p>
                )}
              </div>
            </div>

            {/* Selected kit preview */}
            {selectedKit && (
              <div className="bg-orange-500/5 border border-orange-500/20 rounded-xl p-3 space-y-2">
                <p className="text-sm font-semibold text-orange-300">{selectedKit.kitSku} — {selectedKit.name}</p>
                <div className="space-y-1">
                  {selectedKit.items.map(item => (
                    <div key={item.variationId} className="flex items-center gap-2 text-xs">
                      <span className="font-mono text-indigo-300 w-40 truncate">{item.sku}</span>
                      <span className="text-muted-foreground flex-1">{item.productName} TAM:{item.size}</span>
                      <span className="text-foreground font-medium">{item.quantity}× /kit</span>
                      <span className={item.stockQty < item.quantity * kitsQty ? "text-red-400 font-semibold" : "text-green-400"}>
                        {item.stockQty} estoque
                      </span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-orange-500/20 pt-2 text-xs text-orange-200 font-medium">
                  Total a descontar com {kitsQty} kit{kitsQty !== 1 ? "s" : ""}:
                  {selectedKit.items.map(item => (
                    <span key={item.variationId} className="ml-2">
                      {item.sku}: <strong>{item.quantity * kitsQty}un</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Quantidade de kits vendidos</Label>
              <Input
                type="number"
                min={1}
                value={kitsQty}
                onChange={e => setKitsQty(parseInt(e.target.value) || 1)}
                className="w-32"
              />
            </div>

            {/* Note */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Observação (opcional)</Label>
              <Textarea value={kitNote} onChange={e => setKitNote(e.target.value)} placeholder="Ex: Venda Shopee, pedido 12345..." rows={2} />
            </div>

            <Button
              className="w-full bg-orange-500 hover:bg-orange-600 text-white"
              disabled={!selectedKit || kitsQty < 1 || kitExitMutation.isPending}
              onClick={() => selectedKit && kitExitMutation.mutate({ kitId: selectedKit.id, kitsQty, note: kitNote })}
            >
              {kitExitMutation.isPending ? "Registrando..." : `Registrar baixa${selectedKit ? ` — ${selectedKit.kitSku} × ${kitsQty}` : ""}`}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ── INDIVIDUAL MODE ── */}
      {mode === "individual" && (
        <Card className="border-card-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <PackagePlus size={18} className="text-primary" />
              Registrar movimentação
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleIndividualSubmit} className="space-y-5">
              {/* Type */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Tipo de movimentação</Label>
                <div className="flex gap-2">
                  <Button type="button" variant={type === "entry" ? "default" : "outline"} className="flex-1" onClick={() => setType("entry")}>Entrada</Button>
                  <Button type="button" variant={type === "exit" ? "default" : "outline"} className="flex-1" onClick={() => setType("exit")}>Saída</Button>
                  <Button type="button" className="flex-1 border-amber-600/60 text-amber-400" style={type === "adjustment" ? { background: "rgb(217 119 6)", color: "white", borderColor: "rgb(217 119 6)" } : {}} variant={type === "adjustment" ? "default" : "outline"} onClick={() => setType("adjustment")}>Ajuste</Button>
                </div>
                {type === "adjustment" && <p className="text-xs text-amber-400/80">Defina a contagem real. O sistema calcula a diferença automaticamente.</p>}
              </div>

              {/* Product search */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Produto</Label>
                <div ref={searchRef} className="relative">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    className="pl-9 pr-8"
                    placeholder="Digite o nome, código ou cor..."
                    value={productSearch}
                    onChange={e => { setProductSearch(e.target.value); setShowDropdown(true); if (selectedProduct) { setSelectedProduct(null); setVariationId(""); } }}
                    onFocus={() => { if (productSearch.trim().length >= 1) setShowDropdown(true); }}
                  />
                  {productSearch && (
                    <button type="button" onClick={clearProduct} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white">
                      <X size={14} />
                    </button>
                  )}
                  {showDropdown && filteredProducts.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-lg shadow-lg max-h-64 overflow-y-auto">
                      {filteredProducts.map(p => (
                        <button key={p.id} type="button" className="w-full text-left px-3 py-2.5 text-sm hover:bg-muted transition-colors border-b border-border/40 last:border-0" onMouseDown={() => selectProduct(p)}>
                          <span className="font-mono text-indigo-300 text-xs">{p.code}</span>
                          <span className="text-white ml-2">{p.name}</span>
                          <span className="text-muted-foreground ml-1.5 text-xs">({p.color})</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {showDropdown && productSearch.trim().length >= 1 && filteredProducts.length === 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-lg shadow-lg px-3 py-3 text-sm text-muted-foreground">Nenhum produto encontrado</div>
                  )}
                </div>
                {allProducts.length > 0 && <p className="text-xs text-muted-foreground">{allProducts.length} produtos carregados</p>}
              </div>

              {/* Variation */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Variação / Tamanho</Label>
                <Select value={variationId} onValueChange={setVariationId} disabled={!selectedProduct}>
                  <SelectTrigger><SelectValue placeholder={selectedProduct ? "Selecione o tamanho" : "Selecione um produto primeiro"} /></SelectTrigger>
                  <SelectContent>
                    {variations.map(v => (
                      <SelectItem key={v.id} value={String(v.id)}>TAM: {v.size} — Estoque: {v.quantity}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Quantity */}
              {type !== "adjustment" ? (
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium">Quantidade</Label>
                  <Input type="number" min={1} value={quantity} onChange={e => setQuantity(parseInt(e.target.value) || 1)} className="w-32" />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium">Contagem real do estoque</Label>
                  {selectedVariation && (
                    <p className="text-xs text-muted-foreground">
                      Atual: <span className="font-semibold text-foreground">{selectedVariation.quantity}</span>
                      {newQuantity !== selectedVariation.quantity && (
                        <span className={`ml-2 font-semibold ${newQuantity > selectedVariation.quantity ? "text-green-400" : "text-red-400"}`}>
                          → {newQuantity} ({newQuantity > selectedVariation.quantity ? "+" : ""}{newQuantity - selectedVariation.quantity})
                        </span>
                      )}
                    </p>
                  )}
                  <Input type="number" min={0} value={newQuantity} onChange={e => setNewQuantity(parseInt(e.target.value) ?? 0)} className="w-32" />
                </div>
              )}

              {/* Note */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Motivo / Observação</Label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {NOTE_PRESETS.map(p => (
                    <button key={p} type="button" className="text-xs px-2.5 py-1 rounded-full border border-border hover:bg-muted transition-colors" onClick={() => setNote(p)}>{p}</button>
                  ))}
                </div>
                <Textarea value={note} onChange={e => setNote(e.target.value)} placeholder="Observação opcional..." rows={2} />
              </div>

              <Button
                type="submit"
                className="w-full"
                style={type === "adjustment" ? { background: "rgb(217 119 6)", borderColor: "rgb(217 119 6)" } : {}}
                disabled={createMovement.isPending || adjusting}
              >
                {(createMovement.isPending || adjusting) ? "Registrando..." : type === "adjustment" ? "Registrar Ajuste" : "Registrar Movimentação"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
