import { useState, useRef, useEffect, useCallback } from "react";
import {
  Printer, XCircle, Zap, RefreshCw, Keyboard, ScanLine,
  CheckCircle2, Package, Search, ChevronRight,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface FoundVariation {
  id: number;
  sku: string;
  size: string;
  quantity: number;
  productName: string;
  productColor: string;
  productCode: string;
  productImageUrl: string | null;
  externalSku: string | null;
}

function buildLabelHtml(v: FoundVariation): string {
  const now = new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Etiqueta — ${v.sku}</title>
  <script src="https://cdn.jsdelivr.net/npm/qrcode/build/qrcode.min.js"><\/script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    @page { size: 100mm 150mm; margin: 0; }
    body { width: 100mm; height: 150mm; font-family: Arial, sans-serif; background: white; overflow: hidden; }

    .label {
      width: 100mm; height: 150mm;
      display: flex; flex-direction: column;
      border: 1px solid #000;
    }

    /* Top strip: store name */
    .header {
      background: #111; color: #fff;
      padding: 2.5mm 4mm;
      display: flex; align-items: center; justify-content: space-between;
    }
    .header-brand { font-size: 11pt; font-weight: 900; letter-spacing: 0.5px; }
    .header-sub { font-size: 7pt; color: #aaa; }

    /* QR + product info side by side */
    .body {
      display: flex; align-items: flex-start;
      padding: 4mm; gap: 4mm; flex: 1;
    }
    .qr-block { flex-shrink: 0; display: flex; flex-direction: column; align-items: center; gap: 1.5mm; }
    .qr-label { font-size: 5pt; color: #777; text-align: center; }

    .info { flex: 1; min-width: 0; }
    .product-name { font-size: 11pt; font-weight: 900; line-height: 1.25; color: #000; }
    .product-color { font-size: 8pt; color: #444; margin-top: 1.5mm; }

    .size-badge {
      display: inline-block;
      margin-top: 3mm;
      background: #111; color: #fff;
      font-size: 20pt; font-weight: 900;
      padding: 1mm 5mm;
      border-radius: 2mm;
      letter-spacing: 1px;
    }

    .divider { border: none; border-top: 1px dashed #ccc; margin: 0 4mm; }

    /* SKU section */
    .sku-block { padding: 3mm 4mm; display: flex; flex-direction: column; gap: 1.5mm; }
    .sku-row { display: flex; align-items: center; gap: 2mm; }
    .sku-badge {
      font-size: 6pt; font-weight: 700; text-transform: uppercase;
      background: #f0f0f0; color: #555;
      padding: 0.5mm 1.5mm; border-radius: 1mm;
      flex-shrink: 0;
    }
    .sku-value { font-size: 8pt; font-family: monospace; font-weight: 700; color: #000; word-break: break-all; }
    .sku-ext { color: #555; font-weight: 400; }

    /* Footer */
    .footer {
      background: #f5f5f5;
      border-top: 1px solid #ddd;
      padding: 2mm 4mm;
      display: flex; justify-content: space-between; align-items: center;
    }
    .footer-date { font-size: 6pt; color: #999; }
    .footer-code { font-size: 6pt; color: #bbb; font-family: monospace; }

    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="label">

    <div class="header">
      <span class="header-brand">GALPÃO 27</span>
      <span class="header-sub">Etiqueta de Expedição</span>
    </div>

    <div class="body">
      <div class="qr-block">
        <canvas id="qr"></canvas>
        <span class="qr-label">Escaneie para<br>identificar</span>
      </div>
      <div class="info">
        <div class="product-name">${v.productName}</div>
        <div class="product-color">${v.productColor}</div>
        <div class="size-badge">${v.size}</div>
      </div>
    </div>

    <hr class="divider">

    <div class="sku-block">
      <div class="sku-row">
        <span class="sku-badge">SKU Interno</span>
        <span class="sku-value">${v.sku}</span>
      </div>
      ${v.externalSku ? `
      <div class="sku-row">
        <span class="sku-badge" style="background:#fff0e6;color:#c05000;">Marketplace</span>
        <span class="sku-value sku-ext">${v.externalSku}</span>
      </div>` : ""}
    </div>

    <div class="footer">
      <span class="footer-date">${now}</span>
      <span class="footer-code">${v.productCode}</span>
    </div>

  </div>
  <script>
    QRCode.toCanvas(document.getElementById('qr'), '${v.sku}', {
      width: 120, margin: 1, errorCorrectionLevel: 'M'
    }, function() {
      window.print();
      window.onafterprint = function() { window.close(); };
    });
  <\/script>
</body>
</html>`;
}

// Scanner mode: exact/first match only
async function scannerLookup(code: string): Promise<FoundVariation | null> {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const r1 = await fetch(`${base}/api/variations/scan?code=${encodeURIComponent(code)}`, { credentials: "include" });
  if (r1.ok) {
    const data = await r1.json();
    if (data?.id) return data as FoundVariation;
  }
  const r2 = await fetch(`${base}/api/variations?search=${encodeURIComponent(code)}&limit=5`, { credentials: "include" });
  if (r2.ok) {
    const list = await r2.json();
    if (Array.isArray(list) && list.length >= 1) {
      const exact = list.find((v: FoundVariation) => v.sku === code || v.externalSku === code);
      return (exact || list[0]) as FoundVariation;
    }
  }
  return null;
}

// Manual mode: return all matches so user can pick
async function manualSearch(query: string): Promise<FoundVariation[]> {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  // Try exact scan first
  const r1 = await fetch(`${base}/api/variations/scan?code=${encodeURIComponent(query)}`, { credentials: "include" });
  if (r1.ok) {
    const data = await r1.json();
    if (data?.id) return [data as FoundVariation];
  }
  // Full search
  const r2 = await fetch(`${base}/api/variations?search=${encodeURIComponent(query)}&limit=30`, { credentials: "include" });
  if (r2.ok) {
    const list = await r2.json();
    if (Array.isArray(list)) return list as FoundVariation[];
  }
  return [];
}

type Stage = "scanning" | "picker" | "confirm" | "success" | "error";

// Group variations by product for the picker
interface ProductGroup {
  productName: string;
  productColor: string;
  productCode: string;
  productImageUrl: string | null;
  variations: FoundVariation[];
}

function groupByProduct(variations: FoundVariation[]): ProductGroup[] {
  const map = new Map<string, ProductGroup>();
  for (const v of variations) {
    const key = `${v.productCode}__${v.productColor}`;
    if (!map.has(key)) {
      map.set(key, {
        productName: v.productName,
        productColor: v.productColor,
        productCode: v.productCode,
        productImageUrl: v.productImageUrl,
        variations: [],
      });
    }
    map.get(key)!.variations.push(v);
  }
  return Array.from(map.values());
}

export default function PrintStationPage() {
  const [scanCode, setScanCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState<Stage>("scanning");
  const [found, setFound] = useState<FoundVariation | null>(null);
  const [pickerGroups, setPickerGroups] = useState<ProductGroup[]>([]);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [printCount, setPrintCount] = useState(0);
  const [inputMode, setInputMode] = useState<"scanner" | "manual">("scanner");

  const inputRef = useRef<HTMLInputElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const { toast } = useToast();

  const refocusScan = useCallback(() => {
    setTimeout(() => inputRef.current?.focus(), 150);
  }, []);

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag !== "BUTTON" && tag !== "INPUT" && stage === "scanning") {
        inputRef.current?.focus();
      }
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, [stage]);

  useEffect(() => {
    if (stage === "confirm") setTimeout(() => confirmBtnRef.current?.focus(), 100);
  }, [stage]);

  useEffect(() => {
    if (stage === "success") {
      const t = setTimeout(() => { setStage("scanning"); refocusScan(); }, 1500);
      return () => clearTimeout(t);
    }
  }, [stage, refocusScan]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanCode.trim();
    if (!code) return;
    setScanCode("");
    setErrorCode(null);
    setLoading(true);

    try {
      if (inputMode === "scanner") {
        const variation = await scannerLookup(code);
        if (!variation) { setErrorCode(code); setStage("error"); return; }
        setFound(variation);
        setStage("confirm");
      } else {
        // Manual: search broadly, show picker if multiple
        const results = await manualSearch(code);
        if (results.length === 0) { setErrorCode(code); setStage("error"); return; }
        if (results.length === 1) { setFound(results[0]); setStage("confirm"); return; }
        // Check for exact SKU/externalSku match → skip picker
        const exact = results.find(v => v.sku === code || v.externalSku === code);
        if (exact) { setFound(exact); setStage("confirm"); return; }
        // Multiple → show picker
        setPickerGroups(groupByProduct(results));
        setStage("picker");
      }
    } catch {
      toast({ title: "Erro de conexão", description: "Verifique a rede.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const selectVariation = (v: FoundVariation) => {
    setFound(v);
    setStage("confirm");
  };

  const handlePrint = () => {
    if (!found) return;
    const w = window.open("", "_blank", "width=400,height=300");
    if (!w) {
      toast({ title: "Pop-up bloqueado", description: "Permita pop-ups para esta página.", variant: "destructive" });
      return;
    }
    w.document.write(buildLabelHtml(found));
    w.document.close();
    setPrintCount(c => c + 1);
    setStage("success");
  };

  const handleBack = () => {
    setFound(null);
    setPickerGroups([]);
    setStage("scanning");
    refocusScan();
  };

  const handleErrorDismiss = () => { setStage("scanning"); setErrorCode(null); refocusScan(); };

  const totalPickerResults = pickerGroups.reduce((s, g) => s + g.variations.length, 0);

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-5">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Printer size={22} className="text-orange-400" />
            Estação de Expedição
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Bipe ou busque pelo nome — confirme a foto — imprima
          </p>
        </div>
        {printCount > 0 && (
          <div className="flex items-center gap-2">
            <Badge className="bg-orange-500/20 text-orange-300 border-orange-500/30 text-sm px-3 py-1">
              {printCount} {printCount === 1 ? "etiqueta" : "etiquetas"}
            </Badge>
            <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-white h-7 px-2"
              onClick={() => { setPrintCount(0); setFound(null); setPickerGroups([]); setStage("scanning"); refocusScan(); }}>
              <RefreshCw size={12} />
            </Button>
          </div>
        )}
      </div>

      {/* ── SCANNING / ERROR ── */}
      {(stage === "scanning" || stage === "error") && (
        <Card className={`border-2 transition-colors ${stage === "error" ? "border-red-500/40 bg-red-500/5" : "border-orange-500/30 bg-orange-500/5"}`}>
          <CardContent className="pt-5 pb-5 space-y-4">
            {/* Mode toggle */}
            <div className="flex items-center gap-2">
              <button type="button"
                onClick={() => { setInputMode("scanner"); refocusScan(); }}
                className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-colors ${inputMode === "scanner" ? "bg-orange-500/20 border-orange-500/40 text-orange-300" : "border-border text-muted-foreground hover:text-white"}`}>
                <ScanLine size={13} /> Scanner
              </button>
              <button type="button"
                onClick={() => { setInputMode("manual"); refocusScan(); }}
                className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-colors ${inputMode === "manual" ? "bg-blue-500/20 border-blue-500/40 text-blue-300" : "border-border text-muted-foreground hover:text-white"}`}>
                <Keyboard size={13} /> Digitar / buscar por nome
              </button>
            </div>

            <form onSubmit={handleLookup} className="space-y-2">
              <div className="flex gap-3">
                <div className="relative flex-1">
                  <input
                    ref={inputRef}
                    type="text"
                    value={scanCode}
                    onChange={e => setScanCode(e.target.value)}
                    placeholder={inputMode === "scanner"
                      ? "Aguardando leitura do código de barras..."
                      : "Nome do produto, SKU ou código..."}
                    autoComplete="off" autoCorrect="off" spellCheck={false}
                    className="w-full bg-background border border-input rounded-md px-4 py-3 text-base font-mono focus:outline-none focus:ring-2 focus:ring-orange-500/40 placeholder:text-muted-foreground/50"
                    disabled={loading}
                  />
                  {loading
                    ? <div className="absolute right-3 top-1/2 -translate-y-1/2"><RefreshCw size={16} className="animate-spin text-orange-400" /></div>
                    : inputMode === "manual" && <div className="absolute right-3 top-1/2 -translate-y-1/2"><Search size={16} className="text-muted-foreground/40" /></div>
                  }
                </div>
                {inputMode === "manual" && (
                  <Button type="submit" disabled={!scanCode.trim() || loading}
                    className="bg-orange-600 hover:bg-orange-700 text-white px-5 h-auto">
                    Buscar
                  </Button>
                )}
              </div>
              {inputMode === "scanner"
                ? <p className="text-xs text-muted-foreground text-center">O leitor envia automaticamente — mantenha o cursor aqui</p>
                : <p className="text-xs text-muted-foreground text-center">Busca por nome, cor, SKU ou código do produto</p>
              }
            </form>

            {stage === "error" && errorCode && (
              <div className="flex items-center justify-between bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
                <div className="flex items-center gap-2">
                  <XCircle size={16} className="text-red-400" />
                  <div>
                    <p className="text-red-300 text-sm font-medium">Nenhum produto encontrado</p>
                    <p className="text-muted-foreground text-xs font-mono mt-0.5">"{errorCode}"</p>
                  </div>
                </div>
                <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-white h-7" onClick={handleErrorDismiss}>
                  Tentar novamente
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── PICKER ── */}
      {stage === "picker" && pickerGroups.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              <span className="text-white font-semibold">{totalPickerResults} variações</span> encontradas — escolha o produto:
            </p>
            <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-white h-7" onClick={handleBack}>
              ← Voltar
            </Button>
          </div>

          {pickerGroups.map((group, gi) => (
            <Card key={gi} className="border-card-border overflow-hidden">
              {/* Product header */}
              <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-card/50">
                {group.productImageUrl ? (
                  <img src={group.productImageUrl} alt="" className="w-12 h-12 object-cover rounded-md flex-shrink-0" />
                ) : (
                  <div className="w-12 h-12 bg-muted/30 rounded-md flex items-center justify-center flex-shrink-0">
                    <Package size={20} className="text-muted-foreground/40" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-white font-semibold text-sm truncate">{group.productName}</p>
                  <p className="text-muted-foreground text-xs">{group.productColor}</p>
                </div>
              </div>

              {/* Size buttons */}
              <div className="p-3">
                <p className="text-xs text-muted-foreground mb-2">Selecione o tamanho:</p>
                <div className="flex flex-wrap gap-2">
                  {group.variations
                    .sort((a, b) => {
                      const order = ["PP", "P", "M", "G", "GG", "XG", "XGG"];
                      const ai = order.indexOf(a.size); const bi = order.indexOf(b.size);
                      if (ai !== -1 && bi !== -1) return ai - bi;
                      return a.size.localeCompare(b.size);
                    })
                    .map(v => (
                      <button
                        key={v.id}
                        onClick={() => selectVariation(v)}
                        className={`flex flex-col items-center px-3 py-2 rounded-lg border transition-all hover:scale-105 active:scale-95 ${v.quantity > 0 ? "border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 text-white" : "border-border bg-muted/20 text-muted-foreground"}`}
                      >
                        <span className="text-base font-bold leading-none">{v.size}</span>
                        <span className={`text-xs mt-1 ${v.quantity > 5 ? "text-green-400" : v.quantity > 0 ? "text-amber-400" : "text-red-400"}`}>
                          {v.quantity} un.
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* ── CONFIRM ── */}
      {stage === "confirm" && found && (
        <Card className="border-2 border-yellow-500/40 bg-yellow-500/5 overflow-hidden">
          <CardContent className="p-0">
            <div className="relative w-full bg-black/20" style={{ height: found.productImageUrl ? 240 : 80 }}>
              {found.productImageUrl ? (
                <img src={found.productImageUrl} alt={found.productName} className="w-full h-full object-contain" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Package size={40} className="text-muted-foreground/30" />
                </div>
              )}
              <div className="absolute top-3 left-3">
                <Badge className="bg-yellow-500/80 text-yellow-900 border-0 text-xs font-bold">
                  ⚠ Confirme antes de imprimir
                </Badge>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <p className="text-white text-xl font-bold leading-tight">{found.productName}</p>
                <p className="text-muted-foreground text-sm mt-1">{found.productColor}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="bg-orange-500/20 text-orange-200 border border-orange-500/30 text-sm font-bold px-3 py-1 rounded-full">TAM {found.size}</span>
                <span className="bg-background border border-border text-muted-foreground text-xs font-mono px-3 py-1 rounded-full">{found.sku}</span>
                {found.externalSku && (
                  <span className="bg-background border border-border text-muted-foreground/70 text-xs font-mono px-3 py-1 rounded-full">Shopee: {found.externalSku}</span>
                )}
                <span className={`text-xs px-3 py-1 rounded-full border ${found.quantity > 5 ? "bg-green-500/10 border-green-500/30 text-green-300" : found.quantity > 0 ? "bg-amber-500/10 border-amber-500/30 text-amber-300" : "bg-red-500/10 border-red-500/30 text-red-300"}`}>
                  Estoque: {found.quantity}
                </span>
              </div>
              <div className="flex gap-3 pt-1">
                <Button ref={confirmBtnRef} onClick={handlePrint}
                  className="flex-1 bg-orange-600 hover:bg-orange-700 text-white font-bold h-12 text-base">
                  <Printer size={18} className="mr-2" /> Imprimir etiqueta
                </Button>
                <Button variant="outline" onClick={handleBack}
                  className="px-5 h-12 border-border text-muted-foreground hover:text-white">
                  Cancelar
                </Button>
              </div>
              <p className="text-xs text-muted-foreground text-center">
                Pressione <kbd className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">Enter</kbd> para imprimir · <kbd className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">Esc</kbd> para cancelar
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── SUCCESS ── */}
      {stage === "success" && found && (
        <Card className="border-2 border-green-500/40 bg-green-500/5">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-center gap-4">
              <div className="relative flex-shrink-0">
                {found.productImageUrl
                  ? <img src={found.productImageUrl} alt="" className="w-20 h-20 object-cover rounded-lg" />
                  : <div className="w-20 h-20 bg-green-500/10 rounded-lg flex items-center justify-center"><CheckCircle2 size={32} className="text-green-400" /></div>
                }
                <div className="absolute -top-2 -right-2 bg-green-500 rounded-full p-0.5">
                  <CheckCircle2 size={16} className="text-white" />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-green-300 text-sm font-medium">Etiqueta enviada!</p>
                <p className="text-white font-bold text-lg leading-tight truncate">{found.productName}</p>
                <p className="text-orange-300 font-semibold text-sm mt-0.5">TAM {found.size} · {found.productColor}</p>
                <p className="text-muted-foreground text-xs font-mono mt-1">{found.sku}</p>
              </div>
            </div>
            <p className="text-center text-xs text-muted-foreground mt-3 animate-pulse">Voltando ao scanner...</p>
          </CardContent>
        </Card>
      )}

      {/* Instruções iniciais */}
      {stage === "scanning" && !errorCode && printCount === 0 && (
        <Card className="border-card-border">
          <CardContent className="pt-4 pb-4 space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Zap size={14} className="text-yellow-400" /> Como funciona
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {[
                { n: 1, t: "Bipe o QR/código ou clique em \"Digitar\" e busque por nome" },
                { n: 2, t: "Se houver vários resultados, escolha o tamanho certo" },
                { n: 3, t: "A foto aparece para confirmar que é o produto certo" },
                { n: 4, t: "Pressione Enter → etiqueta imprime → próximo produto" },
              ].map(({ n, t }) => (
                <div key={n} className="flex items-start gap-2 bg-background/50 rounded-lg p-3">
                  <span className="flex-shrink-0 w-5 h-5 rounded-full bg-orange-500/20 text-orange-300 text-xs font-bold flex items-center justify-center mt-0.5">{n}</span>
                  <p className="text-xs text-muted-foreground leading-snug">{t}</p>
                </div>
              ))}
            </div>
            <div className="p-3 rounded-md bg-blue-500/10 border border-blue-500/20 text-xs text-blue-300">
              <span className="font-semibold">Chrome sem diálogo: </span>
              Acesse <span className="font-mono">chrome://settings/printing</span> → ative impressão automática na impressora padrão.
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
