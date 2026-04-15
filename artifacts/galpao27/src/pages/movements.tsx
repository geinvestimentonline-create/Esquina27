import { useState } from "react";
import { useListProducts, useListProductVariations, useCreateMovement, getListAllVariationsQueryKey, getGetDashboardSummaryQueryKey, getListHistoryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PackagePlus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

const NOTE_PRESETS = ["Reposição fornecedor", "Venda", "Item danificado", "Devolução", "Ajuste de inventário"];

export default function MovementsPage() {
  const [type, setType] = useState<"entry" | "exit">("entry");
  const [productId, setProductId] = useState<string>("");
  const [variationId, setVariationId] = useState<string>("");
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: products } = useListProducts({ limit: 1000 });
  const { data: variations } = useListProductVariations(
    parseInt(productId) || 0,
    { query: { enabled: !!productId && productId !== "", queryKey: [["listProductVariations", productId]] } }
  );

  const createMovement = useCreateMovement();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variationId) {
      toast({ title: "Selecione uma variação", variant: "destructive" });
      return;
    }
    try {
      await createMovement.mutateAsync({
        data: { variationId: parseInt(variationId), type, quantity, note }
      });
      toast({ title: "Movimentação registrada com sucesso!" });
      queryClient.invalidateQueries({ queryKey: getListAllVariationsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListHistoryQueryKey() });
      setProductId("");
      setVariationId("");
      setQuantity(1);
      setNote("");
    } catch (err: unknown) {
      const msg = (err as { data?: { error?: string } })?.data?.error || "Erro ao registrar";
      toast({ title: "Erro", description: msg, variant: "destructive" });
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Movimentação Manual</h1>
        <p className="text-muted-foreground text-sm">Registrar entrada ou saída de estoque</p>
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
                <Button
                  type="button"
                  variant={type === "entry" ? "default" : "outline"}
                  className="flex-1"
                  onClick={() => setType("entry")}
                  data-testid="button-type-entry"
                >
                  Entrada
                </Button>
                <Button
                  type="button"
                  variant={type === "exit" ? "default" : "outline"}
                  className="flex-1"
                  onClick={() => setType("exit")}
                  data-testid="button-type-exit"
                >
                  Saida
                </Button>
              </div>
            </div>

            {/* Product */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Produto</Label>
              <Select value={productId} onValueChange={v => { setProductId(v); setVariationId(""); }}>
                <SelectTrigger data-testid="select-product">
                  <SelectValue placeholder="Selecione um produto" />
                </SelectTrigger>
                <SelectContent>
                  {products?.items.map(p => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.code} — {p.name} ({p.color})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Variation */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Variação / Tamanho</Label>
              <Select value={variationId} onValueChange={setVariationId} disabled={!productId}>
                <SelectTrigger data-testid="select-variation">
                  <SelectValue placeholder={productId ? "Selecione o tamanho" : "Selecione um produto primeiro"} />
                </SelectTrigger>
                <SelectContent>
                  {variations?.map(v => (
                    <SelectItem key={v.id} value={String(v.id)}>
                      Tam. {v.size} — Estoque: {v.quantity}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Quantity */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Quantidade</Label>
              <Input
                type="number"
                min={1}
                value={quantity}
                onChange={e => setQuantity(parseInt(e.target.value) || 1)}
                className="w-32"
                data-testid="input-qty"
              />
            </div>

            {/* Note */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Motivo / Observação</Label>
              <div className="flex flex-wrap gap-2 mb-2">
                {NOTE_PRESETS.map(p => (
                  <button
                    key={p}
                    type="button"
                    className="text-xs px-2.5 py-1 rounded-full border border-border hover:bg-muted transition-colors"
                    onClick={() => setNote(p)}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <Textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="Observação opcional..."
                rows={2}
                data-testid="input-note"
              />
            </div>

            <Button type="submit" className="w-full" disabled={createMovement.isPending} data-testid="button-submit">
              {createMovement.isPending ? "Registrando..." : "Registrar Movimentação"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
