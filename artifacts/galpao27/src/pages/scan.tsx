import { useState, useRef, useEffect } from "react";
import { useScanVariation, useCreateMovement, getScanVariationQueryKey, getListAllVariationsQueryKey, getGetDashboardSummaryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ScanLine, Package, CheckCircle, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

type Mode = "entry" | "exit";

export default function ScanPage() {
  const [mode, setMode] = useState<Mode>("exit");
  const [quantity, setQuantity] = useState(1);
  const [scanCode, setScanCode] = useState("");
  const [lastScan, setLastScan] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: scannedVariation, isError: scanError } = useScanVariation(
    { code: lastScan || "" },
    { query: { enabled: !!lastScan, queryKey: getScanVariationQueryKey({ code: lastScan || "" }) } }
  );

  const createMovement = useCreateMovement();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanCode.trim()) return;
    setLastScan(scanCode.trim());
    setScanCode("");
  };

  const handleConfirmMovement = async () => {
    if (!scannedVariation) return;
    try {
      await createMovement.mutateAsync({
        data: {
          variationId: scannedVariation.id,
          type: mode,
          quantity,
          note: `Scanner rápido — ${mode === "entry" ? "Entrada" : "Saída"}`,
        }
      });
      toast({
        title: "Movimentação registrada",
        description: `${quantity} unidade(s) de ${scannedVariation.productName} ${mode === "entry" ? "adicionadas" : "removidas"}.`,
      });
      queryClient.invalidateQueries({ queryKey: getListAllVariationsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      setLastScan(null);
      setTimeout(() => inputRef.current?.focus(), 100);
    } catch (err: unknown) {
      const msg = (err as { data?: { error?: string } })?.data?.error || "Erro ao registrar movimentação";
      toast({ title: "Erro", description: msg, variant: "destructive" });
    }
  };

  const statusColors = {
    healthy: "bg-green-100 text-green-800 border-green-200",
    low: "bg-amber-100 text-amber-800 border-amber-200",
    zero: "bg-red-100 text-red-800 border-red-200",
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Scanner Rápido</h1>
        <p className="text-muted-foreground text-sm mt-0.5">Para uso com leitor de código de barras</p>
      </div>

      {/* Mode + Quantity */}
      <Card className="border-card-border">
        <CardContent className="p-5 space-y-4">
          <div className="flex gap-2">
            <Button
              variant={mode === "entry" ? "default" : "outline"}
              className="flex-1"
              onClick={() => setMode("entry")}
              data-testid="button-mode-entry"
            >
              Entrada
            </Button>
            <Button
              variant={mode === "exit" ? "default" : "outline"}
              className="flex-1"
              onClick={() => setMode("exit")}
              data-testid="button-mode-exit"
            >
              Saida
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label className="text-sm font-medium">Quantidade por leitura</Label>
            <Input
              type="number"
              min={1}
              value={quantity}
              onChange={e => setQuantity(parseInt(e.target.value) || 1)}
              className="w-28"
              data-testid="input-quantity"
            />
          </div>
        </CardContent>
      </Card>

      {/* Scan input */}
      <Card className="border-card-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <ScanLine size={18} className="text-primary" />
            Aguardando leitura
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleScan} className="space-y-3">
            <Input
              ref={inputRef}
              type="text"
              value={scanCode}
              onChange={e => setScanCode(e.target.value)}
              placeholder="Aponte o scanner para o código..."
              className="font-mono text-lg h-12"
              autoComplete="off"
              data-testid="input-barcode"
            />
            <Button type="submit" variant="outline" className="w-full">
              Buscar manualmente
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Scan result */}
      {lastScan && (
        <Card className={`border-2 ${scannedVariation ? "border-green-300" : "border-red-300"}`}>
          <CardContent className="p-5">
            {scanError || (!scannedVariation && lastScan) ? (
              <div className="flex items-center gap-3 text-red-600">
                <XCircle size={24} />
                <div>
                  <p className="font-semibold">Produto não encontrado</p>
                  <p className="text-sm text-muted-foreground">Código: {lastScan}</p>
                </div>
              </div>
            ) : scannedVariation ? (
              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 rounded-lg bg-muted flex-shrink-0 overflow-hidden">
                    {scannedVariation.productImageUrl ? (
                      <img src={scannedVariation.productImageUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Package size={24} className="text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="font-bold text-foreground text-lg">{scannedVariation.productName}</p>
                    <p className="text-muted-foreground text-sm">{scannedVariation.productColor} — Tam. {scannedVariation.size}</p>
                    <p className="text-muted-foreground text-xs font-mono mt-1">{scannedVariation.sku}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between bg-muted rounded-lg p-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Estoque atual</p>
                    <p className="text-2xl font-bold text-foreground">{scannedVariation.quantity}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Apos movimentação</p>
                    <p className={`text-2xl font-bold ${mode === "entry" ? "text-green-600" : "text-red-600"}`}>
                      {mode === "entry" ? scannedVariation.quantity + quantity : Math.max(0, scannedVariation.quantity - quantity)}
                    </p>
                  </div>
                  <Badge className={statusColors[scannedVariation.status as keyof typeof statusColors]}>
                    {scannedVariation.status === "zero" ? "Sem estoque" : scannedVariation.status === "low" ? "Baixo" : "Normal"}
                  </Badge>
                </div>

                <div className="flex gap-2">
                  <Button
                    onClick={handleConfirmMovement}
                    disabled={createMovement.isPending}
                    className="flex-1"
                    data-testid="button-confirm-movement"
                  >
                    <CheckCircle size={16} className="mr-2" />
                    {createMovement.isPending ? "Salvando..." : `Confirmar ${mode === "entry" ? "Entrada" : "Saída"}`}
                  </Button>
                  <Button variant="outline" onClick={() => setLastScan(null)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
