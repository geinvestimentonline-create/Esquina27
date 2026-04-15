import { useState, useRef } from "react";
import { Search, Camera, CameraOff, Package, CheckCircle, AlertTriangle, XCircle, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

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

export default function LookupPage() {
  const [query, setQuery] = useState("");
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FoundVariation | null>(null);
  const [notFound, setNotFound] = useState(false);
  const scannerRef = useRef<HTMLDivElement>(null);
  const html5QrcodeRef = useRef<unknown>(null);
  const { toast } = useToast();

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

  async function startCamera() {
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("lookup-qr-reader");
      html5QrcodeRef.current = scanner;
      setScanning(true);
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decoded) => {
          stopCamera();
          setQuery(decoded);
          lookup(decoded);
        },
        () => {}
      );
    } catch {
      toast({ title: "Câmera não disponível", variant: "destructive" });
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

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "Enter") lookup(query);
  }

  function reset() {
    setQuery(""); setResult(null); setNotFound(false);
  }

  return (
    <div className="p-6 max-w-lg mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <ScanLine size={22} className="text-indigo-400" /> Consulta de SKU
        </h1>
        <p className="text-muted-foreground text-sm mt-0.5">
          Escanear ou digitar SKU para consultar o saldo sem registrar movimentação
        </p>
      </div>

      {/* Search bar */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9 text-base h-12"
            placeholder="Digite o SKU ou código..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKey}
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

      {/* Camera reader */}
      <div ref={scannerRef} className={scanning ? "block" : "hidden"}>
        <div id="lookup-qr-reader" className="w-full rounded-xl overflow-hidden border border-border" />
        <Button variant="outline" size="sm" onClick={stopCamera} className="mt-2 w-full">
          Cancelar câmera
        </Button>
      </div>

      {/* Not found */}
      {notFound && (
        <div className="bg-red-900/20 border border-red-600/30 rounded-xl p-5 text-center space-y-2">
          <XCircle size={36} className="text-red-400 mx-auto" />
          <p className="text-white font-semibold">Produto não encontrado</p>
          <p className="text-muted-foreground text-sm">Código: <span className="font-mono text-red-300">{query}</span></p>
          <Button variant="outline" size="sm" onClick={reset}>Limpar</Button>
        </div>
      )}

      {/* Result card */}
      {result && (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          {/* Product image + name */}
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

          {/* SKU + stock */}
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

            {/* Big stock number */}
            <div className="bg-muted/20 border border-border rounded-lg p-4 text-center">
              <p className="text-xs text-muted-foreground mb-1">Quantidade em estoque</p>
              <p className={`text-5xl font-black ${result.quantity === 0 ? "text-red-400" : result.quantity <= 5 ? "text-amber-400" : "text-green-300"}`}>
                {result.quantity}
              </p>
              <p className="text-xs text-muted-foreground mt-1">unidades</p>
            </div>

            <Button variant="outline" className="w-full" onClick={reset}>
              Nova consulta
            </Button>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!result && !notFound && !loading && (
        <div className="text-center py-12 text-muted-foreground">
          <ScanLine size={40} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">Escaneie ou digite um SKU para consultar</p>
        </div>
      )}
    </div>
  );
}
