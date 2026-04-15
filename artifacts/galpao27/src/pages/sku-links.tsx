import { useState } from "react";
import { useListSkuLinks, useCreateSkuLink, useDeleteSkuLink, useListProducts, useListProductVariations, getListSkuLinksQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link2, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";

export default function SkuLinksPage() {
  const [productId, setProductId] = useState("");
  const [variationId, setVariationId] = useState("");
  const [externalSku, setExternalSku] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);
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
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Código Externo / Barcode</Label>
              <Input
                value={externalSku}
                onChange={e => setExternalSku(e.target.value)}
                placeholder="Ex: 7891234567890"
                data-testid="input-external-sku"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Produto</Label>
              <Select value={productId} onValueChange={v => { setProductId(v); setVariationId(""); }}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o produto" />
                </SelectTrigger>
                <SelectContent>
                  {products?.items.map(p => (
                    <SelectItem key={p.id} value={String(p.id)}>{p.code} — {p.name} ({p.color})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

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
