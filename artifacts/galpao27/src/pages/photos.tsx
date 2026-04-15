import { useState, useRef } from "react";
import { useListProducts, useUploadProductImage, useDeleteProductImage, getListProductsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Image, Upload, Trash2, Package } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

export default function PhotosPage() {
  const { data } = useListProducts({ limit: 100 });
  const uploadImage = useUploadProductImage();
  const deleteImage = useDeleteProductImage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileRefs = useRef<Record<number, HTMLInputElement>>({});

  const handleUpload = async (productId: number, file: File) => {
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = (reader.result as string).split(",")[1];
      try {
        await uploadImage.mutateAsync({ id: productId, data: { imageData: base64, mimeType: file.type } });
        queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
        toast({ title: "Imagem enviada!" });
      } catch {
        toast({ title: "Erro ao enviar imagem", variant: "destructive" });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDelete = async (productId: number) => {
    try {
      await deleteImage.mutateAsync({ id: productId });
      queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
      toast({ title: "Imagem removida" });
    } catch {
      toast({ title: "Erro ao remover imagem", variant: "destructive" });
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Fotos dos Produtos</h1>
        <p className="text-muted-foreground text-sm">Gerenciar imagens de capa dos produtos</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {data?.items.map(product => (
          <Card key={product.id} className="border-card-border overflow-hidden" data-testid={`card-product-${product.id}`}>
            <div className="aspect-square bg-muted relative overflow-hidden">
              {product.imageUrl ? (
                <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-muted-foreground">
                  <Package size={24} />
                  <span className="text-xs mt-1">Sem foto</span>
                </div>
              )}
            </div>
            <CardContent className="p-3 space-y-2">
              <div>
                <p className="font-medium text-xs leading-tight truncate">{product.name}</p>
                <p className="text-muted-foreground text-xs">{product.color}</p>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 h-7 text-xs"
                  onClick={() => fileRefs.current[product.id]?.click()}
                  data-testid={`button-upload-${product.id}`}
                >
                  <Upload size={12} className="mr-1" />
                  Upload
                </Button>
                {product.imageUrl && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                    onClick={() => handleDelete(product.id)}
                    data-testid={`button-delete-photo-${product.id}`}
                  >
                    <Trash2 size={12} />
                  </Button>
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                ref={el => { if (el) fileRefs.current[product.id] = el; }}
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) handleUpload(product.id, file);
                  e.target.value = "";
                }}
              />
            </CardContent>
          </Card>
        ))}
      </div>

      {data?.items.length === 0 && (
        <Card className="border-card-border">
          <CardContent className="p-12 text-center text-muted-foreground">
            <Image size={32} className="mx-auto mb-3 opacity-40" />
            <p>Nenhum produto cadastrado ainda</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
