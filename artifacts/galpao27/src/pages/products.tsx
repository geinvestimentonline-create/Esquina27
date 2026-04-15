import { useState } from "react";
import { useCreateProduct, useCreateProductVariation, getListProductsQueryKey, getListAllVariationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Package, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

const NUMERIC_SIZES = ["42", "44", "46", "48", "50", "52", "54"];
const LETTER_SIZES = ["PE", "ME", "GR", "XG", "EG"];
const COLORS = ["PRETO", "BRANCO", "CINZA", "BEGE", "AZUL", "AZUL MARINHO", "VERDE", "VERMELHO", "AMARELO", "ROSA", "MARROM"];

export default function ProductsPage() {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [color, setColor] = useState("");
  const [customColor, setCustomColor] = useState("");
  const [sizes, setSizes] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(0);
  const [mode, setMode] = useState<"add" | "replace">("add");
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const createProduct = useCreateProduct();
  const createVariation = useCreateProductVariation();

  const finalColor = color === "__custom__" ? customColor : color;
  const skuPreview = code && finalColor && sizes.length > 0
    ? `${code.toUpperCase()}-${finalColor.toUpperCase()}-${sizes[0].toUpperCase()}`
    : "CODE-COR-TAMANHO";

  const toggleSize = (size: string) => {
    setSizes(prev => prev.includes(size) ? prev.filter(s => s !== size) : [...prev, size]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || !name || !finalColor || sizes.length === 0) {
      toast({ title: "Preencha todos os campos", variant: "destructive" });
      return;
    }

    try {
      const product = await createProduct.mutateAsync({
        data: { code, name, color: finalColor, lowStockThreshold }
      });

      for (const size of sizes) {
        await createVariation.mutateAsync({
          id: product.id,
          data: { size, quantity, mode }
        });
      }

      toast({ title: "Produto cadastrado!", description: `${sizes.length} variação(ões) criadas.` });
      queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListAllVariationsQueryKey() });

      setCode("");
      setName("");
      setColor("");
      setCustomColor("");
      setSizes([]);
      setQuantity(0);
    } catch (err: unknown) {
      const msg = (err as { data?: { error?: string } })?.data?.error || "Erro ao cadastrar";
      toast({ title: "Erro", description: msg, variant: "destructive" });
    }
  };

  const isPending = createProduct.isPending || createVariation.isPending;

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Cadastro de Produto</h1>
        <p className="text-muted-foreground text-sm">Registrar novo produto com variações</p>
      </div>

      <Card className="border-card-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Package size={18} className="text-primary" />
            Novo Produto
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Código do Produto</Label>
                <Input
                  value={code}
                  onChange={e => setCode(e.target.value)}
                  placeholder="ex: 061385"
                  required
                  data-testid="input-code"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Nome</Label>
                <Input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="ex: Calça Cargo"
                  required
                  data-testid="input-name"
                />
              </div>
            </div>

            {/* Color */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Cor</Label>
              <Select value={color} onValueChange={setColor}>
                <SelectTrigger data-testid="select-color">
                  <SelectValue placeholder="Selecione a cor" />
                </SelectTrigger>
                <SelectContent>
                  {COLORS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  <SelectItem value="__custom__">Outra cor...</SelectItem>
                </SelectContent>
              </Select>
              {color === "__custom__" && (
                <Input
                  value={customColor}
                  onChange={e => setCustomColor(e.target.value.toUpperCase())}
                  placeholder="Digite a cor"
                  className="mt-2"
                />
              )}
            </div>

            {/* Sizes */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">Tamanhos (selecione os que deseja criar)</Label>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Numericos</p>
                <div className="flex flex-wrap gap-2">
                  {NUMERIC_SIZES.map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleSize(s)}
                      className={`w-12 h-10 rounded-lg border text-sm font-medium transition-colors ${
                        sizes.includes(s)
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background border-border hover:bg-muted"
                      }`}
                      data-testid={`size-${s}`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">Letras</p>
                <div className="flex flex-wrap gap-2">
                  {LETTER_SIZES.map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleSize(s)}
                      className={`w-12 h-10 rounded-lg border text-sm font-medium transition-colors ${
                        sizes.includes(s)
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background border-border hover:bg-muted"
                      }`}
                      data-testid={`size-${s}`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Quantidade inicial</Label>
                <Input type="number" min={0} value={quantity} onChange={e => setQuantity(parseInt(e.target.value) || 0)} data-testid="input-qty" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Alerta estoque baixo</Label>
                <Input type="number" min={1} value={lowStockThreshold} onChange={e => setLowStockThreshold(parseInt(e.target.value) || 5)} />
              </div>
            </div>

            {/* Mode */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Modo de registro</Label>
              <div className="flex gap-2">
                <Button type="button" variant={mode === "add" ? "default" : "outline"} size="sm" onClick={() => setMode("add")}>
                  Somar ao existente
                </Button>
                <Button type="button" variant={mode === "replace" ? "default" : "outline"} size="sm" onClick={() => setMode("replace")}>
                  Substituir
                </Button>
              </div>
            </div>

            {/* SKU Preview */}
            <div className="bg-muted rounded-lg p-3">
              <p className="text-xs text-muted-foreground mb-1">Exemplo de SKU gerado</p>
              <p className="font-mono text-sm font-bold text-foreground">{skuPreview}</p>
              {sizes.length > 1 && <p className="text-xs text-muted-foreground mt-1">+ {sizes.length - 1} outros tamanhos</p>}
            </div>

            <Button type="submit" className="w-full" disabled={isPending} data-testid="button-submit">
              <Plus size={16} className="mr-2" />
              {isPending ? "Cadastrando..." : `Cadastrar Produto (${sizes.length} variações)`}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
