import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG as QRCode } from "qrcode.react";
import { Pencil, Trash2, Check, X, Search, Package, ChevronDown, ChevronUp, ImageOff, Printer, ChevronsUpDown, Camera, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { printLabels, type PrintLabelSize } from "@/lib/print-labels";


interface Variation {
  id: number;
  productId: number;
  size: string;
  sku: string;
  externalSku: string | null;
  quantity: number;
  status: "healthy" | "low" | "zero";
  productCode: string;
  productName: string;
  productColor: string;
  productImageUrl: string | null;
}

interface ProductGroup {
  productId: number;
  productCode: string;
  productName: string;
  productColor: string;
  productImageUrl: string | null;
  variations: Variation[];
}

type LabelSize = "60x40" | "50x25";

const SIZE_CFG: Record<LabelSize, { w: number; h: number; qr: number; label: string }> = {
  "60x40": { w: 238, h: 158, qr: 90, label: "60 × 40 mm" },
  "50x25": { w: 198, h: 98, qr: 58, label: "50 × 25 mm" },
};

function StatusPill({ status }: { status: Variation["status"] }) {
  const cls = {
    healthy: "bg-emerald-600 text-white",
    low: "bg-amber-500 text-white",
    zero: "bg-rose-600 text-white",
  }[status];
  const lbl = { healthy: "OK", low: "Baixo", zero: "Zerado" }[status];
  return (
    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${cls}`}>{lbl}</span>
  );
}

function LabelCard({
  v,
  size,
  onEdit,
  onDelete,
  onPrint,
}: {
  v: Variation;
  size: LabelSize;
  onEdit: (v: Variation) => void;
  onDelete: (id: number) => void;
  onPrint: (v: Variation) => void;
}) {
  const cfg = SIZE_CFG[size];
  const textSm = size === "60x40" ? 9 : 8;
  const textMd = size === "60x40" ? 11 : 9;

  return (
    <div
      className="relative group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-sm hover:shadow-md transition-shadow flex-shrink-0"
      style={{ width: cfg.w, minHeight: cfg.h }}
    >
      <div className="flex items-center gap-2 p-2" style={{ minHeight: cfg.h }}>
        <div className="flex-shrink-0 bg-white p-1 rounded-lg border border-zinc-100">
          <QRCode value={v.sku} size={cfg.qr} />
        </div>

        <div className="flex flex-col gap-0.5 overflow-hidden flex-1">
          <span
            className="font-mono font-bold text-foreground leading-tight break-all"
            style={{ fontSize: textSm }}
          >
            {v.sku}
          </span>
          {size === "60x40" && (
            <span className="text-muted-foreground truncate" style={{ fontSize: 8 }}>
              {v.productName}
            </span>
          )}
          <div className="flex items-center gap-1 flex-wrap mt-0.5">
            <span
              className="bg-zinc-100 dark:bg-zinc-800 text-foreground rounded px-1 font-semibold"
              style={{ fontSize: textSm }}
            >
              Tam {v.size}
            </span>
            <StatusPill status={v.status} />
          </div>
          <span className="font-bold text-foreground mt-0.5" style={{ fontSize: textMd }}>
            {v.quantity} un.
          </span>
          {v.externalSku && (
            <span className="text-muted-foreground truncate" style={{ fontSize: 7 }}>
              Ext: {v.externalSku}
            </span>
          )}
        </div>
      </div>

      <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={() => onPrint(v)}
          className="p-1 rounded-md bg-violet-600 text-white hover:bg-violet-500 shadow"
          title="Imprimir etiqueta"
        >
          <Printer size={11} />
        </button>
        <button
          onClick={() => onEdit(v)}
          className="p-1 rounded-md bg-blue-600 text-white hover:bg-blue-500 shadow"
          title="Editar"
        >
          <Pencil size={11} />
        </button>
        <button
          onClick={() => onDelete(v.id)}
          className="p-1 rounded-md bg-rose-600 text-white hover:bg-rose-500 shadow"
          title="Excluir"
        >
          <Trash2 size={11} />
        </button>
      </div>
    </div>
  );
}

function EditModal({
  v,
  onClose,
  onSaved,
}: {
  v: Variation;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  // Product fields
  const [productName, setProductName] = useState(v.productName);
  const [previewImg, setPreviewImg] = useState<string | null>(v.productImageUrl);
  const [newImageB64, setNewImageB64] = useState<{ data: string; mime: string } | null>(null);

  // Variation fields
  const [sku, setSku] = useState(v.sku);
  const [qty, setQty] = useState(String(v.quantity));
  const [extSku, setExtSku] = useState(v.externalSku ?? "");

  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const result = ev.target?.result as string;
      // result is "data:image/jpeg;base64,XXXX"
      const [header, data] = result.split(",");
      const mime = header.split(":")[1].split(";")[0];
      setNewImageB64({ data, mime });
      setPreviewImg(result);
    };
    reader.readAsDataURL(file);
  }

  async function handleSave() {
    const q = parseInt(qty, 10);
    if (isNaN(q) || q < 0) {
      toast({ title: "Quantidade inválida", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      const calls: Promise<Response>[] = [];

      // 1. Update product name if changed
      if (productName.trim() !== v.productName) {
        calls.push(
          fetch(`/api/products/${v.productId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ name: productName.trim() }),
          })
        );
      }

      // 2. Upload new photo if selected
      if (newImageB64) {
        calls.push(
          fetch(`/api/products/${v.productId}/image`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ imageData: newImageB64.data, mimeType: newImageB64.mime }),
          })
        );
      }

      // 3. Update variation fields
      const varBody: Record<string, unknown> = {};
      if (sku.trim() && sku.trim() !== v.sku) varBody.sku = sku.trim();
      if (q !== v.quantity) varBody.quantity = q;
      const extSkuVal = extSku.trim() || null;
      if (extSkuVal !== (v.externalSku ?? null)) varBody.externalSku = extSkuVal;

      if (Object.keys(varBody).length > 0) {
        calls.push(
          fetch(`/api/variations/${v.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(varBody),
          })
        );
      }

      if (calls.length === 0) {
        onClose();
        return;
      }

      const results = await Promise.all(calls);
      const failed = results.find(r => !r.ok);
      if (failed) {
        const err = await failed.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? "Erro ao salvar");
      }

      toast({ title: "Produto atualizado!" });
      onSaved();
    } catch (err: unknown) {
      toast({ title: "Erro ao salvar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md shadow-2xl max-h-[92dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border sticky top-0 bg-card z-10">
          <h2 className="font-bold text-lg text-foreground">Editar produto</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Photo */}
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Foto do produto</p>
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-xl bg-muted border border-border overflow-hidden flex items-center justify-center flex-shrink-0">
                {previewImg ? (
                  <img src={previewImg} alt="" className="w-full h-full object-cover" />
                ) : (
                  <ImageOff size={28} className="text-muted-foreground opacity-30" />
                )}
              </div>
              <label className="cursor-pointer flex-1">
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-border hover:border-primary/60 transition-colors text-sm text-muted-foreground hover:text-foreground">
                  <Camera size={16} />
                  <span>{previewImg ? "Trocar foto" : "Adicionar foto"}</span>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePhotoChange}
                />
              </label>
            </div>
          </div>

          {/* Product name */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5 block">
              Título do produto
            </label>
            <Input
              value={productName}
              onChange={e => setProductName(e.target.value)}
              placeholder="Nome do produto..."
            />
          </div>

          {/* SKU */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5 block">
              SKU (código interno)
            </label>
            <Input
              value={sku}
              onChange={e => setSku(e.target.value)}
              placeholder="SKU..."
              className="font-mono"
            />
            <p className="text-[10px] text-muted-foreground mt-1">Tamanho: <span className="font-medium text-foreground">{v.size}</span> · Cor: <span className="font-medium text-foreground">{v.productColor}</span></p>
          </div>

          {/* Quantity */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5 block">
              Quantidade em estoque
            </label>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="w-10 h-10 p-0 text-lg flex-shrink-0" onClick={() => setQty(q => String(Math.max(0, parseInt(q, 10) - 1)))}>−</Button>
              <Input
                type="number"
                min="0"
                value={qty}
                onChange={e => setQty(e.target.value)}
                className="text-center text-2xl font-bold"
              />
              <Button variant="outline" size="sm" className="w-10 h-10 p-0 text-lg flex-shrink-0" onClick={() => setQty(q => String(parseInt(q, 10) + 1))}>+</Button>
            </div>
          </div>

          {/* External SKU */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5 block">
              SKU Externo / marketplace (opcional)
            </label>
            <Input
              value={extSku}
              onChange={e => setExtSku(e.target.value)}
              placeholder="Código Shopee, Mercado Livre..."
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 pb-5 flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button className="flex-1" onClick={handleSave} disabled={saving}>
            {saving ? <><Loader2 size={15} className="mr-2 animate-spin" /> Salvando...</> : <><Check size={15} className="mr-1.5" /> Salvar</>}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function InventoryPage() {
  const { toast } = useToast();
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const [labelSize, setLabelSize] = useState<LabelSize>("60x40");
  const [editing, setEditing] = useState<Variation | null>(null);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());

  const { data, isLoading, isError } = useQuery({
    queryKey: ["inventory-v2"],
    queryFn: async (): Promise<Variation[]> => {
      const res = await fetch("/api/variations?page=1&limit=5000", {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Falha ao carregar estoque");
      const json = await res.json();
      return json.items ?? [];
    },
    staleTime: 1000 * 60,
    refetchOnWindowFocus: false,
  });

  function handleEditSaved() {
    qc.invalidateQueries({ queryKey: ["inventory-v2"] });
    setEditing(null);
  }

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/variations/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Erro ao excluir");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inventory-v2"] });
      toast({ title: "Variação excluída" });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao excluir", description: err.message, variant: "destructive" });
    },
  });

  function handleDelete(id: number) {
    if (!confirm("Tem certeza que deseja excluir esta variação?")) return;
    deleteMutation.mutate(id);
  }

  async function handlePrintOne(v: Variation) {
    await printLabels([v], labelSize as PrintLabelSize);
  }

  async function handlePrintGroup(variations: Variation[]) {
    await printLabels(variations, labelSize as PrintLabelSize);
  }

  const groups = useMemo<ProductGroup[]>(() => {
    if (!data) return [];
    const map = new Map<number, ProductGroup>();
    for (const v of data) {
      if (!map.has(v.productId)) {
        map.set(v.productId, {
          productId: v.productId,
          productCode: v.productCode,
          productName: v.productName,
          productColor: v.productColor,
          productImageUrl: v.productImageUrl,
          variations: [],
        });
      }
      map.get(v.productId)!.variations.push(v);
    }
    return Array.from(map.values());
  }, [data]);

  const filtered = useMemo<ProductGroup[]>(() => {
    const q = search.toLowerCase().trim();
    if (!q) return groups;
    return groups
      .map(g => ({
        ...g,
        variations: g.variations.filter(
          v =>
            v.sku.toLowerCase().includes(q) ||
            v.productName.toLowerCase().includes(q) ||
            v.productCode.toLowerCase().includes(q) ||
            v.productColor.toLowerCase().includes(q) ||
            v.size.toLowerCase().includes(q) ||
            (v.externalSku ?? "").toLowerCase().includes(q),
        ),
      }))
      .filter(
        g =>
          g.variations.length > 0 ||
          g.productName.toLowerCase().includes(q) ||
          g.productCode.toLowerCase().includes(q),
      );
  }, [groups, search]);

  function toggleCollapse(id: number) {
    setCollapsed(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allCollapsed = filtered.length > 0 && filtered.every(g => collapsed.has(g.productId));

  function toggleAll() {
    if (allCollapsed) {
      setCollapsed(new Set());
    } else {
      setCollapsed(new Set(filtered.map(g => g.productId)));
    }
  }

  const totalVariations = data?.length ?? 0;

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Painel de Estoque</h1>
          <p className="text-sm text-muted-foreground">
            {groups.length} produto{groups.length !== 1 ? "s" : ""} ·{" "}
            {totalVariations} {totalVariations !== 1 ? "variações" : "variação"}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {filtered.length > 0 && (
            <button
              onClick={toggleAll}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-border bg-card text-muted-foreground hover:text-foreground hover:border-foreground/40 transition-all"
            >
              <ChevronsUpDown size={13} />
              {allCollapsed ? "Expandir todos" : "Recolher todos"}
            </button>
          )}
          <span className="text-xs text-muted-foreground font-medium">Etiqueta:</span>
          {(["60x40", "50x25"] as LabelSize[]).map(s => (
            <button
              key={s}
              onClick={() => setLabelSize(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                labelSize === s
                  ? "bg-primary text-primary-foreground border-primary shadow-sm"
                  : "bg-card text-muted-foreground border-border hover:border-primary/60"
              }`}
            >
              {SIZE_CFG[s].label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar por produto, SKU, cor, tamanho..."
          className="pl-9"
        />
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-24 text-muted-foreground text-sm">
          Carregando estoque...
        </div>
      )}

      {isError && (
        <div className="flex items-center justify-center py-24 text-rose-500 text-sm">
          Erro ao carregar. Recarregue a página.
        </div>
      )}

      {!isLoading && !isError && filtered.length === 0 && (
        <div className="flex flex-col items-center justify-center py-24 gap-3 text-muted-foreground">
          <Package size={48} className="opacity-20" />
          <p className="text-sm">
            {search ? "Nenhum resultado para esta busca." : "Nenhum produto cadastrado."}
          </p>
        </div>
      )}

      <div className="space-y-3">
        {filtered.map(group => {
          const isOpen = !collapsed.has(group.productId);
          const totalQty = group.variations.reduce((s, v) => s + v.quantity, 0);
          const hasZero = group.variations.some(v => v.status === "zero");
          const hasLow = !hasZero && group.variations.some(v => v.status === "low");

          return (
            <div
              key={group.productId}
              className="border border-border rounded-2xl overflow-hidden bg-card shadow-sm"
            >
              <div className="flex items-center gap-3 p-4">
                <button
                  className="flex items-center gap-3 flex-1 text-left hover:opacity-80 transition-opacity min-w-0"
                  onClick={() => toggleCollapse(group.productId)}
                >
                  <div className="flex-shrink-0 w-14 h-14 rounded-xl overflow-hidden bg-muted flex items-center justify-center border border-border">
                    {group.productImageUrl ? (
                      <img
                        src={group.productImageUrl}
                        alt={group.productName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageOff size={22} className="text-muted-foreground opacity-30" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-foreground">{group.productName}</span>
                      <code className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded font-mono">
                        {group.productCode}
                      </code>
                      <span className="text-xs text-muted-foreground">{group.productColor}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-xs text-muted-foreground">
                        {group.variations.length} {group.variations.length !== 1 ? "variações" : "variação"}
                      </span>
                      <span className="text-xs font-bold text-foreground">{totalQty} un. total</span>
                      {hasZero && (
                        <span className="text-xs font-semibold text-rose-500">⚠ Sem estoque</span>
                      )}
                      {hasLow && (
                        <span className="text-xs font-semibold text-amber-500">⚠ Estoque baixo</span>
                      )}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={e => { e.stopPropagation(); handlePrintGroup(group.variations); }}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-colors shadow-sm"
                    title={`Imprimir todas as etiquetas de ${group.productName}`}
                  >
                    <Printer size={13} />
                    <span className="hidden sm:inline">Imprimir</span>
                  </button>
                  <button
                    onClick={() => toggleCollapse(group.productId)}
                    className="text-muted-foreground hover:text-foreground p-1"
                  >
                    {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="border-t border-border px-4 pb-4 pt-3">
                  <div className="flex flex-wrap gap-3">
                    {group.variations.map(v => (
                      <LabelCard
                        key={v.id}
                        v={v}
                        size={labelSize}
                        onEdit={setEditing}
                        onDelete={handleDelete}
                        onPrint={handlePrintOne}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {editing && (
        <EditModal
          v={editing}
          onClose={() => setEditing(null)}
          onSaved={handleEditSaved}
        />
      )}
    </div>
  );
}
