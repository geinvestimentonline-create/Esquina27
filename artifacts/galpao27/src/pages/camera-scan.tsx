import { useState, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { useCreateMovement, getListAllVariationsQueryKey, getGetDashboardSummaryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, CameraOff, CheckCircle, Package, ScanLine, ArrowDownCircle, ArrowUpCircle, ScanText, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  const [foundVariation, setFoundVariation] = useState<Variation | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrMatches, setOcrMatches] = useState<Variation[]>([]);
  const [ocrText, setOcrText] = useState("");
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
      setOcrMatches([]);
      await stopCamera();
    } catch {
      toast({ title: "Erro ao buscar produto", variant: "destructive" });
    }
  };

  const startCamera = async () => {
    setOcrMatches([]);
    setOcrText("");
    flushSync(() => setScanning(true));

    // Verify element is in the DOM and visible before initializing
    const container = document.getElementById("qr-reader");
    if (!container) {
      toast({ title: "Erro interno", description: "Container da câmera não encontrado.", variant: "destructive" });
      setScanning(false);
      return;
    }

    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("qr-reader", {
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
        async (decodedText: string) => { await lookupCode(decodedText); },
        () => {}
      );

      // Try continuous autofocus silently
      try {
        const stream = (scanner as unknown as { mediaStream?: MediaStream }).mediaStream;
        const track = stream?.getVideoTracks?.()?.[0];
        if (track) await track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] });
      } catch { /* ignored */ }

    } catch {
      toast({ title: "Erro ao abrir câmera", description: "Verifique as permissões da câmera.", variant: "destructive" });
      setScanning(false);
    }
  };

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

  /** Capture current video frame and send to AI vision OCR */
  const captureAndRecognize = async () => {
    const video = document.querySelector<HTMLVideoElement>("#qr-reader video");
    if (!video) {
      toast({ title: "Câmera não está ativa", variant: "destructive" });
      return;
    }

    setOcrLoading(true);
    setOcrMatches([]);
    setOcrText("");

    try {
      // Draw current frame to canvas and convert to base64
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(video, 0, 0);
      const base64 = canvas.toDataURL("image/jpeg", 0.85).split(",")[1];

      // Send to vision API
      const ocrRes = await fetch("/api/vision/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ image: base64 }),
      });

      if (!ocrRes.ok) {
        toast({ title: "Erro ao reconhecer texto", variant: "destructive" });
        return;
      }

      const { text } = await ocrRes.json() as { text: string };

      if (!text.trim()) {
        toast({ title: "Nenhum texto reconhecido", description: "Aproxime mais a câmera do produto", variant: "destructive" });
        return;
      }

      setOcrText(text.trim());

      // Search variations by product name
      const searchRes = await fetch(
        `/api/variations?search=${encodeURIComponent(text.trim())}&limit=20`,
        { credentials: "include" }
      );

      if (!searchRes.ok) {
        toast({ title: "Erro ao buscar produto", variant: "destructive" });
        return;
      }

      const data = await searchRes.json() as { items: Variation[] };
      const matches = data.items ?? [];

      if (matches.length === 0) {
        toast({ title: `"${text}" não encontrado`, description: "Produto não cadastrado no estoque", variant: "destructive" });
        return;
      }

      if (matches.length === 1) {
        // Single match — auto-select
        setFoundVariation(matches[0]);
        setOcrMatches([]);
        await stopCamera();
      } else {
        // Multiple matches — show size picker
        setOcrMatches(matches);
      }
    } catch {
      toast({ title: "Erro ao processar imagem", variant: "destructive" });
    } finally {
      setOcrLoading(false);
    }
  };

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
      setManualCode("");
    } catch (err: unknown) {
      const msg = (err as { data?: { error?: string } })?.data?.error || "Erro ao registrar";
      toast({ title: "Erro", description: msg, variant: "destructive" });
    }
  };

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <ScanLine size={22} className="text-indigo-400" /> Scanner por Câmera
        </h1>
        <p className="text-muted-foreground text-sm">Selecione o tipo, a quantidade e depois escaneie</p>
      </div>

      {/* Step 1 — Mode + Qty */}
      <Card className="border-card-border">
        <CardContent className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setMode("entry")}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl py-4 border-2 transition-colors ${
                mode === "entry"
                  ? "border-green-500 bg-green-500/10 text-green-400"
                  : "border-border text-muted-foreground hover:border-green-500/50"
              }`}
            >
              <ArrowDownCircle size={28} />
              <span className="text-sm font-semibold">Entrada</span>
            </button>
            <button
              onClick={() => setMode("exit")}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl py-4 border-2 transition-colors ${
                mode === "exit"
                  ? "border-red-500 bg-red-500/10 text-red-400"
                  : "border-border text-muted-foreground hover:border-red-500/50"
              }`}
            >
              <ArrowUpCircle size={28} />
              <span className="text-sm font-semibold">Saída</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <Label className="text-sm font-medium whitespace-nowrap text-foreground">Quantidade:</Label>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="w-8 h-8 p-0 text-lg" onClick={() => setQuantity(q => Math.max(1, q - 1))}>−</Button>
              <Input type="number" min={1} value={quantity} onChange={e => setQuantity(parseInt(e.target.value) || 1)} className="w-16 text-center" />
              <Button variant="outline" size="sm" className="w-8 h-8 p-0 text-lg" onClick={() => setQuantity(q => q + 1)}>+</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Step 2 — Camera + OCR */}
      <Card className="border-card-border">
        <CardContent className="p-4 flex flex-col items-center gap-3">
          {/* Camera preview — always mounted, shown/hidden via inline style */}
          <div
            id="qr-reader"
            className="w-full rounded-xl bg-muted"
            style={{
              display: scanning ? "block" : "none",
              minHeight: scanning ? 220 : 0,
              maxHeight: 340,
              overflow: "hidden",
            }}
          />

          {/* Primary scan button */}
          {!scanning ? (
            <button
              onClick={startCamera}
              data-testid="button-open-camera"
              className="flex flex-col items-center justify-center gap-2 w-24 h-24 rounded-full border-2 border-indigo-500 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 transition-colors"
            >
              <Camera size={36} />
              <span className="text-xs font-medium">Escanear</span>
            </button>
          ) : (
            <div className="flex flex-col items-center gap-2 w-full">
              {/* OCR button — visible while camera is open */}
              <Button
                onClick={captureAndRecognize}
                disabled={ocrLoading}
                variant="outline"
                className="w-full border-violet-500/50 text-violet-400 hover:bg-violet-500/10"
              >
                {ocrLoading
                  ? <><Loader2 size={16} className="mr-2 animate-spin" /> Reconhecendo...</>
                  : <><ScanText size={16} className="mr-2" /> Reconhecer pelo nome da caixa</>
                }
              </Button>
              <Button onClick={stopCamera} variant="ghost" size="sm" data-testid="button-stop-camera" className="text-muted-foreground">
                <CameraOff size={14} className="mr-1" /> Parar câmera
              </Button>
            </div>
          )}

          {/* OCR result: multiple size options */}
          {ocrMatches.length > 0 && (
            <div className="w-full space-y-2">
              <p className="text-xs text-violet-400 font-medium text-center">
                Produto reconhecido: <span className="font-bold">{ocrText}</span> — selecione o tamanho:
              </p>
              <div className="grid grid-cols-2 gap-2">
                {ocrMatches.map(v => (
                  <button
                    key={v.id}
                    onClick={() => { setFoundVariation(v); setOcrMatches([]); stopCamera(); }}
                    className="flex flex-col items-start p-3 rounded-lg border border-violet-500/40 bg-violet-500/5 hover:bg-violet-500/15 transition-colors text-left"
                  >
                    <span className="font-bold text-foreground text-sm">Tam. {v.size}</span>
                    <span className="text-xs text-muted-foreground">{v.productColor}</span>
                    <span className="text-xs text-muted-foreground">Estoque: {v.quantity}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Manual fallback */}
      <Card className="border-card-border">
        <CardContent className="p-3">
          <form onSubmit={handleManualSearch} className="flex gap-2">
            <Input
              value={manualCode}
              onChange={e => setManualCode(e.target.value)}
              placeholder="Ou digite o SKU / código"
              className="flex-1 text-sm"
            />
            <Button type="submit" variant="outline" size="sm">Buscar</Button>
          </form>
        </CardContent>
      </Card>

      {/* Result */}
      {foundVariation && (
        <Card className={`border-2 ${mode === "entry" ? "border-green-500/60" : "border-red-500/60"}`}>
          <CardContent className="p-4 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-14 h-14 rounded-lg bg-muted flex-shrink-0 overflow-hidden">
                {foundVariation.productImageUrl ? (
                  <img src={foundVariation.productImageUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package size={20} className="text-muted-foreground" />
                  </div>
                )}
              </div>
              <div>
                <p className="font-bold text-foreground">{foundVariation.productName}</p>
                <p className="text-sm text-muted-foreground">{foundVariation.productColor} — Tam. {foundVariation.size}</p>
                <p className="text-xs font-mono text-muted-foreground">{foundVariation.sku}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-muted rounded-lg p-3 text-center">
              <div>
                <p className="text-xs text-muted-foreground">Estoque atual</p>
                <p className="text-2xl font-bold text-foreground">{foundVariation.quantity}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Após movimentação</p>
                <p className={`text-2xl font-bold ${mode === "entry" ? "text-green-400" : "text-red-400"}`}>
                  {mode === "entry"
                    ? foundVariation.quantity + quantity
                    : Math.max(0, foundVariation.quantity - quantity)}
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                onClick={handleConfirm}
                disabled={createMovement.isPending}
                className={`flex-1 ${mode === "entry" ? "bg-green-600 hover:bg-green-700" : "bg-red-600 hover:bg-red-700"}`}
              >
                <CheckCircle size={16} className="mr-2" />
                {createMovement.isPending ? "Salvando..." : `Confirmar ${mode === "entry" ? "Entrada" : "Saída"}`}
              </Button>
              <Button
                variant="outline"
                onClick={() => { setFoundVariation(null); setManualCode(""); }}
              >
                Cancelar
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
