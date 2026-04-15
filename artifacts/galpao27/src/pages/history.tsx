import { useState } from "react";
import { useListHistory, getListHistoryQueryKey } from "@workspace/api-client-react";
import { History, ChevronLeft, ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export default function HistoryPage() {
  const [page, setPage] = useState(1);
  const limit = 25;

  const { data, isLoading } = useListHistory(
    { page, limit },
    { query: { queryKey: getListHistoryQueryKey({ page, limit }) } }
  );

  const totalPages = data ? Math.ceil(data.total / limit) : 1;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Histórico de Atividades</h1>
        <p className="text-muted-foreground text-sm">{data?.total ?? 0} registros</p>
      </div>

      <Card className="border-card-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Data/Hora</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Usuário</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Ação</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Produto</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Variação</th>
                <th className="text-right px-4 py-3 font-medium text-muted-foreground">Qtd.</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Observação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 10 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 7 }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-muted rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : data?.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                    Nenhum histórico registrado
                  </td>
                </tr>
              ) : data?.items.map(item => (
                <tr key={item.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-history-${item.id}`}>
                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                    {format(new Date(item.createdAt), "dd/MM/yy HH:mm", { locale: ptBR })}
                  </td>
                  <td className="px-4 py-3 text-sm font-medium">{item.userName}</td>
                  <td className="px-4 py-3">
                    <Badge variant={item.action.includes("Entrada") ? "default" : "secondary"} className="text-xs">
                      {item.action}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {item.productName ? `${item.productName} (${item.productColor})` : "—"}
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {item.size ? `Tam. ${item.size}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {item.quantity != null ? (
                      <span className={`font-bold text-sm ${item.action.includes("Entrada") ? "text-green-600" : "text-blue-600"}`}>
                        {item.action.includes("Entrada") ? "+" : "-"}{item.quantity}
                      </span>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground max-w-xs truncate">
                    {item.note || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-t border-border">
          <p className="text-sm text-muted-foreground">
            {data ? `${(page - 1) * limit + 1}–${Math.min(page * limit, data.total)} de ${data.total}` : ""}
          </p>
          <div className="flex gap-1">
            <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
              <ChevronLeft size={14} />
            </Button>
            <span className="flex items-center px-3 text-sm font-medium">{page} / {totalPages}</span>
            <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
              <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
