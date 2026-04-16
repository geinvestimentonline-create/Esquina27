import { useState, useEffect, useRef } from "react";
import { useCreateMovement, getListAllVariationsQueryKey, getGetDashboardSummaryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, CameraOff, CheckCircle, Package } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

type Mode = "entry" | "exit";

interface Variation {
  id: number;
  productName: string;
  productColor: string;
  productImageUrl: string | null;
  size: string;
  sku: string;
  quantity: number;
  status: string;
}

export default function CameraScanPage() {
  const [mode, setMode] = useState<Mode>("exit");
  const [quantity, setQuantity] = useState(1);
  const [scanning, setScanning] = useState(false);
  const [scannedCode, setScannedCode] = useState("");
  const [foundVariation, setFoundVariation] = useState<Variation | null>(null);
  const [manualCode, setManualCode] = useState("");
  const html5QrcodeRef = useRef<unknown>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createMovement = useCreateMovement();

  const lookupCode = async (code: string) => {
    try {
      const res = await fetch(`/api/variations/scan?code=${encodeURIComponent(code)}`, { credentials: "include" });
      if (!res.ok) {
        toast({ title: "Produto não encontrado", description: `Código: ${code}`, variant: "destructive" });
        setFoundVariation(null);
        return;
      }
      const variation = await res.json();
      setFoundVariation(variation);
      setScannedCode(code);
    } catch {
      toast({ title: "Erro ao buscar produto", variant: "destructive" });
    }
  };

  // Start camera AFTER DOM div is visible (scanning===true re-renders first)
  useEffect(() => {
    if (!scanning) return;

    let cancelled = false;

    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const scanner = new Html5Qrcode("qr-reader");
        html5QrcodeRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          async (decodedText: string) => {
            await lookupCode(decodedText);
          },
          () => {}
        );
      } catch {
        if (!cancelled) {
          toast({ title: "Erro ao abrir câmera", description: "Verifique as permissões da câmera.", variant: "destructive" });
          setScanning(false);
        }
      }
    })();

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanning]);

  const startCamera = () => setScanning(true);

  const stopCamera = async () => {
    const scanner = html5QrcodeRef.current as { stop: () => Promise<void> } | null;
    if (scanner) {
      try { await scanner.stop(); } catch {}
      html5QrcodeRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => { stopCamera(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) lookupCode(manualCode.trim());
  };

  const handleConfirm = async () => {
    if (!foundVariation) return;
    try {
      await createMovement.mutateAsync({
        data: { variationId: foundVariation.id, type: mode, quantity, note: `Scanner câmera — ${mode === "entry" ? "Entrada" : "Saída"}` }
      });
      toast({ title: "Movimentação registrada!" });
      queryClient.invalidateQueries({ queryKey: getListAllVariationsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      setFoundVariation(null);
      setScannedCode("");
      setManualCode("");
    } catch (err: unknown) {
      const msg = (err as { data?: { error?: string } })?.data?.error || "Erro ao registrar";
      toast({ title: "Erro", description: msg, variant: "destructive" });
    }
  };

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Scanner por Câmera</h1>
        <p className="text-muted-foreground text-sm">Use a câmera do celular para ler o código</p>
      </div>

      {/* Mode + Qty */}
      <Card className="border-card-border">
        <CardContent className="p-4 space-y-3">
          <div className="flex gap-2">
            <Button variant={mode === "entry" ? "default" : "outline"} className="flex-1" onClick={() => setMode("entry")}>Entrada</Button>
            <Button variant={mode === "exit" ? "default" : "outline"} className="flex-1" onClick={() => setMode("exit")}>Saida</Button>
          </div>
          <div className="flex items-center gap-3">
            <Label className="text-sm font-medium whitespace-nowrap">Qtd. por leitura:</Label>
            <Input type="number" min={1} value={quantity} onChange={e => setQuantity(parseInt(e.target.value) || 1)} className="w-24" />
          </div>
        </CardContent>
      </Card>

      {/* Camera */}
      <Card className="border-card-border">
        <CardContent className="p-4 space-y-3">
          <div id="qr-reader" ref={scannerRef} className={`w-full rounded-lg overflow-hidden bg-muted ${scanning ? "min-h-64" : "hidden"}`} />
          {!scanning && (
            <div className="flex flex-col items-center py-8 text-muted-foreground">
              <Camera size={40} className="mb-2 opacity-40" />
              <p className="text-sm">Câmera desativada</p>
            </div>
          )}
          <div className="flex gap-2">
            {!scanning ? (
              <Button onClick={startCamera} className="flex-1" data-testid="button-open-camera">
                <Camera size={16} className="mr-2" />
                Abrir Câmera
              </Button>
            ) : (
              <Button onClick={stopCamera} variant="outline" className="flex-1" data-testid="button-stop-camera">
                <CameraOff size={16} className="mr-2" />
                Parar Câmera
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Manual fallback */}
      <Card className="border-card-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-muted-foreground">Digitar código manualmente</CardTitle>
        </CardHeader>
        <CardContent className="pb-4">
          <form onSubmit={handleManualSearch} className="flex gap-2">
            <Input value={manualCode} onChange={e => setManualCode(e.target.value)} placeholder="SKU ou código de barras" className="flex-1" />
            <Button type="submit" variant="outline">Buscar</Button>
          </form>
        </CardContent>
      </Card>

      {/* Result */}
      {foundVariation && (
        <Card className="border-2 border-green-300">
          <CardContent className="p-4 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-14 h-14 rounded-lg bg-muted flex-shrink-0 overflow-hidden">
                {foundVariation.productImageUrl ? (
                  <img src={foundVariation.productImageUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center"><Package size={20} className="text-muted-foreground" /></div>
                )}
              </div>
              <div>
                <p className="font-bold">{foundVariation.productName}</p>
                <p className="text-sm text-muted-foreground">{foundVariation.productColor} — Tam. {foundVariation.size}</p>
                <p className="text-xs font-mono text-muted-foreground">{foundVariation.sku}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-muted rounded-lg p-3">
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Estoque atual</p>
                <p className="text-2xl font-bold">{foundVariation.quantity}</p>
              </div>
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Apos movimentação</p>
                <p className={`text-2xl font-bold ${mode === "entry" ? "text-green-600" : "text-red-600"}`}>
                  {mode === "entry" ? foundVariation.quantity + quantity : Math.max(0, foundVariation.quantity - quantity)}
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <Button onClick={handleConfirm} disabled={createMovement.isPending} className="flex-1">
                <CheckCircle size={16} className="mr-2" />
                {createMovement.isPending ? "Salvando..." : `Confirmar ${mode === "entry" ? "Entrada" : "Saída"}`}
              </Button>
              <Button variant="outline" onClick={() => { setFoundVariation(null); setScannedCode(""); }}>Cancelar</Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
