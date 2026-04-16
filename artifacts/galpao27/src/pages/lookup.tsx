import { useState, useRef, useEffect } from "react";
import { flushSync } from "react-dom";
import { Search, Camera, CameraOff, Package, CheckCircle, AlertTriangle, XCircle, ScanLine, User, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useListAllVariations } from "@workspace/api-client-react";
import { printLabels, type PrintLabelSize } from "@/lib/print-labels";

interface FoundVariation {
  id: number;
  sku: string;
  externalSku: string | null;
  size: string;
  quantity: number;
  status: string;
  productName: string;
  productColor: string;
  productCode: string;
  productImageUrl: string | null;
  costPriceCents?: number;
  salePriceCents?: number;
}

function StockBadge({ qty, status }: { qty: number; status: string }) {
  if (status === "zero" || qty === 0)
    return <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/20 border border-red-500/40 text-red-300 text-sm font-semibold"><XCircle size={14} /> Sem estoque</span>;
  if (status === "low")
    return <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-sm font-semibold"><AlertTriangle size={14} /> Estoque baixo</span>;
  return <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-500/20 border border-green-500/40 text-green-300 text-sm font-semibold"><CheckCircle size={14} /> OK</span>;
}

function ResultCard({ result, onBack }: { result: FoundVariation; onBack: () => void }) {
  const [printSize, setPrintSize] = useState<PrintLabelSize>("60x40");
  const [printing, setPrinting] = useState(false);

  async function handlePrint() {
    setPrinting(true);
    try {
      await printLabels(
        [{
          sku: result.sku,
          size: result.size,
          productName: result.productName,
          productColor: result.productColor,
          quantity: result.quantity,
          externalSku: result.externalSku,
        }],
        printSize
      );
    } finally {
      setPrinting(false);
    }
  }

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="flex items-center gap-4 p-5 border-b border-border">
        <div className="w-16 h-16 rounded-lg bg-muted overflow-hidden flex-shrink-0">
          {result.productImageUrl ? (
            <img src={result.productImageUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Package size={24} className="text-muted-foreground" />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white font-bold text-lg leading-tight">{result.productName}</p>
          <p className="text-muted-foreground text-sm">{result.productColor} · Tam. {result.size}</p>
          <p className="text-xs text-muted-foreground mt-0.5">#{result.productCode}</p>
        </div>
      </div>

      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground mb-0.5">SKU</p>
            <p className="font-mono text-indigo-300 font-semibold text-sm">{result.sku}</p>
            {result.externalSku && (
              <p className="font-mono text-muted-foreground text-xs mt-0.5">Ext: {result.externalSku}</p>
            )}
          </div>
          <StockBadge qty={result.quantity} status={result.status} />
        </div>

        <div className="bg-muted/20 border border-border rounded-lg p-4 text-center">
          <p className="text-xs text-muted-foreground mb-1">Quantidade em estoque</p>
          <p className={`text-5xl font-black ${result.quantity === 0 ? "text-red-400" : result.quantity <= 5 ? "text-amber-400" : "text-green-300"}`}>
            {result.quantity}
          </p>
          <p className="text-xs text-muted-foreground mt-1">unidades</p>
        </div>

        {/* Print section */}
        <div className="border border-border rounded-lg p-3 space-y-2.5">
          <p className="text-xs font-semibold text-muted-foreground">Imprimir etiqueta QR</p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Tamanho:</span>
            {(["60x40", "50x25"] as PrintLabelSize[]).map(s => (
              <button
                key={s}
                onClick={() => setPrintSize(s)}
                className={`px-2.5 py-1 rounded-md text-xs font-bold border transition-all ${
                  printSize === s
                    ? "bg-violet-600 text-white border-violet-600"
                    : "text-muted-foreground border-border hover:border-violet-500/60"
                }`}
              >
                {s === "60x40" ? "60 × 40 mm" : "50 × 25 mm"}
              </button>
            ))}
          </div>
          <Button
            onClick={handlePrint}
            disabled={printing}
            className="w-full bg-violet-600 hover:bg-violet-500 text-white"
          >
            <Printer size={15} className="mr-2" />
            {printing ? "Abrindo..." : "Imprimir etiqueta"}
          </Button>
        </div>

        <Button variant="outline" className="w-full" onClick={onBack}>
          Nova consulta
        </Button>
      </div>
    </div>
  );
}

export default function LookupPage() {
  const [mode, setMode] = useState<"sku" | "name">("sku");

  // SKU mode state
  const [query, setQuery] = useState("");
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FoundVariation | null>(null);
  const [notFound, setNotFound] = useState(false);

  // Name mode state
  const [nameInput, setNameInput] = useState("");
  const [nameSearch, setNameSearch] = useState("");
  const [nameResult, setNameResult] = useState<FoundVariation | null>(null);

  const html5QrcodeRef = useRef<unknown>(null);
  const { toast } = useToast();

  // Debounce name search
  useEffect(() => {
    const t = setTimeout(() => setNameSearch(nameInput), 350);
    return () => clearTimeout(t);
  }, [nameInput]);

  // Name search results
  const { data: nameResults, isLoading: nameLoading } = useListAllVariations(
    { search: nameSearch || undefined, limit: 50, page: 1 },
    { query: { enabled: mode === "name" && nameSearch.trim().length >= 2 } }
  );

  async function startCamera() {
    // flushSync shows the div immediately before the scanner initializes
    flushSync(() => setScanning(true));
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("lookup-qr-reader", {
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
        (decoded: string) => { stopCamera(); setQuery(decoded); lookup(decoded); },
        () => {}
      );

      // After starting, try to enable continuous autofocus silently (no error if unsupported)
      try {
        const stream = (scanner as unknown as { mediaStream?: MediaStream }).mediaStream;
        const track = stream?.getVideoTracks?.()?.[0];
        if (track) await track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] });
      } catch { /* ignored */ }

    } catch {
      toast({ title: "Câmera não disponível", description: "Verifique as permissões do navegador.", variant: "destructive" });
      setScanning(false);
    }
  }

  async function stopCamera() {
    const scanner = html5QrcodeRef.current as { stop: () => Promise<void>; clear: () => void } | null;
    if (scanner) {
      try { await scanner.stop(); scanner.clear(); } catch {}
      html5QrcodeRef.current = null;
    }
    setScanning(false);
  }

  async function lookup(code: string) {
    if (!code.trim()) return;
    setLoading(true);
    setNotFound(false);
    setResult(null);
    try {
      const res = await fetch(`/api/variations/scan?code=${encodeURIComponent(code.trim())}`, { credentials: "include" });
      if (!res.ok) { setNotFound(true); return; }
      setResult(await res.json());
    } catch {
      toast({ title: "Erro ao buscar", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  function resetSku() {
    setQuery(""); setResult(null); setNotFound(false);
  }

  function resetName() {
    setNameInput(""); setNameSearch(""); setNameResult(null);
  }

  function switchMode(m: "sku" | "name") {
    setMode(m);
    if (scanning) stopCamera();
  }

  return (
    <div className="p-6 max-w-lg mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <ScanLine size={22} className="text-indigo-400" /> Consulta de Produto
        </h1>
        <p className="text-muted-foreground text-sm mt-0.5">
          Consultar saldo sem registrar movimentação
        </p>
      </div>

      {/* Mode tabs */}
      <div className="flex rounded-lg border border-border overflow-hidden">
        <button
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors ${mode === "sku" ? "bg-indigo-600 text-white" : "text-muted-foreground hover:text-foreground hover:bg-muted/40"}`}
          onClick={() => switchMode("sku")}
        >
          <ScanLine size={15} /> Por SKU / Código
        </button>
        <button
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors ${mode === "name" ? "bg-indigo-600 text-white" : "text-muted-foreground hover:text-foreground hover:bg-muted/40"}`}
          onClick={() => switchMode("name")}
        >
          <User size={15} /> Por Nome
        </button>
      </div>

      {/* SKU MODE */}
      {mode === "sku" && (
        <>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9 text-base h-12"
                placeholder="Digite o SKU ou código..."
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") lookup(query); }}
                autoFocus
              />
            </div>
            <Button onClick={() => lookup(query)} className="h-12 px-5" disabled={loading}>
              {loading ? "..." : "Buscar"}
            </Button>
            <Button variant="outline" className="h-12 px-3" onClick={scanning ? stopCamera : startCamera}>
              {scanning ? <CameraOff size={18} /> : <Camera size={18} />}
            </Button>
          </div>

          <div className={scanning ? "block" : "hidden"}>
            <div id="lookup-qr-reader" className="w-full rounded-xl overflow-hidden border border-border" />
            <Button variant="outline" size="sm" onClick={stopCamera} className="mt-2 w-full">
              Cancelar câmera
            </Button>
          </div>

          {notFound && (
            <div className="bg-red-900/20 border border-red-600/30 rounded-xl p-5 text-center space-y-2">
              <XCircle size={36} className="text-red-400 mx-auto" />
              <p className="text-white font-semibold">Produto não encontrado</p>
              <p className="text-muted-foreground text-sm">Código: <span className="font-mono text-red-300">{query}</span></p>
              <Button variant="outline" size="sm" onClick={resetSku}>Limpar</Button>
            </div>
          )}

          {result && <ResultCard result={result} onBack={resetSku} />}

          {!result && !notFound && !loading && (
            <div className="text-center py-12 text-muted-foreground">
              <ScanLine size={40} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm">Escaneie ou digite um SKU para consultar</p>
            </div>
          )}
        </>
      )}

      {/* NAME MODE */}
      {mode === "name" && (
        <>
          {nameResult ? (
            <ResultCard result={nameResult} onBack={resetName} />
          ) : (
            <>
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9 text-base h-12"
                  placeholder="Digite o nome do produto..."
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                  autoFocus
                />
              </div>

              {nameInput.trim().length >= 2 && (
                <>
                  {nameLoading && (
                    <div className="text-center py-8 text-muted-foreground text-sm">Buscando...</div>
                  )}

                  {!nameLoading && nameResults && nameResults.items.length === 0 && (
                    <div className="bg-red-900/20 border border-red-600/30 rounded-xl p-5 text-center space-y-1">
                      <XCircle size={32} className="text-red-400 mx-auto" />
                      <p className="text-white font-semibold text-sm">Nenhum produto encontrado</p>
                      <p className="text-muted-foreground text-xs">Tente outro nome ou código</p>
                    </div>
                  )}

                  {!nameLoading && nameResults && nameResults.items.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs text-muted-foreground">{nameResults.total} resultado{nameResults.total !== 1 ? "s" : ""} encontrado{nameResults.total !== 1 ? "s" : ""}</p>
                      <div className="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1">
                        {(nameResults.items as FoundVariation[]).map(item => (
                          <button
                            key={item.id}
                            onClick={() => setNameResult(item)}
                            className="w-full text-left bg-card border border-border rounded-lg px-4 py-3 hover:border-indigo-500/50 hover:bg-indigo-950/20 transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-md bg-muted overflow-hidden flex-shrink-0">
                                {item.productImageUrl ? (
                                  <img src={item.productImageUrl} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center">
                                    <Package size={16} className="text-muted-foreground" />
                                  </div>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-white truncate">{item.productName}</p>
                                <p className="text-xs text-muted-foreground">{item.productColor} · Tam. {item.size} · #{item.productCode}</p>
                              </div>
                              <div className="flex-shrink-0">
                                <span className={`text-sm font-bold ${item.quantity === 0 ? "text-red-400" : item.quantity <= 5 ? "text-amber-400" : "text-green-300"}`}>
                                  {item.quantity} un.
                                </span>
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {nameInput.trim().length < 2 && (
                <div className="text-center py-12 text-muted-foreground">
                  <User size={40} className="mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Digite pelo menos 2 caracteres para buscar</p>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
