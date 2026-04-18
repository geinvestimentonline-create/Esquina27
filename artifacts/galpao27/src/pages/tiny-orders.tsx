import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  ShoppingBag,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Package,
  MapPin,
  Truck,
  ExternalLink,
  AlertCircle,
  Loader2,
  Search,
  CalendarRange,
  X,
  Printer,
} from "lucide-react";

function toHtmlDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function toTinyDate(htmlDate: string): string {
  const [y, m, dd] = htmlDate.split("-");
  return `${dd}/${m}/${y}`;
}

function defaultDateInicial(): string {
  const d = new Date();
  d.setDate(d.getDate() - 90);
  return toHtmlDate(d);
}

function defaultDateFinal(): string {
  return toHtmlDate(new Date());
}

const SITUACOES = [
  { value: "", label: "Todos" },
  { value: "aprovado", label: "Aprovado" },
  { value: "preparando_envio", label: "Preparando envio" },
  { value: "pronto_envio", label: "Pronto p/ envio" },
  { value: "faturado", label: "Faturado" },
  { value: "enviado", label: "Enviado" },
  { value: "cancelado", label: "Cancelado" },
];

function situacaoBadge(s: string) {
  const map: Record<string, string> = {
    aprovado: "bg-blue-500/20 text-blue-300 border-blue-500/30",
    preparando_envio: "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
    pronto_envio: "bg-orange-500/20 text-orange-300 border-orange-500/30",
    faturado: "bg-purple-500/20 text-purple-300 border-purple-500/30",
    enviado: "bg-green-500/20 text-green-300 border-green-500/30",
    entregue: "bg-green-700/20 text-green-400 border-green-700/30",
    cancelado: "bg-red-500/20 text-red-300 border-red-500/30",
    aberto: "bg-gray-500/20 text-gray-300 border-gray-500/30",
  };
  return map[s] ?? "bg-gray-500/20 text-gray-300 border-gray-500/30";
}

function situacaoLabel(s: string) {
  return SITUACOES.find(x => x.value === s)?.label ?? s;
}

