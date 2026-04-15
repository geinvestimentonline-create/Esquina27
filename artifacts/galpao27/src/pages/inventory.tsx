import { useState, useRef } from "react";
import { useListAllVariations, useDeleteVariation, getListAllVariationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Package, Printer, Trash2, Download, ChevronLeft, ChevronRight, QrCode } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { QRCodeSVG as QRCode } from "qrcode.react";

type SortField = "sku" | "productName" | "quantity";
type SortOrder = "asc" | "desc";

export default function InventoryPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [sortBy, setSortBy] = useState<SortField>("productName");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [printItem, setPrintItem] = useState<{ sku: string; productName: string; size: string } | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const { hasPermission, isMaster } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading } = useListAllVariations(
    { search: search || undefined, status: status !== "all" ? status : undefined, page, limit },
    { query: { queryKey: getListAllVariationsQueryKey({ search, status: status !== "all" ? status : undefined, page, limit }) } }
  );

  const deleteVariation = useDeleteVariation();

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteVariation.mutateAsync({ id: deleteId });
      queryClient.invalidateQueries({ queryKey: getListAllVariationsQueryKey() });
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
      .sku{font-family:monospace;font-size:14px;margin-top:8px;font-weight:bold}</style>
      </head><body><div class="label">${content.innerHTML}</div>
      <script>window.onload=()=>{window.print();window.close()}</script></body></html>
    `);
    win.document.close();
  };

  const exportCsv = () => {
    if (!data?.items) return;
    const rows = [
      ["SKU", "Produto", "Cor", "Tamanho", "Quantidade", "Status", "SKU Externo"],
      ...data.items.map(v => [v.sku, v.productName, v.productColor, v.size, v.quantity, v.status, v.externalSku || ""])
    ];
    const csv = rows.map(r => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `estoque_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
  };

  const statusColors = {
    healthy: "bg-green-100 text-green-800 border-green-200",
    low: "bg-amber-100 text-amber-800 border-amber-200",
    zero: "bg-red-100 text-red-800 border-red-200",
  };
  const statusLabels = { healthy: "Normal", low: "Baixo", zero: "Zerado" };

  const totalPages = data ? Math.ceil(data.total / limit) : 1;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Estoque</h1>
          <p className="text-muted-foreground text-sm">{data?.total ?? 0} variações</p>
        </div>
        {hasPermission("csvExport") && (
          <Button variant="outline" onClick={exportCsv} data-testid="button-export-csv">
            <Download size={16} className="mr-2" />
            Exportar CSV
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card className="border-card-border">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-48">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Buscar produto, SKU, tamanho..."
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1); }}
                className="pl-9"
                data-testid="input-search"
              />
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
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25 por página</SelectItem>
                <SelectItem value="50">50 por página</SelectItem>
                <SelectItem value="100">100 por página</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="border-card-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="text-left px-4 py-3 font-medium text-muted-foreground w-14">Foto</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Produto</th>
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
                    {Array.from({ length: 8 }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-muted rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : data?.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                    Nenhuma variação encontrada
                  </td>
                </tr>
              ) : data?.items.map(v => (
                <tr key={v.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-variation-${v.id}`}>
                  <td className="px-4 py-3">
                    <div className="w-10 h-10 rounded-md bg-muted overflow-hidden">
                      {v.productImageUrl ? (
                        <img src={v.productImageUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Package size={14} className="text-muted-foreground" />
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground">{v.productName}</div>
                    <div className="text-xs text-muted-foreground font-mono">{v.productCode}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{v.productColor}</td>
                  <td className="px-4 py-3 font-medium">{v.size}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{v.sku}</td>
                  <td className="px-4 py-3 text-right">
                    <span className={`font-bold text-base ${v.quantity === 0 ? "text-red-600" : v.status === "low" ? "text-amber-600" : "text-foreground"}`}>
                      {v.quantity}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Badge className={statusColors[v.status as keyof typeof statusColors] + " border"}>
                      {statusLabels[v.status as keyof typeof statusLabels]}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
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
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border">
          <p className="text-sm text-muted-foreground">
            {data ? `${(page - 1) * limit + 1}–${Math.min(page * limit, data.total)} de ${data.total}` : ""}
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
