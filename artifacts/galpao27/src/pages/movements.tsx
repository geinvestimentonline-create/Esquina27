import { useState, useRef, useEffect } from "react";
import { useCreateMovement, getListAllVariationsQueryKey, getGetDashboardSummaryQueryKey, getListHistoryQueryKey } from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PackagePlus, Search, X, Package } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

const NOTE_PRESETS = ["Reposição fornecedor", "Venda", "Item danificado", "Devolução", "Ajuste de inventário"];

interface Product {
  id: number;
  code: string;
  name: string;
  color: string;
}

interface Variation {
  id: number;
  size: string;
  quantity: number;
}

async function fetchAllProducts(): Promise<Product[]> {
  const res = await fetch("/api/products?page=1&limit=5000", { credentials: "include" });
  if (!res.ok) throw new Error("Erro ao carregar produtos");
  const data = await res.json();
  return data.items ?? [];
}

async function fetchVariations(productId: number): Promise<Variation[]> {
  const res = await fetch(`/api/products/${productId}/variations`, { credentials: "include" });
  if (!res.ok) throw new Error("Erro ao carregar variações");
  return res.json();
}

export default function MovementsPage() {
  const [type, setType] = useState<"entry" | "exit" | "adjustment">("entry");
  const [variationId, setVariationId] = useState<string>("");
  const [quantity, setQuantity] = useState(1);
  const [newQuantity, setNewQuantity] = useState(0);
  const [note, setNote] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Kit state (only for exits)
  const [isKit, setIsKit] = useState(false);
  const [kitSize, setKitSize] = useState(3);
  const [kitsQty, setKitsQty] = useState(1);

  const [productSearch, setProductSearch] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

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

  const filtered = productSearch.trim().length < 1 ? [] : allProducts.filter(p => {
    const q = productSearch.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      p.color.toLowerCase().includes(q)
    );
  }).slice(0, 50);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function selectProduct(p: Product) {
    setSelectedProduct(p);
    setProductSearch(`${p.code} — ${p.name} (${p.color})`);
    setShowDropdown(false);
    setVariationId("");
  }

  function clearProduct() {
    setSelectedProduct(null);
    setProductSearch("");
    setVariationId("");
  }

  const createMovement = useCreateMovement();

  const [adjusting, setAdjusting] = useState(false);

  const selectedVariation = variations.find(v => String(v.id) === variationId);

  useEffect(() => {
    if (type === "adjustment" && selectedVariation) {
      setNewQuantity(selectedVariation.quantity);
    }
  }, [variationId, type]);

  // Reset kit when switching away from exit
  useEffect(() => {
    if (type !== "exit") setIsKit(false);
  }, [type]);

  // Kit totals
  const kitTotalUnits = isKit ? kitsQty * kitSize : quantity;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variationId) {
      toast({ title: "Selecione uma variação", variant: "destructive" });
      return;
    }
    try {
      if (type === "adjustment") {
        setAdjusting(true);
        const res = await fetch("/api/adjustments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ variationId: parseInt(variationId), newQuantity, note }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || "Erro ao ajustar");
        }
        const result = await res.json();
        const diffLabel = result.diff === 0 ? "sem alteração" : result.diff > 0 ? `+${result.diff}` : String(result.diff);
        toast({ title: "Ajuste registrado!", description: `Contagem: ${result.newQuantity} (${diffLabel})` });
      } else {
        const finalQty = type === "exit" && isKit ? kitTotalUnits : quantity;
        const finalNote = type === "exit" && isKit
          ? `Kit ${kitSize}x (${kitsQty} kit${kitsQty !== 1 ? "s" : ""} = ${kitTotalUnits} unid.)${note ? ` — ${note}` : ""}`
          : note;

        await createMovement.mutateAsync({
          data: { variationId: parseInt(variationId), type, quantity: finalQty, note: finalNote }
        });

        if (type === "exit" && isKit) {
          toast({
            title: "Baixa de kit registrada!",
            description: `${kitsQty} kit${kitsQty !== 1 ? "s" : ""} × ${kitSize} unid. = ${kitTotalUnits} peças retiradas do estoque`,
          });
        } else {
          toast({ title: "Movimentação registrada com sucesso!" });
        }
      }
      queryClient.invalidateQueries({ queryKey: getListAllVariationsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListHistoryQueryKey() });
      clearProduct();
      setVariationId("");
      setQuantity(1);
      setNewQuantity(0);
      setNote("");
      setIsKit(false);
      setKitsQty(1);
      setKitSize(3);
    } catch (err: unknown) {
      const msg = (err as Error)?.message || (err as { data?: { error?: string } })?.data?.error || "Erro ao registrar";
      toast({ title: "Erro", description: msg, variant: "destructive" });
    } finally {
      setAdjusting(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Movimentação Manual</h1>
        <p className="text-muted-foreground text-sm">Registrar entrada, saída ou ajuste de estoque</p>
      </div>

      <Card className="border-card-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <PackagePlus size={18} className="text-primary" />
            Registrar movimentação
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Type */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Tipo de movimentação</Label>
              <div className="flex gap-2">
                <Button type="button" variant={type === "entry" ? "default" : "outline"} className="flex-1" onClick={() => setType("entry")}>Entrada</Button>
                <Button type="button" variant={type === "exit" ? "default" : "outline"} className="flex-1" onClick={() => setType("exit")}>Saída</Button>
                <Button type="button" variant={type === "adjustment" ? "default" : "outline"} className="flex-1 border-amber-600/60 text-amber-400 data-[state=active]:bg-amber-600" style={type === "adjustment" ? { background: "rgb(217 119 6)", color: "white", borderColor: "rgb(217 119 6)" } : {}} onClick={() => setType("adjustment")}>Ajuste</Button>
              </div>
              {type === "adjustment" && (
                <p className="text-xs text-amber-400/80 mt-1">Defina a contagem real do estoque. O sistema calculará a diferença automaticamente.</p>
              )}
            </div>

            {/* Product search */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Produto</Label>
              <div ref={searchRef} className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input
                  className="pl-9 pr-8"
                  placeholder="Digite o nome, código ou cor do produto..."
                  value={productSearch}
                  onChange={e => {
                    setProductSearch(e.target.value);
                    setShowDropdown(true);
                    if (selectedProduct) { setSelectedProduct(null); setVariationId(""); }
                  }}
                  onFocus={() => { if (productSearch.trim().length >= 1) setShowDropdown(true); }}
                />
                {productSearch && (
                  <button type="button" onClick={clearProduct} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white">
                    <X size={14} />
                  </button>
                )}
                {showDropdown && filtered.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-lg shadow-lg max-h-64 overflow-y-auto">
                    {filtered.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        className="w-full text-left px-3 py-2.5 text-sm hover:bg-muted transition-colors border-b border-border/40 last:border-0"
                        onMouseDown={() => selectProduct(p)}
                      >
                        <span className="font-mono text-indigo-300 text-xs">{p.code}</span>
                        <span className="text-white ml-2">{p.name}</span>
                        <span className="text-muted-foreground ml-1.5 text-xs">({p.color})</span>
                      </button>
                    ))}
                  </div>
                )}
                {showDropdown && productSearch.trim().length >= 1 && filtered.length === 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-lg shadow-lg px-3 py-3 text-sm text-muted-foreground">
                    Nenhum produto encontrado
                  </div>
                )}
              </div>
              {allProducts.length > 0 && (
                <p className="text-xs text-muted-foreground">{allProducts.length} produtos carregados</p>
              )}
            </div>

            {/* Variation */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Variação / Tamanho</Label>
              <Select value={variationId} onValueChange={setVariationId} disabled={!selectedProduct}>
                <SelectTrigger>
                  <SelectValue placeholder={selectedProduct ? "Selecione o tamanho" : "Selecione um produto primeiro"} />
                </SelectTrigger>
                <SelectContent>
                  {variations.map(v => (
                    <SelectItem key={v.id} value={String(v.id)}>
                      TAM: {v.size} — Estoque: {v.quantity}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Quantity / Kit */}
            {type !== "adjustment" ? (
              <div className="space-y-3">
                {/* Kit toggle — only for exits */}
                {type === "exit" && (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setIsKit(v => !v)}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors ${isKit ? "bg-orange-500/20 border-orange-500/40 text-orange-300" : "border-border text-muted-foreground hover:bg-muted"}`}
                    >
                      <Package size={14} />
                      {isKit ? "Modo Kit ativado" : "É um kit?"}
                    </button>
                    {isKit && (
                      <span className="text-xs text-muted-foreground">
                        Informe quantos kits e quantas peças por kit
                      </span>
                    )}
                  </div>
                )}

                {type === "exit" && isKit ? (
                  <div className="bg-orange-500/5 border border-orange-500/20 rounded-xl p-4 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium">Kits vendidos</Label>
                        <Input
                          type="number"
                          min={1}
                          value={kitsQty}
                          onChange={e => setKitsQty(parseInt(e.target.value) || 1)}
                          className="w-full"
                        />
                        <p className="text-xs text-muted-foreground">quantas vendas</p>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium">Peças por kit</Label>
                        <Input
                          type="number"
                          min={1}
                          value={kitSize}
                          onChange={e => setKitSize(parseInt(e.target.value) || 1)}
                          className="w-full"
                        />
                        <p className="text-xs text-muted-foreground">unidades no kit</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 bg-orange-500/10 rounded-lg px-3 py-2">
                      <Package size={14} className="text-orange-400" />
                      <span className="text-sm text-orange-300 font-medium">
                        {kitsQty} kit{kitsQty !== 1 ? "s" : ""} × {kitSize} peças = <strong>{kitTotalUnits} unidades</strong> retiradas do estoque
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Quantidade</Label>
                    <Input type="number" min={1} value={quantity} onChange={e => setQuantity(parseInt(e.target.value) || 1)} className="w-32" />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Contagem real do estoque</Label>
                {selectedVariation && (
                  <p className="text-xs text-muted-foreground">
                    Estoque atual: <span className="font-semibold text-foreground">{selectedVariation.quantity}</span>
                    {newQuantity !== selectedVariation.quantity && (
                      <span className={`ml-2 font-semibold ${newQuantity > selectedVariation.quantity ? "text-green-400" : "text-red-400"}`}>
                        → {newQuantity} ({newQuantity > selectedVariation.quantity ? "+" : ""}{newQuantity - selectedVariation.quantity})
                      </span>
                    )}
                  </p>
                )}
                <Input
                  type="number"
                  min={0}
                  value={newQuantity}
                  onChange={e => setNewQuantity(parseInt(e.target.value) ?? 0)}
                  className="w-32"
                  placeholder="0"
                />
              </div>
            )}

            {/* Note */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Motivo / Observação</Label>
              <div className="flex flex-wrap gap-2 mb-2">
                {NOTE_PRESETS.map(p => (
                  <button key={p} type="button"
                    className="text-xs px-2.5 py-1 rounded-full border border-border hover:bg-muted transition-colors"
                    onClick={() => setNote(p)}>
                    {p}
                  </button>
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
              {(createMovement.isPending || adjusting)
                ? "Registrando..."
                : type === "adjustment"
                  ? "Registrar Ajuste de Estoque"
                  : type === "exit" && isKit
                    ? `Registrar Baixa de Kit (${kitTotalUnits} unid.)`
                    : "Registrar Movimentação"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
