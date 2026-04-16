import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG as QRCode } from "qrcode.react";
import { Search, QrCode, Trash2, Loader2, RefreshCw, Pencil, Check, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";

interface Variation {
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
}

const VARIATIONS_KEY = ["inventory-variations"] as const;

async function loadVariations(): Promise<Variation[]> {
  const res = await fetch("/api/variations?page=1&limit=5000", { credentials: "include" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return data.items ?? [];
}

async function apiFetch(url: string, options: RequestInit = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    credentials: "include",
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.error ?? "Erro");
  }
  return res.json().catch(() => null);
}

function StatusBadge({ status }: { status: string }) {
  if (status === "zero") return <Badge variant="destructive" className="text-xs">Sem estoque</Badge>;
  if (status === "low") return <Badge className="text-xs bg-amber-600 hover:bg-amber-600 text-white">Estoque baixo</Badge>;
  return <Badge className="text-xs bg-emerald-700 hover:bg-emerald-700 text-white">OK</Badge>;
}

function printQR(sku: string, name: string, size: string) {
  const w = window.open("", "_blank", "width=400,height=400");
  if (!w) return;
  w.document.write(`
    <!DOCTYPE html><html><head>
    <title>Etiqueta ${sku}</title>
    <style>
      body { font-family: sans-serif; text-align: center; padding: 20px; }
      svg { width: 180px; height: 180px; }
      p { margin: 4px 0; font-size: 13px; }
      .sku { font-weight: bold; font-size: 14px; font-family: monospace; }
    </style></head><body>
    <div id="qr"></div>
    <p class="sku">${sku}</p>
    <p>${name}</p>
    <p>Tamanho: ${size}</p>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
    <script>
      new QRCode(document.getElementById("qr"), { text: "${sku}", width: 180, height: 180, colorDark: "#000", colorLight: "#fff" });
      setTimeout(() => window.print(), 800);
    </script>
    </body></html>
  `);
  w.document.close();
}

export default function InventoryPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [editQty, setEditQty] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: items = [], isLoading, isError, error, refetch } = useQuery<Variation[]>({
    queryKey: VARIATIONS_KEY,
    queryFn: loadVariations,
    staleTime: 1000 * 60 * 2,
    retry: 2,
  });

  const filtered = useMemo(() => {
    if (!search.trim()) return items;
    const q = search.toLowerCase();
    return items.filter(v =>
      v.sku.toLowerCase().includes(q) ||
      v.productName.toLowerCase().includes(q) ||
      v.productCode.toLowerCase().includes(q) ||
      v.productColor.toLowerCase().includes(q) ||
      v.size.toLowerCase().includes(q) ||
      (v.externalSku ?? "").toLowerCase().includes(q)
    );
  }, [items, search]);

  async function confirmDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/variations/${deleteId}`, { method: "DELETE" });
      qc.invalidateQueries({ queryKey: VARIATIONS_KEY });
      toast({ title: "Variação excluída." });
    } catch {
      toast({ title: "Erro ao excluir", variant: "destructive" });
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  }

  function startEdit(v: Variation) {
    setEditId(v.id);
    setEditQty(String(v.quantity));
  }

  async function saveEdit(v: Variation) {
    const qty = parseInt(editQty);
    if (isNaN(qty) || qty < 0) { toast({ title: "Quantidade inválida", variant: "destructive" }); return; }
    setSaving(true);
    try {
      await apiFetch(`/api/variations/${v.id}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity: qty }),
      });
      qc.invalidateQueries({ queryKey: VARIATIONS_KEY });
      toast({ title: "Quantidade atualizada." });
      setEditId(null);
    } catch {
      toast({ title: "Erro ao salvar", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-white">Estoque</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            {isLoading ? "Carregando..." : `${filtered.length} de ${items.length} variações`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
          <RefreshCw size={14} className={isLoading ? "animate-spin" : ""} />
          <span className="ml-1.5">Atualizar</span>
        </Button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        <Input
          className="pl-9"
          placeholder="Buscar por nome, SKU, código, cor, tamanho..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Error state */}
      {isError && (
        <div className="flex flex-col items-center gap-3 py-10 text-center border border-red-500/30 rounded-xl bg-red-500/5">
          <p className="text-destructive font-medium">Erro ao carregar estoque</p>
          <p className="text-sm text-muted-foreground">{error instanceof Error ? error.message : "Erro desconhecido"}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            <RefreshCw size={14} className="mr-1.5" /> Tentar novamente
          </Button>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
          <Loader2 size={20} className="animate-spin" />
          <span>Carregando estoque...</span>
        </div>
      )}

      {/* Table */}
      {!isLoading && !isError && (
        <div className="rounded-xl border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 border-b border-border">
                <tr className="text-muted-foreground text-xs">
                  <th className="px-3 py-3 text-left w-12">Foto</th>
                  <th className="px-3 py-3 text-left">Produto</th>
                  <th className="px-3 py-3 text-left">Código</th>
                  <th className="px-3 py-3 text-left">SKU</th>
                  <th className="px-3 py-3 text-left">Cor</th>
                  <th className="px-3 py-3 text-left">Tam.</th>
                  <th className="px-3 py-3 text-right">Qtd.</th>
                  <th className="px-3 py-3 text-left">Status</th>
                  <th className="px-3 py-3 text-center">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-12 text-muted-foreground">
                      {search ? "Nenhuma variação encontrada para esta busca." : "Nenhuma variação cadastrada."}
                    </td>
                  </tr>
                ) : (
                  filtered.map(v => {
                    const isEditing = editId === v.id;
                    return (
                      <tr key={v.id} className="border-b border-border/50 hover:bg-muted/10 transition-colors">
                        {/* Photo */}
                        <td className="px-3 py-2">
                          {v.productImageUrl ? (
                            <img src={v.productImageUrl} alt={v.productName}
                              className="w-9 h-9 rounded object-cover border border-border" />
                          ) : (
                            <div className="w-9 h-9 rounded bg-muted/30 border border-border flex items-center justify-center">
                              <span className="text-muted-foreground/40 text-xs">—</span>
                            </div>
                          )}
                        </td>

                        {/* Name */}
                        <td className="px-3 py-2 text-white font-medium max-w-[160px] truncate">{v.productName}</td>

                        {/* Code */}
                        <td className="px-3 py-2 text-muted-foreground font-mono text-xs">{v.productCode}</td>

                        {/* SKU */}
                        <td className="px-3 py-2 font-mono text-indigo-300 text-xs">{v.sku}</td>

                        {/* Color */}
                        <td className="px-3 py-2 text-muted-foreground text-xs">{v.productColor}</td>

                        {/* Size */}
                        <td className="px-3 py-2 text-white text-xs font-medium">{v.size}</td>

                        {/* Quantity */}
                        <td className="px-3 py-2 text-right">
                          {isEditing ? (
                            <div className="flex items-center justify-end gap-1">
                              <Input
                                type="number"
                                min={0}
                                value={editQty}
                                onChange={e => setEditQty(e.target.value)}
                                onKeyDown={e => { if (e.key === "Enter") saveEdit(v); if (e.key === "Escape") setEditId(null); }}
                                className="w-16 h-6 text-xs text-right py-0"
                                autoFocus
                              />
                              <button onClick={() => saveEdit(v)} disabled={saving} className="text-green-400 hover:text-green-300">
                                <Check size={13} />
                              </button>
                              <button onClick={() => setEditId(null)} className="text-red-400 hover:text-red-300">
                                <X size={13} />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1 group">
                              <span className={
                                v.quantity === 0 ? "text-red-400 font-bold" :
                                v.status === "low" ? "text-amber-400 font-semibold" :
                                "text-green-400 font-semibold"
                              }>
                                {v.quantity}
                              </span>
                              <button onClick={() => startEdit(v)} className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-white ml-1">
                                <Pencil size={11} />
                              </button>
                            </div>
                          )}
                        </td>

                        {/* Status */}
                        <td className="px-3 py-2"><StatusBadge status={v.status} /></td>

                        {/* Actions */}
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => printQR(v.sku, v.productName, v.size)}
                              title="Imprimir QR Code"
                              className="p-1.5 rounded hover:bg-indigo-500/20 text-indigo-400 hover:text-indigo-300 transition-colors"
                            >
                              <QrCode size={15} />
                            </button>
                            <button
                              onClick={() => setDeleteId(v.id)}
                              title="Excluir"
                              className="p-1.5 rounded hover:bg-red-500/20 text-muted-foreground hover:text-red-400 transition-colors"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={open => { if (!open) setDeleteId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Esta variação será removida permanentemente do estoque. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} disabled={deleting} className="bg-destructive hover:bg-destructive/90">
              {deleting ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Hidden QR code generator (used for printing) */}
      <div className="hidden">
        <QRCode value="placeholder" />
      </div>
    </div>
  );
}
