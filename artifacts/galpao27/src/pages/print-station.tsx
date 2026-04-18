import { useState, useRef, useEffect, useCallback } from "react";
import { Printer, Package, CheckCircle, XCircle, Zap, RefreshCw } from "lucide-react";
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
  const qrData = v.sku;
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Etiqueta — ${v.sku}</title>
  <script src="https://cdn.jsdelivr.net/npm/qrcode/build/qrcode.min.js"><\/script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    @page { size: 60mm 40mm; margin: 0; }
    body { width: 60mm; height: 40mm; font-family: Arial, sans-serif; background: white; overflow: hidden; }
    .label {
      width: 60mm; height: 40mm;
      display: flex; align-items: center;
      padding: 2mm; gap: 2mm;
      border: 1px solid #ccc;
    }
    canvas { flex-shrink: 0; }
    .info { flex: 1; min-width: 0; }
    .name { font-size: 7pt; font-weight: bold; line-height: 1.2; max-height: 9mm; overflow: hidden; }
    .color { font-size: 5.5pt; color: #555; margin-top: 0.5mm; }
    .size { font-size: 8pt; font-weight: bold; margin-top: 0.5mm; }
    .sku { font-size: 5pt; font-family: monospace; margin-top: 0.5mm; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ext-sku { font-size: 4.5pt; color: #777; font-family: monospace; margin-top: 0.3mm; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="label">
    <canvas id="qr" width="76" height="76"></canvas>
    <div class="info">
      <div class="name">${v.productName}</div>
      <div class="color">${v.productColor}</div>
      <div class="size">TAM: ${v.size}</div>
      <div class="sku">${v.sku}</div>
      ${v.externalSku ? `<div class="ext-sku">Shopee: ${v.externalSku}</div>` : ""}
    </div>
  </div>
  <script>
    QRCode.toCanvas(document.getElementById('qr'), '${qrData}', {
      width: 76, margin: 1, errorCorrectionLevel: 'M'
    }, function() {
      window.print();
      window.onafterprint = function() { window.close(); };
    });
  <\/script>
</body>
</html>`;
}

async function lookupVariation(code: string): Promise<FoundVariation | null> {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");

  // Try exact scan endpoint first
  const r1 = await fetch(`${base}/api/variations/scan?code=${encodeURIComponent(code)}`, {
    credentials: "include",
  });
  if (r1.ok) {
    const data = await r1.json();
    if (data && data.id) return data as FoundVariation;
  }

  // Fallback: search endpoint
  const r2 = await fetch(`${base}/api/variations?search=${encodeURIComponent(code)}&limit=5`, {
    credentials: "include",
  });
  if (r2.ok) {
    const list = await r2.json();
    if (Array.isArray(list) && list.length === 1) return list[0] as FoundVariation;
    if (Array.isArray(list) && list.length > 1) {
      // Return first exact sku match or first result
      const exact = list.find((v: FoundVariation) => v.sku === code || v.externalSku === code);
      return (exact || list[0]) as FoundVariation;
    }
  }

  return null;
}

export default function PrintStationPage() {
  const [scanCode, setScanCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastPrinted, setLastPrinted] = useState<FoundVariation | null>(null);
  const [printCount, setPrintCount] = useState(0);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  // Keep input focused always
  const refocusInput = useCallback(() => {
    setTimeout(() => inputRef.current?.focus(), 120);
  }, []);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Click anywhere on page refocuses scanner input
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.tagName !== "BUTTON") {
        inputRef.current?.focus();
      }
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, []);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanCode.trim();
    if (!code) return;
    setScanCode("");
    setErrorCode(null);
    setLoading(true);

    try {
      const variation = await lookupVariation(code);
      if (!variation) {
        setErrorCode(code);
        toast({ title: "Produto não encontrado", description: `Código: ${code}`, variant: "destructive" });
        refocusInput();
        return;
      }

      // Open print window
      const w = window.open("", "_blank", "width=400,height=300");
      if (!w) {
        toast({ title: "Erro", description: "Pop-up bloqueado. Permita pop-ups para esta página.", variant: "destructive" });
        refocusInput();
        return;
      }
      w.document.write(buildLabelHtml(variation));
      w.document.close();

      setLastPrinted(variation);
      setPrintCount(c => c + 1);
    } catch {
      toast({ title: "Erro de conexão", description: "Verifique a rede e tente novamente.", variant: "destructive" });
    } finally {
      setLoading(false);
      refocusInput();
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Printer size={22} className="text-orange-400" />
            Estação de Expedição
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Bipe o produto — a etiqueta imprime automaticamente
          </p>
        </div>
        {printCount > 0 && (
          <Badge className="bg-orange-500/20 text-orange-300 border-orange-500/30 text-base px-4 py-1.5">
            {printCount} {printCount === 1 ? "etiqueta" : "etiquetas"} impressas
          </Badge>
        )}
      </div>

      {/* Scanner input */}
      <Card className="border-orange-500/30 bg-orange-500/5">
        <CardContent className="pt-5 pb-5">
          <form onSubmit={handleScan} className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <input
                  ref={inputRef}
                  type="text"
                  value={scanCode}
                  onChange={e => setScanCode(e.target.value)}
                  placeholder="Aguardando leitura do código de barras..."
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="w-full bg-background border border-input rounded-md px-4 py-3 text-base font-mono focus:outline-none focus:ring-2 focus:ring-orange-500/50 placeholder:text-muted-foreground/50"
                  disabled={loading}
                />
                {loading && (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    <RefreshCw size={18} className="animate-spin text-orange-400" />
                  </div>
                )}
              </div>
              <Button
                type="submit"
                disabled={!scanCode.trim() || loading}
                className="bg-orange-600 hover:bg-orange-700 text-white px-5 py-3 h-auto"
              >
                <Printer size={18} />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground text-center">
              O leitor de código de barras envia automaticamente — não precisa clicar
            </p>
          </form>
        </CardContent>
      </Card>

      {/* Status: erro */}
      {errorCode && !loading && (
        <Card className="border-red-500/30 bg-red-500/5">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <XCircle size={20} className="text-red-400 flex-shrink-0" />
              <div>
                <p className="text-red-300 font-medium text-sm">Produto não encontrado</p>
                <p className="text-muted-foreground text-xs mt-0.5 font-mono">{errorCode}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Status: último impresso */}
      {lastPrinted && !loading && !errorCode && (
        <Card className="border-green-500/30 bg-green-500/5">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <CheckCircle size={20} className="text-green-400 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-green-300 font-medium text-sm">Etiqueta enviada para impressão</p>
                <p className="text-white font-semibold text-base mt-0.5 truncate">{lastPrinted.productName}</p>
                <div className="flex items-center gap-3 mt-1 flex-wrap">
                  <span className="text-muted-foreground text-xs">{lastPrinted.productColor}</span>
                  <span className="text-xs font-bold text-orange-300">TAM {lastPrinted.size}</span>
                  <span className="text-xs font-mono text-muted-foreground">{lastPrinted.sku}</span>
                  {lastPrinted.externalSku && (
                    <span className="text-xs text-muted-foreground/70 font-mono">Shopee: {lastPrinted.externalSku}</span>
                  )}
                </div>
              </div>
              {lastPrinted.productImageUrl && (
                <img
                  src={lastPrinted.productImageUrl}
                  alt=""
                  className="w-14 h-14 object-cover rounded-md flex-shrink-0 opacity-80"
                />
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Instruções */}
      {!lastPrinted && !errorCode && (
        <Card className="border-card-border">
          <CardContent className="pt-5 pb-5 space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Zap size={15} className="text-yellow-400" /> Como usar
            </h3>
            <ol className="space-y-2 text-sm text-muted-foreground list-none">
              {[
                "Conecte o leitor de código de barras ao computador via USB",
                "Esta página fica aberta — mantenha o foco aqui",
                "Bipe o código do produto na etiqueta ou na embalagem",
                "A janela de impressão abre automaticamente",
                "Pressione Enter ou clique em Imprimir para confirmar",
                "Pronto — bipe o próximo produto",
              ].map((step, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="flex-shrink-0 w-5 h-5 rounded-full bg-orange-500/20 text-orange-300 text-xs font-bold flex items-center justify-center mt-0.5">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
            <div className="mt-3 p-3 rounded-md bg-blue-500/10 border border-blue-500/20 text-xs text-blue-300 space-y-1">
              <p className="font-semibold">Dica para impressão sem diálogo (Chrome):</p>
              <p>Acesse <span className="font-mono">chrome://settings/printing</span> → ative "Usar impressora padrão sem confirmar". Assim basta bipar e a etiqueta imprime direto.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Botão reiniciar contagem */}
      {printCount > 0 && (
        <div className="flex justify-center">
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-white"
            onClick={() => { setPrintCount(0); setLastPrinted(null); setErrorCode(null); refocusInput(); }}
          >
            <RefreshCw size={13} className="mr-1.5" /> Reiniciar contagem
          </Button>
        </div>
      )}

      {/* Foto do produto em destaque se existir */}
      {lastPrinted?.productImageUrl && (
        <div className="flex justify-center opacity-30">
          <img
            src={lastPrinted.productImageUrl}
            alt=""
            className="w-32 h-32 object-cover rounded-xl"
          />
        </div>
      )}
    </div>
  );
}
