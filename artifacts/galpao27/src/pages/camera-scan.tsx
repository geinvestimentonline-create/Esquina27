import { useState, useEffect, useRef, useCallback } from "react";
import { flushSync } from "react-dom";
import { useCreateMovement, getListAllVariationsQueryKey, getGetDashboardSummaryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import {
  Camera, CameraOff, CheckCircle, Package, ScanLine,
  ArrowDownCircle, ArrowUpCircle, ScanText, Loader2,
  AlertCircle, Search,
} from "lucide-react";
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
  const { user } = useAuth();
  const [mode, setMode] = useState<Mode>("exit");
  const [quantity, setQuantity] = useState(1);
  const [scanning, setScanning] = useState(false);

  // Variation found but waiting for user confirmation
  const [pendingVariation, setPendingVariation] = useState<Variation | null>(null);

  const [manualCode, setManualCode] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);

  // Multiple matches — picker
  const [searchMatches, setSearchMatches] = useState<Variation[]>([]);
  const [searchLabel, setSearchLabel] = useState("");

  // OCR state
  const [ocrLoading, setOcrLoading] = useState(false);

  const html5QrcodeRef = useRef<unknown>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createMovement = useCreateMovement();

  const firstName = user?.name?.split(" ")[0] ?? "Você";

  // Live search suggestions
  const [suggestions, setSuggestions] = useState<Variation[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);

  /** Select a variation — always goes through confirmation step */
  const selectVariation = (v: Variation) => {
    setPendingVariation(v);
    setSearchMatches([]);
    setSuggestions([]);
  };

  /** Debounced live search — fires 350ms after the user stops typing */
  const fetchSuggestions = useCallback(async (q: string) => {
    if (q.trim().length < 2) { setSuggestions([]); return; }
    setSuggestionsLoading(true);
    try {
      const res = await fetch(`/api/variations?search=${encodeURIComponent(q.trim())}&limit=8`, { credentials: "include" });
      if (!res.ok) { setSuggestions([]); return; }
      const data = await res.json() as { items: Variation[] };
      setSuggestions(data.items ?? []);
    } catch {
      setSuggestions([]);
    } finally {
      setSuggestionsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (manualCode.trim().length < 2) { setSuggestions([]); return; }
    const timer = setTimeout(() => fetchSuggestions(manualCode), 350);
    return () => clearTimeout(timer);
  }, [manualCode, fetchSuggestions]);

  /** Try barcode/SKU first, then fall back to product name search */
  const smartLookup = async (query: string) => {
    setSearchLoading(true);
    setSearchMatches([]);
    setSearchLabel("");
    try {
      // 1. Try exact code/barcode/SKU lookup
      const codeRes = await fetch(`/api/variations/scan?code=${encodeURIComponent(query)}`, { credentials: "include" });
      if (codeRes.ok) {
        const v = await codeRes.json() as Variation;
        selectVariation(v);
        await stopCamera();
        return;
      }

      // 2. Fall back to product name search
      const nameRes = await fetch(`/api/variations?search=${encodeURIComponent(query)}&limit=30`, { credentials: "include" });
      if (!nameRes.ok) {
        toast({ title: "Erro ao buscar produto", variant: "destructive" });
        return;
      }
      const data = await nameRes.json() as { items: Variation[] };
      const matches = data.items ?? [];

      if (matches.length === 0) {
        toast({ title: "Produto não encontrado", description: `Nenhum resultado para "${query}"`, variant: "destructive" });
        return;
      }

      if (matches.length === 1) {
        selectVariation(matches[0]);
        await stopCamera();
        return;
      }

      // Multiple matches — show picker
      setSearchMatches(matches);
      setSearchLabel(query);
      await stopCamera();
    } catch {
      toast({ title: "Erro ao buscar produto", variant: "destructive" });
    } finally {
      setSearchLoading(false);
    }
  };

  const startCamera = async () => {
    setSearchMatches([]);
    setSearchLabel("");
    flushSync(() => setScanning(true));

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
        async (decodedText: string) => { await smartLookup(decodedText); },
        () => {}
      );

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

  /** Capture video frame → send to AI vision OCR → search by name */
  const captureAndRecognize = async () => {
    const video = document.querySelector<HTMLVideoElement>("#qr-reader video");
    if (!video) {
      toast({ title: "Câmera não está ativa", variant: "destructive" });
      return;
    }

    setOcrLoading(true);
    setSearchMatches([]);

    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext("2d")!.drawImage(video, 0, 0);
      const base64 = canvas.toDataURL("image/jpeg", 0.85).split(",")[1];

      const ocrRes = await fetch("/api/vision/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ image: base64 }),
      });

      if (!ocrRes.ok) { toast({ title: "Erro ao reconhecer texto", variant: "destructive" }); return; }
      const { text } = await ocrRes.json() as { text: string };

      if (!text.trim()) {
        toast({ title: "Nenhum texto reconhecido", description: "Aproxime mais a câmera do produto", variant: "destructive" });
        return;
      }

      await smartLookup(text.trim());
    } catch {
      toast({ title: "Erro ao processar imagem", variant: "destructive" });
    } finally {
      setOcrLoading(false);
    }
  };

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) smartLookup(manualCode.trim());
  };

  const handleConfirm = async () => {
    if (!pendingVariation) return;
    try {
      await createMovement.mutateAsync({
        data: {
          variationId: pendingVariation.id,
          type: mode,
          quantity,
          note: `Scanner câmera — ${mode === "entry" ? "Entrada" : "Saída"} (${firstName})`,
        }
      });
      toast({ title: "Movimentação registrada!", description: `${firstName}, ${mode === "entry" ? "entrada" : "saída"} confirmada com sucesso.` });
      queryClient.invalidateQueries({ queryKey: getListAllVariationsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      setPendingVariation(null);
      setManualCode("");
    } catch (err: unknown) {
      const msg = (err as { data?: { error?: string } })?.data?.error || "Erro ao registrar";
      toast({ title: "Erro", description: msg, variant: "destructive" });
    }
  };

  const handleCancel = () => {
    setPendingVariation(null);
    setManualCode("");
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

      {/* Step 2 — Camera */}
      <Card className="border-card-border">
        <CardContent className="p-4 flex flex-col items-center gap-3">
          <div
            id="qr-reader"
            className="w-full rounded-xl bg-muted"
            style={{ display: scanning ? "block" : "none", minHeight: scanning ? 220 : 0, maxHeight: 340, overflow: "hidden" }}
          />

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
        </CardContent>
      </Card>

      {/* Manual search — code, SKU or product name */}
      <Card className="border-card-border">
        <CardContent className="p-3 space-y-0">
          <form onSubmit={handleManualSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={manualCode}
                onChange={e => { setManualCode(e.target.value); if (!e.target.value.trim()) setSuggestions([]); }}
                onKeyDown={e => { if (e.key === "Escape") setSuggestions([]); }}
                placeholder="SKU, código de barras ou nome do produto…"
                className="pl-8 text-sm"
                autoComplete="off"
              />
              {suggestionsLoading && (
                <Loader2 size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-muted-foreground" />
              )}
            </div>
            <Button type="submit" variant="outline" size="sm" disabled={searchLoading}>
              {searchLoading ? <Loader2 size={14} className="animate-spin" /> : "Buscar"}
            </Button>
          </form>

          {/* Live suggestions dropdown */}
          {suggestions.length > 0 && (
            <div className="mt-2 border border-border rounded-xl overflow-hidden bg-card shadow-lg">
              {suggestions.map((v, idx) => (
                <button
                  key={v.id}
                  onClick={() => { selectVariation(v); setManualCode(""); }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-muted transition-colors ${idx > 0 ? "border-t border-border/50" : ""}`}
                >
                  <div className="w-8 h-8 rounded-lg bg-muted flex-shrink-0 overflow-hidden">
                    {v.productImageUrl ? (
                      <img src={v.productImageUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Package size={12} className="text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{v.productName}</p>
                    <p className="text-xs text-muted-foreground">{v.productColor} · Tam. <span className="font-bold text-foreground">{v.size}</span> · <span className={v.quantity === 0 ? "text-red-400" : "text-emerald-400"}>{v.quantity} un.</span></p>
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground shrink-0">{v.sku}</span>
                </button>
              ))}
            </div>
          )}

          {!suggestionsLoading && suggestions.length === 0 && manualCode.trim().length >= 2 && (
            <p className="text-[10px] text-muted-foreground mt-1.5 pl-1">
              Nenhuma sugestão · pressione Buscar para pesquisa completa
            </p>
          )}
          {manualCode.trim().length < 2 && (
            <p className="text-[10px] text-muted-foreground mt-1.5 pl-1">
              Busca por código, SKU ou nome do produto (ex: "fruteira")
            </p>
          )}
        </CardContent>
      </Card>

      {/* Picker — multiple matches from name/OCR search */}
      {searchMatches.length > 0 && (
        <Card className="border-card-border border-indigo-500/30">
          <CardContent className="p-4 space-y-3">
            <p className="text-sm font-semibold text-foreground">
              {searchMatches.length} variações encontradas para <span className="text-indigo-400">"{searchLabel}"</span> — selecione o tamanho:
            </p>
            <div className="grid grid-cols-2 gap-2">
              {searchMatches.map(v => (
                <button
                  key={v.id}
                  onClick={() => selectVariation(v)}
                  className="flex flex-col items-start p-3 rounded-lg border border-indigo-500/30 bg-indigo-500/5 hover:bg-indigo-500/15 transition-colors text-left"
                >
                  <span className="font-bold text-foreground text-sm truncate w-full">{v.productName}</span>
                  <span className="text-xs text-muted-foreground">{v.productColor}</span>
                  <span className="text-xs font-semibold text-indigo-300">Tam. {v.size}</span>
                  <span className="text-xs text-muted-foreground">Estoque: {v.quantity}</span>
                </button>
              ))}
            </div>
            <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => setSearchMatches([])}>
              Cancelar
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Confirmation dialog */}
      {pendingVariation && (
        <Card className={`border-2 ${mode === "entry" ? "border-green-500/60" : "border-red-500/60"}`}>
          <CardContent className="p-4 space-y-4">

            {/* Personalized confirmation prompt */}
            <div className="flex items-start gap-2 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2.5">
              <AlertCircle size={16} className="text-amber-400 shrink-0 mt-0.5" />
              <p className="text-sm text-amber-200 leading-snug">
                <span className="font-bold">{firstName}</span>, o item abaixo está correto?{" "}
                <span className="text-amber-300/70 text-xs">Confirme antes de registrar a {mode === "entry" ? "entrada" : "saída"}.</span>
              </p>
            </div>

            {/* Product details */}
            <div className="flex items-start gap-3">
              <div className="w-14 h-14 rounded-lg bg-muted flex-shrink-0 overflow-hidden">
                {pendingVariation.productImageUrl ? (
                  <img src={pendingVariation.productImageUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package size={20} className="text-muted-foreground" />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-foreground text-base">{pendingVariation.productName}</p>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
                  <span className="text-xs text-muted-foreground">Cor: <span className="text-foreground font-medium">{pendingVariation.productColor}</span></span>
                  <span className="text-xs text-muted-foreground">Tamanho: <span className="text-foreground font-medium">{pendingVariation.size}</span></span>
                </div>
                <p className="text-xs font-mono text-muted-foreground mt-0.5">{pendingVariation.sku}</p>
              </div>
            </div>

            {/* Stock projection */}
            <div className="grid grid-cols-2 gap-3 bg-muted rounded-lg p-3 text-center">
              <div>
                <p className="text-xs text-muted-foreground">Estoque atual</p>
                <p className="text-2xl font-bold text-foreground">{pendingVariation.quantity}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Após movimentação</p>
                <p className={`text-2xl font-bold ${mode === "entry" ? "text-green-400" : "text-red-400"}`}>
                  {mode === "entry"
                    ? pendingVariation.quantity + quantity
                    : Math.max(0, pendingVariation.quantity - quantity)}
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2">
              <Button
                onClick={handleConfirm}
                disabled={createMovement.isPending}
                className={`flex-1 ${mode === "entry" ? "bg-green-600 hover:bg-green-700" : "bg-red-600 hover:bg-red-700"}`}
              >
                <CheckCircle size={16} className="mr-2" />
                {createMovement.isPending ? "Salvando..." : `Sim, confirmar ${mode === "entry" ? "Entrada" : "Saída"}`}
              </Button>
              <Button variant="outline" onClick={handleCancel}>
                Não, voltar
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
