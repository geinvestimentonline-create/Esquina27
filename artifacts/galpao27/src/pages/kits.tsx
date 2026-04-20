import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { Search, Plus, Trash2, Package, X, ChevronDown, ChevronRight, Printer, ImagePlus, Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { printKitLabels, PrintLabelSize } from "@/lib/print-labels";

interface KitItem {
  id: number;
  variationId: number;
  quantity: number;
  sku: string;
  size: string;
  stockQty: number;
  productName: string;
  productColor: string;
}

interface Kit {
  id: number;
  name: string;
  kitSku: string;
  photoUrl?: string | null;
  createdAt: string;
  items: KitItem[];
}

interface Variation {
  id: number;
  sku: string;
  size: string;
  quantity: number;
  productName: string;
  productColor: string;
}

async function apiFetch(url: string, options: RequestInit = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    credentials: "include",
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.error || "Erro");
  }
  if (res.status === 204) return null;
  return res.json();
}

async function fetchVariations(): Promise<Variation[]> {
  const data = await apiFetch("/api/variations?page=1&limit=5000");
  return (data.items ?? []).map((v: { id: number; sku: string; size: string; quantity: number; productName: string; productColor: string }) => ({
    id: v.id, sku: v.sku, size: v.size, quantity: v.quantity, productName: v.productName, productColor: v.productColor,
  }));
}

async function resizeImageToBase64(file: File, maxPx = 400): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(maxPx / img.width, maxPx / img.height, 1);
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = url;
  });
}

const LABEL_SIZES: { value: PrintLabelSize; label: string }[] = [
  { value: "60x40", label: "60×40" },
  { value: "50x25", label: "50×25" },
  { value: "40x25", label: "40×25" },
];

