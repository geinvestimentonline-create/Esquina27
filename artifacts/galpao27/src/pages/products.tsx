import { useState, useRef } from "react";
import {
  useCreateProduct,
  useCreateProductVariation,
  useUploadProductImage,
  getListProductsQueryKey,
  getListAllVariationsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Package, Plus, X, Camera, ImageOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

const NUMERIC_SIZES = ["34", "36", "38", "40", "42", "44", "46", "48", "50", "52", "54", "56"];
const LETTER_SIZES  = ["PP", "PE", "ME", "GR", "XG", "EG", "2EG", "3EG"];
const COLORS = ["PRETO", "BRANCO", "CINZA", "BEGE", "AZUL", "AZUL MARINHO", "VERDE", "VERMELHO", "AMARELO", "ROSA", "MARROM"];

type SizeMode = "numerico" | "letra" | "personalizado";

async function resizeImageToBase64(file: File, maxPx = 800): Promise<{ imageData: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      const mimeType = file.type === "image/png" ? "image/png" : "image/jpeg";
      const dataUrl = canvas.toDataURL(mimeType, 0.85);
      const imageData = dataUrl.split(",")[1];
      resolve({ imageData, mimeType });
    };
    img.onerror = reject;
    img.src = url;
  });
}

export default function ProductsPage() {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [color, setColor] = useState("");
  const [customColor, setCustomColor] = useState("");
  const [sizeMode, setSizeMode] = useState<SizeMode>("numerico");
  const [sizes, setSizes] = useState<string[]>([]);
  const [customInput, setCustomInput] = useState("");
  const [quantity, setQuantity] = useState(0);
  const [mode, setMode] = useState<"add" | "replace">("add");
  const [lowStockThreshold, setLowStockThreshold] = useState(5);

  // Photo state
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoData, setPhotoData] = useState<{ imageData: string; mimeType: string } | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const createProduct = useCreateProduct();
  const createVariation = useCreateProductVariation();
  const uploadImage = useUploadProductImage();

  const finalColor = color === "__custom__" ? customColor : color;
  const skuPreview = code && finalColor && sizes.length > 0
    ? `${code.toUpperCase()}-${finalColor.toUpperCase()}-${sizes[0].toUpperCase()}`
    : "CODE-COR-VARIAÇÃO";

  function togglePresetSize(size: string) {
    setSizes(prev => prev.includes(size) ? prev.filter(s => s !== size) : [...prev, size]);
  }

  function addCustomSize() {
    const val = customInput.trim().toUpperCase();
    if (!val) return;
    if (sizes.includes(val)) {
      toast({ title: "Variação já adicionada", variant: "destructive" });
      return;
    }
    setSizes(prev => [...prev, val]);
    setCustomInput("");
  }

  function removeSize(size: string) {
    setSizes(prev => prev.filter(s => s !== size));
  }

  function handleSizeModeChange(m: SizeMode) {
    setSizeMode(m);
    setSizes([]);
    setCustomInput("");
  }

  async function handlePhotoFile(file: File) {
    if (!file.type.startsWith("image/")) return;
    try {
      const result = await resizeImageToBase64(file);
      setPhotoData(result);
      setPhotoPreview(`data:${result.mimeType};base64,${result.imageData}`);
    } catch {
      toast({ title: "Erro ao processar imagem", variant: "destructive" });
    }
  }

  function handlePhotoDrop(e: React.DragEvent) {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handlePhotoFile(file);
  }

  function clearPhoto() {
    setPhotoPreview(null);
    setPhotoData(null);
    if (photoInputRef.current) photoInputRef.current.value = "";
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || !name || !finalColor || sizes.length === 0) {
      toast({ title: "Preencha todos os campos e selecione ao menos uma variação", variant: "destructive" });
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

      // Upload photo if selected
      if (photoData) {
        await uploadImage.mutateAsync({ id: product.id, data: photoData });
      }

      toast({ title: "Produto cadastrado!", description: `${sizes.length} variação(ões) criadas.` });
      queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListAllVariationsQueryKey() });

      setCode(""); setName(""); setColor(""); setCustomColor("");
      setSizes([]); setQuantity(0); setCustomInput("");
      clearPhoto();
    } catch (err: unknown) {
      const msg = (err as { data?: { error?: string } })?.data?.error || "Erro ao cadastrar";
      toast({ title: "Erro", description: msg, variant: "destructive" });
    }
  };

  const isPending = createProduct.isPending || createVariation.isPending || uploadImage.isPending;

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

            {/* Code + Name */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Código do Produto</Label>
                <Input value={code} onChange={e => setCode(e.target.value)}
                  placeholder="ex: 061385" required data-testid="input-code" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Nome</Label>
                <Input value={name} onChange={e => setName(e.target.value)}
                  placeholder="ex: Calça Cargo" required data-testid="input-name" />
              </div>
            </div>

            {/* Color */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Cor / Referência</Label>
              <Select value={color} onValueChange={setColor}>
                <SelectTrigger data-testid="select-color">
                  <SelectValue placeholder="Selecione a cor" />
                </SelectTrigger>
                <SelectContent>
                  {COLORS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  <SelectItem value="__custom__">Outra cor / referência...</SelectItem>
                </SelectContent>
              </Select>
              {color === "__custom__" && (
                <Input value={customColor} onChange={e => setCustomColor(e.target.value.toUpperCase())}
                  placeholder="Digite a cor ou referência" className="mt-2" />
              )}
            </div>

            {/* Photo upload */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">Foto do Produto <span className="text-muted-foreground font-normal">(opcional)</span></Label>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) handlePhotoFile(f); }}
              />

              {photoPreview ? (
                <div className="flex items-center gap-4 p-3 rounded-xl border border-border bg-muted/30">
                  <img src={photoPreview} alt="Preview" className="w-20 h-20 rounded-lg object-cover flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">Foto selecionada</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Será enviada ao cadastrar o produto</p>
                  </div>
                  <div className="flex flex-col gap-2 flex-shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => photoInputRef.current?.click()}
                    >
                      <Camera size={13} /> Trocar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="gap-1.5 text-destructive hover:text-destructive"
                      onClick={clearPhoto}
                    >
                      <ImageOff size={13} /> Remover
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  className="border-2 border-dashed border-border rounded-xl p-5 text-center cursor-pointer hover:border-primary/40 hover:bg-muted/20 transition-colors"
                  onClick={() => photoInputRef.current?.click()}
                  onDragOver={e => e.preventDefault()}
                  onDrop={handlePhotoDrop}
                >
                  <Camera size={24} className="mx-auto mb-2 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">Arraste uma imagem ou <span className="text-primary underline">clique para selecionar</span></p>
                  <p className="text-xs text-muted-foreground/60 mt-1">JPG, PNG — redimensionada automaticamente</p>
                </div>
              )}
            </div>

            {/* Variation type selector */}
            <div className="space-y-3">
              <Label className="text-sm font-medium">Tipo de Variação</Label>
              <div className="flex gap-2 flex-wrap">
                {(["numerico", "letra", "personalizado"] as SizeMode[]).map(m => (
                  <Button key={m} type="button" size="sm"
                    variant={sizeMode === m ? "default" : "outline"}
                    onClick={() => handleSizeModeChange(m)}
                  >
                    {m === "numerico" ? "Numérico (34–56)" : m === "letra" ? "Letras (PP–3EG)" : "Personalizado"}
                  </Button>
                ))}
              </div>

              {/* Numeric preset */}
              {sizeMode === "numerico" && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Clique para selecionar os tamanhos:</p>
                  <div className="flex flex-wrap gap-2">
                    {NUMERIC_SIZES.map(s => (
                      <button key={s} type="button" onClick={() => togglePresetSize(s)}
                        className={`w-12 h-10 rounded-lg border text-sm font-medium transition-colors ${
                          sizes.includes(s)
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-background border-border hover:bg-muted"
                        }`} data-testid={`size-${s}`}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Letter preset */}
              {sizeMode === "letra" && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Clique para selecionar os tamanhos:</p>
                  <div className="flex flex-wrap gap-2">
                    {LETTER_SIZES.map(s => (
                      <button key={s} type="button" onClick={() => togglePresetSize(s)}
                        className={`px-3 h-10 rounded-lg border text-sm font-medium transition-colors ${
                          sizes.includes(s)
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-background border-border hover:bg-muted"
                        }`} data-testid={`size-${s}`}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom / free text */}
              {sizeMode === "personalizado" && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    Use para produtos sem tamanho padrão: <span className="text-foreground/70">ÚNICO, 1L, 2L, 500ML, 20CM, P, M, G…</span>
                  </p>
                  <div className="flex gap-2">
                    <Input
                      value={customInput}
                      onChange={e => setCustomInput(e.target.value.toUpperCase())}
                      onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustomSize(); } }}
                      placeholder="Ex: ÚNICO, 1L, 2L, 500ML..."
                      className="flex-1"
                    />
                    <Button type="button" onClick={addCustomSize} variant="secondary" className="shrink-0">
                      <Plus size={14} className="mr-1" /> Adicionar
                    </Button>
                  </div>
                </div>
              )}

              {/* Selected sizes chips */}
              {sizes.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {sizes.map(s => (
                    <span key={s}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/20 border border-primary/40 text-primary text-xs font-semibold">
                      {s}
                      <button type="button" onClick={() => removeSize(s)}
                        className="text-primary/60 hover:text-primary ml-0.5">
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Qty + threshold */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Quantidade inicial</Label>
                <Input type="number" min={0} value={quantity}
                  onChange={e => setQuantity(parseInt(e.target.value) || 0)}
                  data-testid="input-qty" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Alerta estoque baixo</Label>
                <Input type="number" min={1} value={lowStockThreshold}
                  onChange={e => setLowStockThreshold(parseInt(e.target.value) || 5)} />
              </div>
            </div>

            {/* Mode */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Modo de registro</Label>
              <div className="flex gap-2">
                <Button type="button" variant={mode === "add" ? "default" : "outline"}
                  size="sm" onClick={() => setMode("add")}>
                  Somar ao existente
                </Button>
                <Button type="button" variant={mode === "replace" ? "default" : "outline"}
                  size="sm" onClick={() => setMode("replace")}>
                  Substituir
                </Button>
              </div>
            </div>

            {/* SKU Preview */}
            <div className="bg-muted rounded-lg p-3">
              <p className="text-xs text-muted-foreground mb-1">Exemplo de SKU gerado</p>
              <p className="font-mono text-sm font-bold text-foreground">{skuPreview}</p>
              {sizes.length > 1 && (
                <p className="text-xs text-muted-foreground mt-1">+ {sizes.length - 1} outro(s): {sizes.slice(1).join(", ")}</p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={isPending} data-testid="button-submit">
              <Plus size={16} className="mr-2" />
              {isPending ? "Cadastrando..." : `Cadastrar Produto (${sizes.length} variação${sizes.length !== 1 ? "ões" : ""})`}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
