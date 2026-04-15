import { useState } from "react";
import { useGetLowStockItems, useGetDashboardSummary } from "@workspace/api-client-react";
import { AlertTriangle, Package, MessageCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

export default function AlertsPage() {
  const { data: lowStock, isLoading } = useGetLowStockItems();
  const { data: summary } = useGetDashboardSummary();
  const [whatsappText, setWhatsappText] = useState("");

  const generateReport = () => {
    if (!lowStock) return;
    const lines = [
      "🏭 *Galpão 27 — Relatório de Estoque Crítico*",
      `📅 ${new Date().toLocaleDateString("pt-BR")}`,
      "",
      "⚠️ *Itens com Estoque Baixo:*",
      ...lowStock.filter(i => i.status === "low").map(i =>
        `• ${i.productName} (${i.productColor}) — Tam. ${i.size}: *${i.quantity} unidades*`
      ),
      "",
      "🔴 *Itens Sem Estoque:*",
      ...lowStock.filter(i => i.status === "zero").map(i =>
        `• ${i.productName} (${i.productColor}) — Tam. ${i.size}: *ZERADO*`
      ),
      "",
      `📊 Total crítico: ${lowStock.length} variações`,
    ];
    setWhatsappText(lines.join("\n"));
  };

  const openWhatsapp = () => {
    const encoded = encodeURIComponent(whatsappText);
    window.open(`https://wa.me/?text=${encoded}`, "_blank");
  };

  const zeroItems = lowStock?.filter(i => i.status === "zero") || [];
  const lowItems = lowStock?.filter(i => i.status === "low") || [];

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Alertas de Estoque</h1>
        <p className="text-muted-foreground text-sm">Itens com estoque crítico</p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-4">
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4">
            <p className="text-red-700 text-xs font-medium uppercase tracking-wide">Sem Estoque</p>
            <p className="text-3xl font-bold text-red-800 mt-1">{summary?.zeroStockCount ?? 0}</p>
          </CardContent>
        </Card>
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="p-4">
            <p className="text-amber-700 text-xs font-medium uppercase tracking-wide">Estoque Baixo</p>
            <p className="text-3xl font-bold text-amber-800 mt-1">{summary?.lowStockCount ?? 0}</p>
          </CardContent>
        </Card>
      </div>

      {/* Zero stock */}
      {zeroItems.length > 0 && (
        <div>
          <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-red-500 inline-block" />
            Sem Estoque ({zeroItems.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {zeroItems.map(item => (
              <Card key={item.id} className="border-red-200" data-testid={`alert-zero-${item.id}`}>
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-red-100 flex items-center justify-center flex-shrink-0">
                    {item.productImageUrl ? (
                      <img src={item.productImageUrl} alt="" className="w-full h-full object-cover rounded-lg" />
                    ) : (
                      <Package size={18} className="text-red-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{item.productName}</p>
                    <p className="text-xs text-muted-foreground">{item.productColor} — Tam. {item.size}</p>
                  </div>
                  <Badge className="bg-red-100 text-red-800 border-red-200 text-xs flex-shrink-0">ZERO</Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Low stock */}
      {lowItems.length > 0 && (
        <div>
          <h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />
            Estoque Baixo ({lowItems.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {lowItems.map(item => (
              <Card key={item.id} className="border-amber-200" data-testid={`alert-low-${item.id}`}>
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
                    {item.productImageUrl ? (
                      <img src={item.productImageUrl} alt="" className="w-full h-full object-cover rounded-lg" />
                    ) : (
                      <Package size={18} className="text-amber-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{item.productName}</p>
                    <p className="text-xs text-muted-foreground">{item.productColor} — Tam. {item.size}</p>
                  </div>
                  <span className="text-lg font-bold text-amber-700 flex-shrink-0">{item.quantity}</span>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {!isLoading && (!lowStock || lowStock.length === 0) && (
        <Card className="border-green-200 bg-green-50">
          <CardContent className="p-8 text-center">
            <p className="text-green-700 font-semibold">Estoque em boa situação!</p>
            <p className="text-green-600 text-sm mt-1">Nenhum item com estoque critico no momento.</p>
          </CardContent>
        </Card>
      )}

      {/* WhatsApp Generator */}
      <Card className="border-card-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <MessageCircle size={18} className="text-green-600" />
            Gerar Relatório para WhatsApp
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button variant="outline" onClick={generateReport} className="w-full sm:w-auto">
            Gerar relatório
          </Button>
          {whatsappText && (
            <>
              <Textarea
                value={whatsappText}
                onChange={e => setWhatsappText(e.target.value)}
                rows={8}
                className="font-mono text-xs"
                data-testid="textarea-whatsapp"
              />
              <Button onClick={openWhatsapp} className="w-full bg-green-600 hover:bg-green-700" data-testid="button-whatsapp">
                <MessageCircle size={16} className="mr-2" />
                Abrir no WhatsApp
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