export default function KitsPage() {
  const { isMaster } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [printPopover, setPrintPopover] = useState<number | null>(null);

  // Form state
  const [formName, setFormName] = useState("");
  const [formSku, setFormSku] = useState("");
  const [formItems, setFormItems] = useState<{ variationId: number; quantity: number; sku: string; productName: string }[]>([]);
  const [formPhoto, setFormPhoto] = useState<string | null>(null);
  const [varSearch, setVarSearch] = useState("");

  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoEditRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const { data: kits = [], isLoading } = useQuery<Kit[]>({
    queryKey: ["kits"],
    queryFn: () => apiFetch("/api/kits"),
  });

  const { data: variations = [] } = useQuery<Variation[]>({
    queryKey: ["all-variations-kits"],
    queryFn: fetchVariations,
    enabled: showForm,
  });

  const createMutation = useMutation({
    mutationFn: () => apiFetch("/api/kits", {
      method: "POST",
      body: JSON.stringify({ name: formName, kitSku: formSku, items: formItems, photoUrl: formPhoto }),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kits"] });
      toast({ title: "Kit criado!" });
      setShowForm(false);
      setFormName(""); setFormSku(""); setFormItems([]); setVarSearch(""); setFormPhoto(null);
    },
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/kits/${id}`, { method: "DELETE" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["kits"] }); toast({ title: "Kit excluído." }); },
    onError: (e: Error) => toast({ title: "Erro ao excluir", description: e.message, variant: "destructive" }),
  });

  const photoMutation = useMutation({
    mutationFn: ({ id, photoUrl }: { id: number; photoUrl: string | null }) =>
      apiFetch(`/api/kits/${id}/photo`, { method: "PATCH", body: JSON.stringify({ photoUrl }) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["kits"] }); toast({ title: "Foto atualizada!" }); },
    onError: (e: Error) => toast({ title: "Erro na foto", description: e.message, variant: "destructive" }),
  });

  const filteredVars = varSearch.trim().length < 2 ? [] : variations.filter(v => {
    const q = varSearch.toLowerCase();
    return v.sku.toLowerCase().includes(q) || v.productName.toLowerCase().includes(q) || v.size.toLowerCase().includes(q);
  }).slice(0, 20);

  function addItem(v: Variation) {
    if (formItems.find(i => i.variationId === v.id)) return;
    setFormItems(prev => [...prev, { variationId: v.id, quantity: 1, sku: v.sku, productName: v.productName }]);
    setVarSearch("");
  }

  function removeItem(variationId: number) {
    setFormItems(prev => prev.filter(i => i.variationId !== variationId));
  }

  function updateItemQty(variationId: number, qty: number) {
    setFormItems(prev => prev.map(i => i.variationId === variationId ? { ...i, quantity: qty } : i));
  }

  function toggleExpand(id: number) {
    setExpanded(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  async function handlePhotoFile(file: File, kitId?: number) {
    try {
      const base64 = await resizeImageToBase64(file);
      if (kitId !== undefined) {
        photoMutation.mutate({ id: kitId, photoUrl: base64 });
      } else {
        setFormPhoto(base64);
      }
    } catch {
      toast({ title: "Erro ao processar imagem", variant: "destructive" });
    }
  }

  function doPrint(kit: Kit, size: PrintLabelSize) {
    const desc = kit.items.map(i => `${i.quantity}x ${i.sku}`).join(" + ");
    printKitLabels([{ kitSku: kit.kitSku, name: kit.name, itemsDescription: desc }], size);
    setPrintPopover(null);
  }

  const filtered = kits.filter(k => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return k.name.toLowerCase().includes(q) || k.kitSku.toLowerCase().includes(q);
  });

  if (!isMaster) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-muted-foreground text-sm">
        Acesso restrito ao administrador.
      </div>
    );
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      {/* Delete confirmation */}
      <AlertDialog open={deleteId !== null} onOpenChange={open => { if (!open) setDeleteId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir kit?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação é irreversível. O kit será removido permanentemente, mas os produtos e estoques não serão afetados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={() => { if (deleteId !== null) { deleteMutation.mutate(deleteId); setDeleteId(null); } }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Kits</h1>
          <p className="text-muted-foreground text-sm">Defina kits com múltiplos SKUs. A baixa desconta cada componente automaticamente.</p>
        </div>
        <Button onClick={() => setShowForm(v => !v)} size="sm">
          <Plus size={14} className="mr-1.5" />
          Novo kit
        </Button>
      </div>

      {/* Create form */}
      {showForm && (
        <div className="bg-card border border-card-border rounded-xl p-4 space-y-4">
          <p className="text-sm font-semibold text-foreground">Criar novo kit</p>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-sm">Nome do kit</Label>
              <Input value={formName} onChange={e => setFormName(e.target.value)} placeholder="Ex: Kit Escorredor 3x20" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm">SKU do kit</Label>
              <Input
                value={formSku}
                onChange={e => setFormSku(e.target.value.toUpperCase())}
                placeholder="Ex: KIT-ESC-3X20"
                className="font-mono"
              />
            </div>
          </div>

          {/* Photo upload */}
          <div className="space-y-1.5">
            <Label className="text-sm">Foto do kit (opcional)</Label>
            <div className="flex items-center gap-3">
              {formPhoto ? (
                <div className="relative w-20 h-20 rounded-lg overflow-hidden border border-border flex-shrink-0">
                  <img src={formPhoto} alt="preview" className="w-full h-full object-cover" />
                  <button
                    onClick={() => setFormPhoto(null)}
                    className="absolute top-0.5 right-0.5 bg-black/60 rounded-full p-0.5 text-white hover:bg-red-600 transition-colors"
                  >
                    <X size={10} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="w-20 h-20 rounded-lg border-2 border-dashed border-border hover:border-primary transition-colors flex flex-col items-center justify-center gap-1 text-muted-foreground hover:text-primary"
                >
                  <Camera size={20} />
                  <span className="text-[10px]">Adicionar</span>
                </button>
              )}
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) handlePhotoFile(f); e.target.value = ""; }}
              />
              {!formPhoto && (
                <p className="text-xs text-muted-foreground">Adicione uma foto do produto para facilitar a identificação visual do kit.</p>
              )}
            </div>
          </div>

          {/* Component search */}
          <div className="space-y-1.5">
            <Label className="text-sm">Componentes do kit</Label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                className="pl-9"
                placeholder="Buscar SKU ou produto para adicionar..."
                value={varSearch}
                onChange={e => setVarSearch(e.target.value)}
              />
              {filteredVars.length > 0 && (
                <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {filteredVars.map(v => (
                    <button
                      key={v.id}
                      type="button"
                      className="w-full text-left px-3 py-2 text-xs hover:bg-muted transition-colors border-b border-border/40 last:border-0"
                      onClick={() => addItem(v)}
                    >
                      <span className="font-mono text-indigo-300">{v.sku}</span>
                      <span className="text-muted-foreground ml-2">{v.productName} — TAM: {v.size}</span>
                      <span className="text-green-400 ml-2">({v.quantity} em estoque)</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">Digite pelo menos 2 caracteres para buscar</p>
          </div>

          {formItems.length > 0 && (
            <div className="space-y-2">
              {formItems.map(item => (
                <div key={item.variationId} className="flex items-center gap-3 bg-muted/20 rounded-lg px-3 py-2">
                  <span className="font-mono text-indigo-300 text-xs flex-1">{item.sku}</span>
                  <span className="text-xs text-muted-foreground truncate max-w-32">{item.productName}</span>
                  <div className="flex items-center gap-1.5">
                    <Label className="text-xs text-muted-foreground whitespace-nowrap">Qtd/kit:</Label>
                    <Input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={e => updateItemQty(item.variationId, parseInt(e.target.value) || 1)}
                      className="h-6 w-14 text-xs py-0 text-center"
                    />
                  </div>
                  <button onClick={() => removeItem(item.variationId)} className="text-muted-foreground hover:text-red-400 transition-colors">
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-2 justify-end">
            <Button variant="outline" size="sm" onClick={() => { setShowForm(false); setFormName(""); setFormSku(""); setFormItems([]); setFormPhoto(null); }}>
              Cancelar
            </Button>
            <Button
              size="sm"
              disabled={!formName || !formSku || formItems.length === 0 || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? "Salvando..." : "Salvar kit"}
            </Button>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar kit..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {/* Kit list */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground text-sm">Carregando...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground text-sm">
          <Package size={36} className="mx-auto mb-3 opacity-20" />
          <p>{search ? "Nenhum kit encontrado." : "Nenhum kit cadastrado ainda."}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(kit => (
            <div key={kit.id} className="bg-card border border-card-border rounded-xl overflow-hidden">
              <div
                className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-muted/20 transition-colors"
                onClick={() => toggleExpand(kit.id)}
              >
                {expanded.has(kit.id) ? <ChevronDown size={14} className="text-muted-foreground flex-shrink-0" /> : <ChevronRight size={14} className="text-muted-foreground flex-shrink-0" />}

                {/* Kit thumbnail */}
                {kit.photoUrl ? (
                  <img
                    src={kit.photoUrl}
                    alt={kit.name}
                    className="w-10 h-10 rounded-lg object-cover flex-shrink-0 border border-border/40"
                    onClick={e => e.stopPropagation()}
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-muted/30 border border-border/30 flex items-center justify-center flex-shrink-0">
                    <Package size={16} className="text-muted-foreground/40" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground">{kit.name}</p>
                  <p className="text-xs font-mono text-indigo-300">{kit.kitSku}</p>
                </div>
                <span className="text-xs text-muted-foreground hidden sm:block">{kit.items.length} componente{kit.items.length !== 1 ? "s" : ""}</span>

                {/* Print button with size popover */}
                <div className="relative" onClick={e => e.stopPropagation()}>
                  <button
                    title="Imprimir etiqueta do kit"
                    onClick={() => setPrintPopover(printPopover === kit.id ? null : kit.id)}
                    className="text-muted-foreground hover:text-orange-400 transition-colors p-1 rounded"
                  >
                    <Printer size={14} />
                  </button>
                  {printPopover === kit.id && (
                    <div className="absolute right-0 top-8 z-50 bg-popover border border-border rounded-lg shadow-xl p-2 flex flex-col gap-1 min-w-[110px]">
                      <p className="text-[10px] text-muted-foreground px-1 pb-1 font-medium uppercase tracking-wider">Tamanho</p>
                      {LABEL_SIZES.map(s => (
                        <button
                          key={s.value}
                          className="text-xs text-left px-2.5 py-1.5 rounded hover:bg-muted transition-colors font-mono text-foreground"
                          onClick={() => doPrint(kit, s.value)}
                        >
                          {s.label} mm
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  onClick={e => { e.stopPropagation(); setDeleteId(kit.id); }}
                  className="text-muted-foreground hover:text-red-400 transition-colors p-1 rounded"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              {expanded.has(kit.id) && (
                <div className="border-t border-border/50">
                  {/* Photo edit row */}
                  <div className="px-4 py-3 flex items-center gap-3 border-b border-border/30">
                    {kit.photoUrl ? (
                      <img src={kit.photoUrl} alt={kit.name} className="w-16 h-16 rounded-lg object-cover border border-border/40" />
                    ) : (
                      <div className="w-16 h-16 rounded-lg bg-muted/20 border-2 border-dashed border-border/40 flex items-center justify-center">
                        <ImagePlus size={20} className="text-muted-foreground/30" />
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-medium text-foreground mb-1">Foto do kit</p>
                      <button
                        type="button"
                        className="text-xs text-primary hover:underline"
                        onClick={() => photoEditRefs.current[kit.id]?.click()}
                      >
                        {kit.photoUrl ? "Trocar foto" : "Adicionar foto"}
                      </button>
                      {kit.photoUrl && (
                        <button
                          type="button"
                          className="text-xs text-red-400 hover:underline ml-3"
                          onClick={() => photoMutation.mutate({ id: kit.id, photoUrl: null })}
                        >
                          Remover
                        </button>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        ref={el => { photoEditRefs.current[kit.id] = el; }}
                        onChange={e => { const f = e.target.files?.[0]; if (f) handlePhotoFile(f, kit.id); e.target.value = ""; }}
                      />
                    </div>
                  </div>

                  {/* Items */}
                  <div className="divide-y divide-border/30">
                    {kit.items.map(item => (
                      <div key={item.id} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                        <span className="font-mono text-indigo-300 w-40 truncate">{item.sku}</span>
                        <span className="text-muted-foreground flex-1 truncate">{item.productName} · TAM: {item.size}</span>
                        <span className="font-semibold text-foreground">{item.quantity}× por kit</span>
                        <span className={item.stockQty === 0 ? "text-red-400" : item.stockQty <= 5 ? "text-amber-400" : "text-green-400"}>
                          {item.stockQty} em estoque
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
