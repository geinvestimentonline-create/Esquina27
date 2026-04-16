import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import {
  useDeleteVariation,
  useUpdateProduct,
  useUpdateVariation,
  useUploadProductImage,
  useDeleteProductImage,
} from "@workspace/api-client-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";

import {
  Search, Package, Printer, Trash2, Download, ChevronLeft, ChevronRight,
  QrCode, X, CheckSquare, Square, Tag, Pencil, Camera, ImageOff, Loader2,
} from "lucide-react";
import { useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { QRCodeSVG as QRCode } from "qrcode.react";

type VariationItem = {
  id: number;
  productId: number;
  productName: string;
  productCode: string;
  productColor: string;
  productImageUrl: string | null;
  size: string;
  sku: string;
  externalSku: string | null;
  quantity: number;
  status: string;
};

const ALL_VARIATIONS_KEY = ["/api/variations", "all"] as const;

async function fetchAllVariations(): Promise<{ items: VariationItem[]; total: number }> {
  let res: Response;
  try {
    res = await fetch("/api/variations?page=1&limit=5000", { credentials: "include" });
  } catch (networkErr) {
    console.error("[inventory] network error fetching variations:", networkErr);
    throw networkErr;
  }
  if (!res.ok) {
    console.error("[inventory] HTTP error:", res.status, res.statusText);
    throw new Error(`HTTP ${res.status} ${res.statusText}`);
  }
  const data = await res.json() as { items?: VariationItem[]; total?: number };
  console.log("[inventory] loaded", (data.items ?? []).length, "of", data.total, "variations");
  return { items: data.items ?? [], total: data.total ?? 0 };
}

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

export default function InventoryPage() {
  const [searchInput, setSearchInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [status, setStatus] = useState("all");
  const [noPhoto, setNoPhoto] = useState(false);
  const [noExternalSku, setNoExternalSku] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [printItem, setPrintItem] = useState<{ sku: string; productName: string; size: string } | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [editItem, setEditItem] = useState<VariationItem | null>(null);
  const [uploadingProductId, setUploadingProductId] = useState<number | null>(null);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);
  const [batchDeleting, setBatchDeleting] = useState(false);

  // Edit form state
  const [editName, setEditName] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editColor, setEditColor] = useState("");
  const [editThreshold, setEditThreshold] = useState(5);
  const [editExtSku, setEditExtSku] = useState("");
  const [editQty, setEditQty] = useState(0);
  const [editSaving, setEditSaving] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoProductIdRef = useRef<number | null>(null);

  const { toast } = useToast();
  const { hasPermission, isMaster } = useAuth();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();

  // Close suggestions when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Fetch ALL variations once — client-side filter/paginate
  const { data: rawData, isLoading, isError, error, refetch } = useQuery({
    queryKey: ALL_VARIATIONS_KEY,
    queryFn: fetchAllVariations,
    staleTime: 1000 * 60 * 2,
    retry: 2,
  });

  const allItems = useMemo(() => (rawData?.items ?? []) as VariationItem[], [rawData]);

  // Client-side filter
  const filteredItems = useMemo(() => {
    let items = allItems;
    const q = searchInput.trim().toLowerCase();
    if (q) {
      items = items.filter(v =>
        v.productName.toLowerCase().includes(q) ||
        v.productCode.toLowerCase().includes(q) ||
        v.productColor.toLowerCase().includes(q) ||
        v.sku.toLowerCase().includes(q) ||
        v.size.toLowerCase().includes(q) ||
        (v.externalSku?.toLowerCase().includes(q) ?? false)
      );
    }
    if (status !== "all") items = items.filter(v => v.status === status);
    if (noPhoto) items = items.filter(v => !v.productImageUrl);
    if (noExternalSku) items = items.filter(v => !v.externalSku);
    return items;
  }, [allItems, searchInput, status, noPhoto, noExternalSku]);

  // Suggestions from all items (no extra request)
  const suggestions = useMemo(() => {
    if (searchInput.trim().length < 2) return [];
    const lower = searchInput.trim().toLowerCase();
    const seenProducts = new Set<string>();
    const seenSkus = new Set<string>();
    const result: { type: "product" | "sku"; label: string; sub: string; value: string }[] = [];
    for (const item of allItems) {
      const pKey = `${item.productCode}-${item.productColor}`;
      if (!seenProducts.has(pKey) && (
        item.productName.toLowerCase().includes(lower) ||
        item.productCode.toLowerCase().includes(lower) ||
        item.productColor.toLowerCase().includes(lower)
      )) {
        seenProducts.add(pKey);
        result.push({ type: "product", label: item.productName, sub: `${item.productCode} · ${item.productColor}`, value: item.productCode });
      }
      if (!seenSkus.has(item.sku) && (item.sku.toLowerCase().includes(lower) || (item.externalSku?.toLowerCase().includes(lower) ?? false))) {
        seenSkus.add(item.sku);
        result.push({ type: "sku", label: item.sku, sub: `${item.productName} · ${item.size}`, value: item.sku });
      }
    }
    return result.slice(0, 7);
  }, [allItems, searchInput]);

  const deleteVariation = useDeleteVariation();
  const updateProduct = useUpdateProduct();
  const updateVariation = useUpdateVariation();
  const uploadImage = useUploadProductImage();
  const deleteImage = useDeleteProductImage();

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ALL_VARIATIONS_KEY });
  }, [queryClient]);

  const handleBatchDelete = async () => {
    setBatchDeleting(true);
    const ids = Array.from(selected);
    let errors = 0;
    for (const id of ids) {
      try {
        await deleteVariation.mutateAsync({ id });
      } catch {
        errors++;
      }
    }
    invalidate();
    setSelected(new Set());
    setConfirmBatchDelete(false);
    setBatchDeleting(false);
    if (errors === 0) {
      toast({ title: `${ids.length} variação(ões) excluída(s)` });
    } else {
      toast({ title: `Concluído com ${errors} erro(s)`, variant: "destructive" });
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteVariation.mutateAsync({ id: deleteId });
      invalidate();
      toast({ title: "Variação excluída" });
    } catch {
      toast({ title: "Erro ao excluir", variant: "destructive" });
    }
    setDeleteId(null);
  };

  const handlePrint = () => {
    const content = document.getElementById("print-label");
    if (!content) return;
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(`
      <html><head><title>Etiqueta</title>
      <style>body{font-family:sans-serif;display:flex;justify-content:center;align-items:center;height:100vh;margin:0}
      .label{text-align:center;padding:20px;border:2px solid #000;display:inline-block}
      </style>
      </head><body><div class="label">${content.innerHTML}</div>
      <script>window.onload=()=>{window.print();window.close()}</script></body></html>
    `);
    win.document.close();
  };

  type VariationRow = VariationItem;
  const exportCsv = (items?: VariationRow[]) => {
    const rows_ = items ?? filteredItems;
    if (!rows_) return;
    const rows = [
      ["SKU", "Código", "Produto", "Cor", "Tamanho", "Quantidade", "Status", "SKU Externo"],
      ...rows_.map(v => [v.sku, v.productCode, v.productName, v.productColor, v.size, v.quantity, v.status, v.externalSku || ""])
    ];
    const csv = rows.map(r => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `estoque_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
  };

  // Photo upload trigger
  const handlePhotoClick = (productId: number) => {
    photoProductIdRef.current = productId;
    photoInputRef.current?.click();
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const productId = photoProductIdRef.current;
    if (!file || !productId) return;
    e.target.value = "";
    setUploadingProductId(productId);
    try {
      const { imageData, mimeType } = await resizeImageToBase64(file);
      await uploadImage.mutateAsync({ id: productId, data: { imageData, mimeType } });
      invalidate();
      toast({ title: "Foto atualizada!", description: "Todas as variações do mesmo produto foram atualizadas." });
    } catch {
      toast({ title: "Erro ao enviar foto", variant: "destructive" });
    } finally {
      setUploadingProductId(null);
      photoProductIdRef.current = null;
    }
  };

  const handleRemovePhoto = async (productId: number) => {
    setUploadingProductId(productId);
    try {
      await deleteImage.mutateAsync({ id: productId });
      invalidate();
      toast({ title: "Foto removida" });
    } catch {
      toast({ title: "Erro ao remover foto", variant: "destructive" });
    } finally {
      setUploadingProductId(null);
    }
  };

  // Edit dialog
  const openEdit = (v: VariationItem) => {
    setEditItem(v);
    setEditName(v.productName);
    setEditCode(v.productCode);
    setEditColor(v.productColor);
    setEditExtSku(v.externalSku ?? "");
    setEditQty(v.quantity);
    setEditThreshold(5);
  };

  const handleSaveEdit = async () => {
    if (!editItem) return;
    setEditSaving(true);
    try {
      await updateProduct.mutateAsync({
        id: editItem.productId,
        data: { name: editName, code: editCode, color: editColor, lowStockThreshold: editThreshold },
      });
      await updateVariation.mutateAsync({
        id: editItem.id,
        data: { externalSku: editExtSku || undefined, quantity: editQty },
      });
      invalidate();
      toast({ title: "Produto atualizado com sucesso!" });
      setEditItem(null);
    } catch {
      toast({ title: "Erro ao salvar", variant: "destructive" });
    } finally {
      setEditSaving(false);
    }
  };

  const statusColors: Record<string, string> = {
    healthy: "bg-green-500/15 text-green-300 border-green-500/30",
    low: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    zero: "bg-red-500/15 text-red-300 border-red-500/30",
  };
  const statusLabels: Record<string, string> = { healthy: "Normal", low: "Baixo", zero: "Zerado" };

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / limit));
  const currentItems = useMemo(() => {
    const offset = (page - 1) * limit;
    return filteredItems.slice(offset, offset + limit);
  }, [filteredItems, page, limit]);
  const allCurrentSelected = currentItems.length > 0 && currentItems.every(v => selected.has(v.id));

  function toggleSelectAll() {
    if (allCurrentSelected) {
      setSelected(prev => { const n = new Set(prev); currentItems.forEach(v => n.delete(v.id)); return n; });
    } else {
      setSelected(prev => { const n = new Set(prev); currentItems.forEach(v => n.add(v.id)); return n; });
    }
  }

  function toggleOne(id: number) {
    setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  const selectedItems = currentItems.filter(v => selected.has(v.id));

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      {/* Hidden photo input */}
      <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Estoque</h1>
          <p className="text-muted-foreground text-sm flex items-center gap-1.5">
            {isLoading ? "Carregando..." : isError ? "Erro ao carregar dados" : `${filteredItems.length} variações`}
            {isLoading && <Loader2 size={12} className="animate-spin opacity-60" />}
          </p>
        </div>
        {hasPermission("csvExport") && (
          <Button variant="outline" onClick={() => exportCsv()} data-testid="button-export-csv">
            <Download size={16} className="mr-2" />
            Exportar CSV
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card className="border-card-border">
        <CardContent className="p-4 space-y-3">
          {/* Row 1: search + status + limit + select-all */}
          <div className="flex flex-wrap gap-3 items-center">
            <div ref={searchWrapperRef} className="relative flex-1 min-w-48">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none z-10" />
              <Input
                type="text"
                placeholder="Buscar por nome, SKU, código, cor..."
                value={searchInput}
                onChange={e => { setSearchInput(e.target.value); setShowSuggestions(true); setPage(1); }}
                onFocus={() => searchInput.trim().length >= 2 && setShowSuggestions(true)}
                onKeyDown={e => { if (e.key === "Escape") { setShowSuggestions(false); } }}
                className="pl-9 pr-9"
                data-testid="input-search"
                autoComplete="off"
              />
              {searchInput && (
                <button
                  onClick={() => { setSearchInput(""); setShowSuggestions(false); setPage(1); }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors z-10"
                >
                  <X size={15} />
                </button>
              )}

              {/* Suggestions dropdown */}
              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-card border border-border rounded-xl shadow-xl overflow-hidden">
                  {suggestions.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      onMouseDown={e => {
                        e.preventDefault();
                        setSearchInput(s.value);
                        setShowSuggestions(false);
                        setPage(1);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-muted/60 transition-colors text-left"
                    >
                      <span className={`flex-shrink-0 w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold ${
                        s.type === "product"
                          ? "bg-indigo-500/20 text-indigo-300"
                          : "bg-emerald-500/20 text-emerald-300"
                      }`}>
                        {s.type === "product" ? <Package size={12} /> : <QrCode size={12} />}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-medium text-foreground truncate">{s.label}</span>
                        <span className="block text-xs text-muted-foreground truncate">{s.sub}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Select value={status} onValueChange={v => { setStatus(v); setPage(1); }}>
              <SelectTrigger className="w-40" data-testid="select-status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="healthy">Normal</SelectItem>
                <SelectItem value="low">Baixo</SelectItem>
                <SelectItem value="zero">Zerado</SelectItem>
              </SelectContent>
            </Select>
            <Select value={String(limit)} onValueChange={v => { setLimit(Number(v)); setPage(1); }}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25 por página</SelectItem>
                <SelectItem value="50">50 por página</SelectItem>
                <SelectItem value="100">100 por página</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={toggleSelectAll} className="gap-1.5 shrink-0">
              {allCurrentSelected ? <CheckSquare size={15} /> : <Square size={15} />}
              {allCurrentSelected ? "Desmarcar todos" : "Selecionar todos"}
            </Button>
          </div>

          {/* Row 2: quality filters */}
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs font-medium text-muted-foreground shrink-0">Filtrar pendências:</span>
            <button
              onClick={() => { setNoPhoto(v => !v); setPage(1); }}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium transition-colors ${
                noPhoto
                  ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                  : "bg-transparent border-border text-muted-foreground hover:border-amber-500/40 hover:text-amber-300/80"
              }`}
            >
              <ImageOff size={12} /> Sem foto
            </button>
            <button
              onClick={() => { setNoExternalSku(v => !v); setPage(1); }}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium transition-colors ${
                noExternalSku
                  ? "bg-purple-500/20 border-purple-500/50 text-purple-300"
                  : "bg-transparent border-border text-muted-foreground hover:border-purple-500/40 hover:text-purple-300/80"
              }`}
            >
              <QrCode size={12} /> Sem cód. externo
            </button>
            {(noPhoto || noExternalSku) && (
              <button
                onClick={() => { setNoPhoto(false); setNoExternalSku(false); setPage(1); }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <X size={11} /> Limpar filtros
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Batch action bar */}
      {selected.size > 0 && (
        <div className="flex items-center gap-3 px-4 py-3 bg-indigo-600/15 border border-indigo-500/30 rounded-xl">
          <span className="text-sm font-semibold text-indigo-300">
            {selected.size} item{selected.size !== 1 ? "s" : ""} selecionado{selected.size !== 1 ? "s" : ""}
          </span>
          <div className="flex gap-2 ml-auto">
            {hasPermission("csvExport") && (
              <Button size="sm" variant="outline" onClick={() => exportCsv(selectedItems as VariationRow[])} className="gap-1.5">
                <Download size={14} /> Exportar selecionados
              </Button>
            )}
            {hasPermission("qrPrinting") && (
              <Button size="sm" variant="outline" onClick={() => navigate("/labels-batch")} className="gap-1.5">
                <Tag size={14} /> Imprimir etiquetas
              </Button>
            )}
            {(hasPermission("deleteProduct") || isMaster) && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirmBatchDelete(true)}
                className="gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 size={14} /> Excluir selecionados
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} className="text-muted-foreground">
              <X size={14} className="mr-1" /> Limpar
            </Button>
          </div>
        </div>
      )}

      {/* Table */}
      <Card className="border-card-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="px-4 py-3 w-10">
                  <button onClick={toggleSelectAll} className="text-muted-foreground hover:text-foreground">
                    {allCurrentSelected ? <CheckSquare size={16} className="text-indigo-400" /> : <Square size={16} />}
                  </button>
                </th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground w-24">Foto</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Produto</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Código</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Cor</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Tam.</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">SKU</th>
                <th className="text-right px-4 py-3 font-medium text-muted-foreground">Qtd.</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
                <th className="text-right px-4 py-3 font-medium text-muted-foreground">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 10 }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-muted rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : isError ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <p className="text-destructive font-medium">Erro ao carregar estoque</p>
                      <p className="text-muted-foreground text-xs max-w-sm">
                        {error instanceof Error ? error.message : "Tente novamente ou recarregue a página"}
                      </p>
                      <Button size="sm" variant="outline" onClick={() => refetch()}>
                        <Loader2 size={14} className="mr-1.5" /> Tentar novamente
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : currentItems.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-muted-foreground">
                    Nenhuma variação encontrada
                  </td>
                </tr>
              ) : currentItems.map(v => {
                const isSel = selected.has(v.id);
                const isUploading = uploadingProductId === v.productId;
                return (
                  <tr
                    key={v.id}
                    className={`transition-colors ${isSel ? "bg-indigo-600/10 hover:bg-indigo-600/15" : "hover:bg-muted/30"}`}
                    data-testid={`row-variation-${v.id}`}
                  >
                    {/* Checkbox */}
                    <td className="px-4 py-3">
                      <button onClick={() => toggleOne(v.id)}>
                        {isSel
                          ? <CheckSquare size={16} className="text-indigo-400" />
                          : <Square size={16} className="text-muted-foreground" />}
                      </button>
                    </td>

                    {/* Photo */}
                    <td className="px-4 py-2">
                      <div className="relative w-16 h-16 group">
                        {isUploading ? (
                          <div className="w-16 h-16 rounded-lg bg-muted flex items-center justify-center">
                            <Loader2 size={20} className="animate-spin text-muted-foreground" />
                          </div>
                        ) : v.productImageUrl ? (
                          <>
                            <img
                              src={v.productImageUrl}
                              alt=""
                              className="w-16 h-16 rounded-lg object-cover cursor-pointer"
                              onClick={() => handlePhotoClick(v.productId)}
                            />
                            {/* Remove photo button */}
                            <button
                              onClick={e => { e.stopPropagation(); handleRemovePhoto(v.productId); }}
                              className="absolute -top-1.5 -right-1.5 hidden group-hover:flex items-center justify-center w-5 h-5 rounded-full bg-red-500 text-white shadow"
                              title="Remover foto"
                            >
                              <X size={10} />
                            </button>
                            {/* Replace overlay */}
                            <div
                              className="absolute inset-0 rounded-lg bg-black/50 hidden group-hover:flex items-center justify-center cursor-pointer"
                              onClick={() => handlePhotoClick(v.productId)}
                            >
                              <Camera size={18} className="text-white" />
                            </div>
                          </>
                        ) : (
                          <button
                            onClick={() => handlePhotoClick(v.productId)}
                            className="w-16 h-16 rounded-lg bg-muted flex flex-col items-center justify-center gap-1 hover:bg-muted/60 hover:border hover:border-dashed hover:border-primary/50 transition-all group/btn"
                            title="Adicionar foto"
                          >
                            <Package size={18} className="text-muted-foreground group-hover/btn:hidden" />
                            <Camera size={18} className="text-primary hidden group-hover/btn:block" />
                            <span className="text-[9px] text-muted-foreground group-hover/btn:hidden leading-none">Sem foto</span>
                            <span className="text-[9px] text-primary hidden group-hover/btn:block leading-none">Adicionar</span>
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Product name */}
                    <td className="px-4 py-3 font-medium text-foreground">{v.productName}</td>

                    {/* Code */}
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded">
                        {v.productCode}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-muted-foreground">{v.productColor}</td>
                    <td className="px-4 py-3 font-medium">{v.size}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{v.sku}</td>

                    <td className="px-4 py-3 text-right">
                      <span className={`font-bold text-base ${v.quantity === 0 ? "text-red-400" : v.status === "low" ? "text-amber-400" : "text-foreground"}`}>
                        {v.quantity}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <Badge className={statusColors[v.status] + " border"}>
                        {statusLabels[v.status]}
                      </Badge>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {/* Edit */}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                          onClick={() => openEdit(v)}
                          title="Editar"
                        >
                          <Pencil size={14} />
                        </Button>
                        {/* QR Print */}
                        {hasPermission("qrPrinting") && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => setPrintItem({ sku: v.sku, productName: v.productName, size: v.size })}
                            data-testid={`button-qr-${v.id}`}
                          >
                            <QrCode size={14} />
                          </Button>
                        )}
                        {/* Delete */}
                        {(hasPermission("deleteProduct") || isMaster) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                            onClick={() => setDeleteId(v.id)}
                            data-testid={`button-delete-${v.id}`}
                          >
                            <Trash2 size={14} />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border">
          <p className="text-sm text-muted-foreground">
            {filteredItems.length > 0 ? `${(page - 1) * limit + 1}–${Math.min(page * limit, filteredItems.length)} de ${filteredItems.length}` : ""}
          </p>
          <div className="flex gap-1">
            <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
              <ChevronLeft size={14} />
            </Button>
            <span className="flex items-center px-3 text-sm font-medium">{page} / {totalPages}</span>
            <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
              <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={!!editItem} onOpenChange={open => !open && setEditItem(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil size={16} />
              Editar Variação
            </DialogTitle>
          </DialogHeader>
          {editItem && (
            <div className="space-y-5">
              {/* Product fields */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                  Produto (afeta todas as variações deste código + cor)
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-sm">Nome</Label>
                    <Input value={editName} onChange={e => setEditName(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm">Código</Label>
                    <Input value={editCode} onChange={e => setEditCode(e.target.value.toUpperCase())} className="font-mono" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm">Cor</Label>
                    <Input value={editColor} onChange={e => setEditColor(e.target.value.toUpperCase())} className="font-mono" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm">Alerta estoque baixo</Label>
                    <Input type="number" min={1} value={editThreshold} onChange={e => setEditThreshold(parseInt(e.target.value) || 5)} />
                  </div>
                </div>
              </div>

              <div className="border-t border-border" />

              {/* Variation fields */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                  Variação — <span className="font-mono text-foreground">{editItem.sku}</span>
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-sm">Quantidade</Label>
                    <Input type="number" min={0} value={editQty} onChange={e => setEditQty(parseInt(e.target.value) || 0)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm">SKU Externo / Código de barras</Label>
                    <Input
                      value={editExtSku}
                      onChange={e => setEditExtSku(e.target.value)}
                      placeholder="Opcional"
                      className="font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Photo shortcut */}
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/40 border border-border">
                <div className="w-12 h-12 rounded-md overflow-hidden bg-muted flex-shrink-0">
                  {editItem.productImageUrl
                    ? <img src={editItem.productImageUrl} alt="" className="w-full h-full object-cover" />
                    : <div className="w-full h-full flex items-center justify-center"><Package size={16} className="text-muted-foreground" /></div>
                  }
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-foreground">Foto do produto</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Atualiza todas as variações do mesmo código + cor</p>
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => { setEditItem(null); handlePhotoClick(editItem.productId); }}
                  >
                    <Camera size={13} />
                    {editItem.productImageUrl ? "Trocar" : "Adicionar"}
                  </Button>
                  {editItem.productImageUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="gap-1.5 text-destructive hover:text-destructive"
                      onClick={() => { handleRemovePhoto(editItem!.productId); setEditItem(null); }}
                    >
                      <ImageOff size={13} />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditItem(null)}>Cancelar</Button>
            <Button onClick={handleSaveEdit} disabled={editSaving}>
              {editSaving ? <Loader2 size={14} className="mr-2 animate-spin" /> : null}
              Salvar alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* QR Print Dialog */}
      <Dialog open={!!printItem} onOpenChange={() => setPrintItem(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Imprimir Etiqueta</DialogTitle>
          </DialogHeader>
          {printItem && (
            <div className="space-y-4">
              <div id="print-label" className="flex flex-col items-center p-6 border-2 border-dashed border-border rounded-lg">
                <QRCode value={printItem.sku} size={160} />
                <p className="font-mono text-sm font-bold mt-3 text-center">{printItem.sku}</p>
                <p className="text-xs text-muted-foreground text-center mt-1">{printItem.productName} — Tam. {printItem.size}</p>
              </div>
              <Button onClick={handlePrint} className="w-full">
                <Printer size={16} className="mr-2" />
                Imprimir
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Batch Delete Confirm Dialog */}
      <AlertDialog open={confirmBatchDelete} onOpenChange={open => !batchDeleting && setConfirmBatchDelete(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {selected.size} variação(ões)?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação removerá permanentemente as {selected.size} variações selecionadas. Não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={batchDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={e => { e.preventDefault(); handleBatchDelete(); }}
              disabled={batchDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {batchDeleting ? "Excluindo..." : "Excluir tudo"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Dialog */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir variação?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