function formatBRL(val: number) {
  return val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

interface TinyOrder {
  id: string;
  numero: string;
  numeroEcommerce: string;
  dataPedido: string;
  nomeCliente: string;
  valor: number;
  situacao: string;
  codigoRastreamento: string;
  urlRastreamento: string;
  ecommerce: string;
}

interface TinyOrderDetail extends TinyOrder {
  itens: { id: string; codigo: string; descricao: string; quantidade: number; valorUnitario: number; subtotal: number }[];
  enderecoEntrega: any;
  transportador: any;
  observacoes: string;
  taxas: number;
  desconto: number;
}

function OrderDetail({ orderId }: { orderId: string }) {
  const [printing, setPrinting] = useState(false);
  const { toast } = useToast();

  const { data, isLoading, error } = useQuery<TinyOrderDetail>({
    queryKey: ["tiny-order-detail", orderId],
    queryFn: async () => {
      const r = await fetch(`/api/tiny/orders/${orderId}`, { credentials: "include" });
      if (!r.ok) { const e = await r.json(); throw new Error(e.error ?? "Erro"); }
      return r.json();
    },
  });

  function buildShippingLabelHtml(order: TinyOrderDetail): string {
    const end = order.enderecoEntrega ?? {};
    const linha1 = [end.endereco, end.numero, end.complemento].filter(Boolean).join(", ");
    const linha2 = [end.bairro, end.cidade, end.uf].filter(Boolean).join(" - ");
    const cep = end.cep ? `CEP: ${end.cep}` : "";
    const rastreio = order.codigoRastreamento ?? "";
    const qrValue = rastreio || order.numeroEcommerce || order.numero;

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Etiqueta Envio — #${order.numero}</title>
<script src="https://cdn.jsdelivr.net/npm/qrcode/build/qrcode.min.js"><\/script>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  @page { size: 100mm 150mm; margin: 0; }
  body { width: 100mm; font-family: Arial, sans-serif; background: white; color: #000; padding: 4mm; }
  .border { border: 2px solid #000; padding: 3mm; }
  .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 1.5px solid #000; padding-bottom: 2mm; margin-bottom: 2mm; }
  .store { font-size: 9pt; font-weight: bold; }
  .store-sub { font-size: 7pt; color: #444; }
  .section { margin-bottom: 2.5mm; }
  .label { font-size: 6pt; font-weight: bold; text-transform: uppercase; color: #666; letter-spacing: 0.5px; margin-bottom: 0.5mm; }
  .value { font-size: 9pt; line-height: 1.3; }
  .value.big { font-size: 11pt; font-weight: bold; }
  .mono { font-family: 'Courier New', monospace; }
  .divider { border-top: 1px dashed #999; margin: 2.5mm 0; }
  .qr-row { display: flex; align-items: center; gap: 3mm; margin-top: 2mm; }
  .qr-info { flex: 1; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
<div class="border">
  <div class="header">
    <div>
      <div class="store">Galpão 27</div>
      <div class="store-sub">Pedido #${order.numero}</div>
    </div>
    ${order.ecommerce ? `<div style="font-size:8pt;font-weight:bold;color:#e25;">◈ ${order.ecommerce}</div>` : ""}
  </div>

  <div class="section">
    <div class="label">Destinatário</div>
    <div class="value big">${order.nomeCliente || "—"}</div>
  </div>

  <div class="section">
    <div class="label">Endereço de Entrega</div>
    <div class="value">${linha1 || "—"}</div>
    ${linha2 ? `<div class="value">${linha2}</div>` : ""}
    ${cep ? `<div class="value">${cep}</div>` : ""}
  </div>

  ${order.numeroEcommerce ? `
  <div class="divider"></div>
  <div class="section">
    <div class="label">Pedido Marketplace</div>
    <div class="value mono" style="font-size:8pt;">${order.numeroEcommerce}</div>
  </div>` : ""}

  <div class="divider"></div>

  <div class="qr-row">
    <canvas id="qr"></canvas>
    <div class="qr-info">
      ${rastreio ? `
      <div class="label">Rastreamento</div>
      <div class="value mono" style="font-size:8.5pt;font-weight:bold;">${rastreio}</div>` : `
      <div class="label">Cód. Pedido</div>
      <div class="value mono">#${order.numero}</div>`}
    </div>
  </div>
</div>
<script>
  QRCode.toCanvas(document.getElementById('qr'), '${qrValue}', {
    width: 80, margin: 1
  }, function() { window.print(); window.onafterprint = function() { window.close(); }; });
<\/script>
</body>
</html>`;
  }

  function handlePrintLabel() {
    if (!data) return;
    setPrinting(true);
    try {
      const html = buildShippingLabelHtml(data);
      const w = window.open("", "_blank", "width=420,height=600");
      if (!w) {
        toast({ title: "Popup bloqueado", description: "Permita popups neste site e tente novamente.", variant: "destructive" });
        return;
      }
      w.document.open();
      w.document.write(html);
      w.document.close();
    } finally {
      setPrinting(false);
    }
  }

  if (isLoading) return (
    <div className="flex items-center gap-2 text-muted-foreground text-sm py-4 px-2">
      <Loader2 size={14} className="animate-spin" /> Carregando detalhes...
    </div>
  );

  if (error || !data) return (
    <div className="text-red-400 text-sm py-2 px-2 flex items-center gap-2">
      <AlertCircle size={14} /> {error?.message ?? "Erro ao carregar"}
    </div>
  );

  const end = data.enderecoEntrega;

  return (
    <div className="border-t border-border mt-3 pt-3 space-y-4">
      {/* Items */}
      <div>
        <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1"><Package size={12} /> ITENS DO PEDIDO</p>
        <div className="space-y-1">
          {data.itens.length === 0 && <p className="text-muted-foreground text-xs">Nenhum item retornado pela API</p>}
          {data.itens.map((it, i) => (
            <div key={i} className="flex justify-between items-start gap-2 text-sm">
              <div className="flex-1 min-w-0">
                <span className="text-foreground">{it.descricao || it.codigo || "Item"}</span>
                {it.codigo && it.descricao && (
                  <span className="text-muted-foreground text-xs ml-2">({it.codigo})</span>
                )}
              </div>
              <div className="text-right shrink-0">
                <span className="text-muted-foreground text-xs">{it.quantidade}× </span>
                <span className="text-foreground">{formatBRL(it.subtotal || it.valorUnitario * it.quantidade)}</span>
              </div>
            </div>
          ))}
        </div>
        {(data.desconto > 0 || data.taxas > 0) && (
          <div className="border-t border-border/50 mt-2 pt-2 space-y-0.5">
            {data.desconto > 0 && <div className="flex justify-between text-xs text-muted-foreground"><span>Desconto</span><span className="text-green-400">-{formatBRL(data.desconto)}</span></div>}
            {data.taxas > 0 && <div className="flex justify-between text-xs text-muted-foreground"><span>Extras/Frete</span><span>{formatBRL(data.taxas)}</span></div>}
          </div>
        )}
        <div className="flex justify-between font-semibold text-sm mt-2 pt-2 border-t border-border/50">
          <span>Total</span>
          <span>{formatBRL(data.valor)}</span>
        </div>
      </div>

      {/* Address */}
      {end && (
        <div>
          <p className="text-xs font-semibold text-muted-foreground mb-1 flex items-center gap-1"><MapPin size={12} /> ENTREGA</p>
          <div className="text-sm text-foreground/80 leading-relaxed">
            {[end.endereco, end.numero, end.complemento].filter(Boolean).join(", ")}
            {end.bairro && <>, {end.bairro}</>}
            <br />
            {[end.cidade, end.uf].filter(Boolean).join(" - ")}
            {end.cep && <> — CEP {end.cep}</>}
          </div>
        </div>
      )}

      {/* Tracking */}
      {data.codigoRastreamento && (
        <div>
          <p className="text-xs font-semibold text-muted-foreground mb-1 flex items-center gap-1"><Truck size={12} /> RASTREAMENTO</p>
          <div className="flex items-center gap-2">
            <span className="text-sm font-mono text-foreground">{data.codigoRastreamento}</span>
            {data.urlRastreamento && (
              <a href={data.urlRastreamento} target="_blank" rel="noreferrer"
                className="text-orange-400 hover:text-orange-300 transition-colors">
                <ExternalLink size={13} />
              </a>
            )}
          </div>
        </div>
      )}

      {/* Notes */}
      {data.observacoes && (
        <div>
          <p className="text-xs font-semibold text-muted-foreground mb-1">OBSERVAÇÕES</p>
          <p className="text-sm text-foreground/70 italic">{data.observacoes}</p>
        </div>
      )}

      {/* Actions */}
      <div className="pt-2 flex gap-2 flex-wrap">
        <Button
          size="sm"
          variant="outline"
          className="gap-2 text-orange-300 border-orange-500/30 hover:bg-orange-500/10"
          onClick={handlePrintLabel}
          disabled={printing}
        >
          {printing
            ? <Loader2 size={14} className="animate-spin" />
            : <Printer size={14} />}
          {printing ? "Gerando..." : "Etiqueta Interna"}
        </Button>
        <a
          href={`https://app.tiny.com.br/pedidos#editar/${orderId}`}
          target="_blank"
          rel="noreferrer"
        >
          <Button
            size="sm"
            variant="outline"
            className="gap-2 text-sky-300 border-sky-500/30 hover:bg-sky-500/10"
          >
            <ExternalLink size={14} />
            Abrir no Tiny ERP
          </Button>
        </a>
      </div>
    </div>
  );
}

function OrderCard({ order }: { order: TinyOrder }) {
  const [expanded, setExpanded] = useState(false);

  const marketplace = order.ecommerce || (
    order.numeroEcommerce?.toLowerCase().includes("shopee") ? "Shopee" :
    order.numeroEcommerce?.toLowerCase().includes("mercado") ? "Mercado Livre" : ""
  );

  return (
    <Card className="border border-border bg-card hover:border-border/80 transition-colors">
      <CardContent className="pt-4 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-semibold text-sm text-white">#{order.numero}</span>
              {order.numeroEcommerce && (
                <span className="font-mono text-xs text-muted-foreground truncate max-w-[180px]"
                  title={order.numeroEcommerce}>
                  {order.numeroEcommerce}
                </span>
              )}
              <Badge className={`text-xs px-2 py-0.5 ${situacaoBadge(order.situacao)}`}>
                {situacaoLabel(order.situacao)}
              </Badge>
              {marketplace && (
                <Badge variant="outline" className="text-xs px-2 py-0.5 text-muted-foreground">
                  {marketplace}
                </Badge>
              )}
            </div>
            <div className="mt-1 flex items-center gap-3 flex-wrap">
              <span className="text-sm text-foreground/80">{order.nomeCliente || "—"}</span>
              <span className="text-sm font-semibold text-orange-300">{formatBRL(order.valor)}</span>
              {order.dataPedido && (
                <span className="text-xs text-muted-foreground">{order.dataPedido}</span>
              )}
            </div>
          </div>
          <button
            onClick={() => setExpanded(e => !e)}
            className="text-muted-foreground hover:text-white transition-colors shrink-0 mt-0.5"
          >
            {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
        </div>

        {expanded && <OrderDetail orderId={order.id} />}
      </CardContent>
    </Card>
  );
}

export default function TinyOrdersPage() {
  const { toast } = useToast();
  const [situacao, setSituacao] = useState("");
  const [pagina, setPagina] = useState(1);
  const [nomeInput, setNomeInput] = useState("");
  const [nome, setNome] = useState("");
  const [numeroInput, setNumeroInput] = useState("");
  const [numero, setNumero] = useState("");
  const [dataInicial, setDataInicial] = useState(defaultDateInicial);
  const [dataFinal, setDataFinal] = useState(defaultDateFinal);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debounceNumRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { setNome(nomeInput); setPagina(1); }, 500);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [nomeInput]);

  useEffect(() => {
    if (debounceNumRef.current) clearTimeout(debounceNumRef.current);
    debounceNumRef.current = setTimeout(() => { setNumero(numeroInput); setPagina(1); }, 500);
    return () => { if (debounceNumRef.current) clearTimeout(debounceNumRef.current); };
  }, [numeroInput]);

  const termNome = nomeInput.trim();
  const termNumero = numeroInput.trim();
  const isSearching = !!(nome.trim() || numero.trim());

  const normalizar = (s: string) =>
    (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  async function fetchPage(p: number) {
    const params = new URLSearchParams({ pagina: String(p) });
    if (situacao) params.set("situacao", situacao);
    if (dataInicial) params.set("dataInicial", toTinyDate(dataInicial));
    if (dataFinal) params.set("dataFinal", toTinyDate(dataFinal));
    const r = await fetch(`/api/tiny/orders?${params}`, { credentials: "include" });
    if (!r.ok) { const e = await r.json(); throw new Error(e.error ?? "Erro"); }
    return r.json() as Promise<{ orders: TinyOrder[]; pagina: number; numPaginas: number }>;
  }

  const { data: searchData, isLoading: searchLoading, error: searchError, refetch: searchRefetch, isFetching: searchFetching } = useQuery<TinyOrder[]>({
    queryKey: ["tiny-orders-search", situacao, nome, numero, dataInicial, dataFinal],
    queryFn: async () => {
      const first = await fetchPage(1);
      const totalPages = Math.min(first.numPaginas, 15);
      let all: TinyOrder[] = [...first.orders];
      if (totalPages > 1) {
        const rest = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, i) => fetchPage(i + 2))
        );
        rest.forEach(r => { all = [...all, ...r.orders]; });
      }
      return all;
    },
    enabled: isSearching,
    staleTime: 60_000,
  });

  const { data: pageData, isLoading: pageLoading, error: pageError, refetch: pageRefetch, isFetching: pageFetching } = useQuery<{
    orders: TinyOrder[];
    pagina: number;
    numPaginas: number;
  }>({
    queryKey: ["tiny-orders-page", situacao, pagina, dataInicial, dataFinal],
    queryFn: () => fetchPage(pagina),
    enabled: !isSearching,
    staleTime: 30_000,
  });

  const isLoading = isSearching ? searchLoading : pageLoading;
  const isFetching = isSearching ? searchFetching : pageFetching;
  const error = (isSearching ? searchError : pageError) as Error | null;
  const numPaginas = pageData?.numPaginas ?? 1;
  const doRefetch = () => { isSearching ? searchRefetch() : pageRefetch(); };

  const rawOrders: TinyOrder[] = isSearching
    ? (searchData ?? [])
    : (pageData?.orders ?? []);

  const orders = rawOrders.filter(o => {
    if (termNome && !normalizar(o.nomeCliente).includes(normalizar(termNome))) return false;
    if (termNumero) {
      const matchNum = normalizar(o.numero).includes(normalizar(termNumero));
      const matchEcomm = normalizar(o.numeroEcommerce).includes(normalizar(termNumero));
      if (!matchNum && !matchEcomm) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5 max-w-3xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <ShoppingBag size={22} className="text-orange-400" />
            Pedidos Tiny ERP
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Shopee · Mercado Livre · Amazon · Shein · TEMU
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => { doRefetch(); toast({ title: "Atualizando pedidos..." }); }}
          disabled={isFetching}
          className="gap-2"
        >
          <RefreshCw size={14} className={isFetching ? "animate-spin" : ""} />
          Atualizar
        </Button>
      </div>

      {/* Search + Date filters */}
      <div className="space-y-3">
        {/* Search fields row */}
        <div className="flex gap-2">
          {/* Customer name search */}
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Nome do cliente..."
              value={nomeInput}
              onChange={e => setNomeInput(e.target.value)}
              className="pl-8 pr-8 bg-background"
            />
            {nomeInput && (
              <button
                onClick={() => { setNomeInput(""); setNome(""); }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>
          {/* Order number search */}
          <div className="relative w-44">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono">#</span>
            <Input
              placeholder="Nº do pedido..."
              value={numeroInput}
              onChange={e => setNumeroInput(e.target.value)}
              className="pl-7 pr-8 bg-background font-mono"
            />
            {numeroInput && (
              <button
                onClick={() => { setNumeroInput(""); setNumero(""); }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Date range */}
        <div className="flex items-center gap-2 flex-wrap">
          <CalendarRange size={14} className="text-muted-foreground shrink-0" />
          <span className="text-xs text-muted-foreground">De</span>
          <input
            type="date"
            value={dataInicial}
            onChange={e => { setDataInicial(e.target.value); setPagina(1); }}
            className="text-xs bg-background border border-border rounded-md px-2 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-orange-500/50"
          />
          <span className="text-xs text-muted-foreground">até</span>
          <input
            type="date"
            value={dataFinal}
            onChange={e => { setDataFinal(e.target.value); setPagina(1); }}
            className="text-xs bg-background border border-border rounded-md px-2 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-orange-500/50"
          />
          <button
            onClick={() => { setDataInicial(defaultDateInicial()); setDataFinal(defaultDateFinal()); setPagina(1); }}
            className="text-xs text-muted-foreground hover:text-orange-300 transition-colors underline-offset-2 hover:underline"
          >
            últimos 90 dias
          </button>
        </div>
      </div>

      {/* Status filter */}
      <div className="flex items-center gap-2 flex-wrap">
        {SITUACOES.map(s => (
          <button
            key={s.value}
            onClick={() => { setSituacao(s.value); setPagina(1); }}
            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
              situacao === s.value
                ? "bg-orange-500/20 border-orange-500/40 text-orange-300 font-semibold"
                : "border-border text-muted-foreground hover:text-white"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {isLoading && (
        <div className="flex items-center gap-3 text-muted-foreground py-12 justify-center">
          <Loader2 size={20} className="animate-spin" />
          <span>{isSearching ? "Buscando em todas as páginas..." : "Buscando pedidos no Tiny ERP..."}</span>
        </div>
      )}

      {error && (
        <Card className="border-red-500/30 bg-red-500/5">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start gap-3">
              <AlertCircle size={20} className="text-red-400 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold text-red-300">Erro ao carregar pedidos</p>
                <p className="text-sm text-red-400/80 mt-1">{error.message}</p>
                <p className="text-xs text-muted-foreground mt-2">
                  Verifique se o token Tiny está correto nas configurações.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {!isLoading && !error && orders.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
          <Search size={40} className="opacity-30" />
          <p className="text-sm">Nenhum pedido encontrado com este status.</p>
          <button onClick={() => setSituacao("")} className="text-orange-400 text-sm hover:underline">
            Ver todos os pedidos
          </button>
        </div>
      )}

      {!isLoading && !error && orders.length > 0 && (
        <>
          <p className="text-xs text-muted-foreground">
            {orders.length} pedido{orders.length !== 1 ? "s" : ""} — página {pagina} de {numPaginas}
          </p>
          <div className="space-y-3">
            {orders.map(o => <OrderCard key={o.id} order={o} />)}
          </div>

          {/* Pagination */}
          {numPaginas > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button variant="outline" size="sm" disabled={pagina <= 1}
                onClick={() => setPagina(p => p - 1)}>
                Anterior
              </Button>
              <span className="text-sm text-muted-foreground">{pagina} / {numPaginas}</span>
              <Button variant="outline" size="sm" disabled={pagina >= numPaginas}
                onClick={() => setPagina(p => p + 1)}>
                Próxima
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
