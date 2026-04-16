import { useState, useRef, useEffect } from "react";
import { flushSync } from "react-dom";
import { useListSkuLinks, useCreateSkuLink, useDeleteSkuLink, useListProducts, useListProductVariations, getListSkuLinksQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link2, Trash2, Search, X, Camera, CameraOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";

export default function SkuLinksPage() {
  const [productId, setProductId] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [productLabel, setProductLabel] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [variationId, setVariationId] = useState("");
  const [externalSku, setExternalSku] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [scanning, setScanning] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const html5QrcodeRef = useRef<unknown>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: links } = useListSkuLinks();
  const { data: products } = useListProducts({ limit: 1000 });
  const { data: variations } = useListProductVariations(
    parseInt(productId) || 0,
    { query: { enabled: !!productId, queryKey: [["listProductVariations", productId]] } }
  );

  const createLink = useCreateSkuLink();
  const deleteLink = useDeleteSkuLink();

  const selectedVariation = variations?.find(v => String(v.id) === variationId);
  const skuPreview = selectedVariation?.sku || "—";

  const filteredProducts = products?.items.filter(p => {
    const q = productSearch.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      p.color.toLowerCase().includes(q)
    );
  }) ?? [];

  function selectProduct(id: string, label: string) {
    setProductId(id);
    setProductLabel(label);
    setProductSearch(label);
    setVariationId("");
    setShowDropdown(false);
  }

  function clearProduct() {
    setProductId("");
    setProductLabel("");
    setProductSearch("");
    setVariationId("");
    setShowDropdown(false);
  }

  const stopCamera = async () => {
    const scanner = html5QrcodeRef.current as { stop: () => Promise<void>; clear: () => void } | null;
    if (scanner) {
      try { await scanner.stop(); scanner.clear(); } catch {}
      html5QrcodeRef.current = null;
    }
    setScanning(false);
  };

  const startCamera = async () => {
    flushSync(() => setScanning(true));
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("sku-link-qr-reader", {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
        ],
        verbose: false,
      });
      html5QrcodeRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        { fps: 25, qrbox: { width: 280, height: 130 }, aspectRatio: 1.5 },
        async (decoded: string) => {
          await stopCamera();
          setExternalSku(decoded);
          toast({ title: "Código escaneado!", description: decoded });
        },
        () => {}
      );

      // Try continuous autofocus silently
      try {
        const stream = (scanner as unknown as { mediaStream?: MediaStream }).mediaStream;
        const track = stream?.getVideoTracks?.()?.[0];
        if (track) await track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] });
      } catch { /* ignored */ }

    } catch {
      toast({ title: "Erro ao abrir câmera", description: "Verifique as permissões da câmera.", variant: "destructive" });
      setScanning(false);
    }
  };

  useEffect(() => {
    return () => { stopCamera(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variationId || !externalSku) {
      toast({ title: "Preencha todos os campos", variant: "destructive" });
      return;
    }
    try {
      await createLink.mutateAsync({ data: { variationId: parseInt(variationId), externalSku } });
      toast({ title: "SKU vinculado com sucesso!" });
      queryClient.invalidateQueries({ queryKey: getListSkuLinksQueryKey() });
      setExternalSku("");
      setVariationId("");
      setProductId("");
      setProductLabel("");
      setProductSearch("");
    } catch {
      toast({ title: "Erro ao vincular SKU", variant: "destructive" });
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    await deleteLink.mutateAsync({ id: deleteId });
    queryClient.invalidateQueries({ queryKey: getListSkuLinksQueryKey() });
    setDeleteId(null);
    toast({ title: "Vínculo removido" });
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Vincular SKU</h1>
        <p className="text-muted-foreground text-sm">Associar código externo a uma variação interna</p>
      </div>

      <Card className="border-card-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Link2 size={18} className="text-primary" />
            Novo Vínculo
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">

            {/* External barcode field with camera button */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Código Externo / Barcode</Label>
              <div className="flex gap-2">
                <Input
                  value={externalSku}
                  onChange={e => setExternalSku(e.target.value)}
                  placeholder="Ex: 7891234567890"
                  data-testid="input-external-sku"
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant={scanning ? "destructive" : "outline"}
                  size="sm"
                  className="h-10 px-3 shrink-0"
                  onClick={scanning ? stopCamera : startCamera}
                  title={scanning ? "Parar câmera" : "Escanear com câmera"}
                >
                  {scanning ? <CameraOff size={18} /> : <Camera size={18} />}
                </Button>
              </div>

              {/* Inline camera preview */}
              {scanning && (
                <div className="mt-2 space-y-1">
                  <p className="text-xs text-muted-foreground text-center">Aponte para o código de barras</p>
                  <div
                    id="sku-link-qr-reader"
                    className="w-full rounded-xl overflow-hidden bg-muted"
                    style={{ maxHeight: 260 }}
                  />
                </div>
              )}
            </div>

            {/* Product search */}
            <div className="space-y-1.5" ref={searchRef}>
              <Label className="text-sm font-medium">Produto</Label>
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input
                  value={productSearch}
                  onChange={e => {
                    setProductSearch(e.target.value);
                    setProductId("");
                    setProductLabel("");
                    setVariationId("");
                    setShowDropdown(true);
                  }}
                  onFocus={() => setShowDropdown(true)}
                  onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
                  placeholder="Buscar por nome, código ou cor..."
                  className="pl-9 pr-9"
                  autoComplete="off"
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={clearProduct}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X size={14} />
                  </button>
                )}
                {showDropdown && productSearch && !productId && (
                  <div className="absolute z-50 mt-1 w-full rounded-lg border border-border bg-popover shadow-lg max-h-52 overflow-y-auto">
                    {filteredProducts.length === 0 ? (
                      <p className="px-3 py-2 text-sm text-muted-foreground">Nenhum produto encontrado</p>
                    ) : filteredProducts.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onMouseDown={() => selectProduct(String(p.id), `${p.code} — ${p.name} (${p.color})`)}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-muted transition-colors"
                      >
                        <span className="font-medium text-foreground">{p.name}</span>
                        <span className="text-muted-foreground ml-2 text-xs">{p.code} · {p.color}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {productId && (
                <p className="text-xs text-green-400 mt-1">✓ {productLabel}</p>
              )}
            </div>

            {/* Variation select */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Variação / Tamanho</Label>
              <Select value={variationId} onValueChange={setVariationId} disabled={!productId}>
                <SelectTrigger>
                  <SelectValue placeholder={productId ? "Selecione o tamanho" : "Primeiro selecione o produto"} />
                </SelectTrigger>
                <SelectContent>
                  {variations?.map(v => (
                    <SelectItem key={v.id} value={String(v.id)}>Tam. {v.size} — {v.sku}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedVariation && (
              <div className="bg-muted rounded-lg p-3">
                <p className="text-xs text-muted-foreground">Código interno que será associado</p>
                <p className="font-mono text-sm font-bold text-foreground mt-1">{skuPreview}</p>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={createLink.isPending} data-testid="button-link-sku">
              {createLink.isPending ? "Salvando..." : "Salvar Vínculo"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Links table */}
      <Card className="border-card-border overflow-hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">SKUs Vinculados</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Cód. Externo</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Produto</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Tam.</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">SKU Interno</th>
                <th className="text-right px-4 py-3 font-medium text-muted-foreground">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {links?.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Nenhum vínculo cadastrado</td></tr>
              ) : links?.map(link => (
                <tr key={link.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono text-sm">{link.externalSku}</td>
                  <td className="px-4 py-3 text-sm">{link.productName} ({link.productColor})</td>
                  <td className="px-4 py-3 text-sm">{link.size}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{link.variationSku}</td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-destructive" onClick={() => setDeleteId(link.id)}>
                      <Trash2 size={14} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover vínculo?</AlertDialogTitle>
            <AlertDialogDescription>O código externo será desassociado desta variação.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Remover</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
