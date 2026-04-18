import { Router } from "express";
import { requireAuth } from "../middlewares/auth";

const router = Router();

const TINY_TOKEN = process.env.TINY_API_TOKEN ?? "";
const TINY_BASE = "https://api.tiny.com.br/api2";

async function tinyGet(endpoint: string, params: Record<string, string> = {}) {
  const qs = new URLSearchParams({ token: TINY_TOKEN, formato: "JSON", ...params });
  const url = `${TINY_BASE}/${endpoint}?${qs.toString()}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Tiny HTTP ${res.status}`);
  return res.json();
}

function parseBRL(val: string | number | undefined): number {
  if (!val) return 0;
  return parseFloat(String(val).replace(",", ".")) || 0;
}

function formatOrder(raw: any) {
  return {
    id: String(raw.id ?? ""),
    numero: String(raw.numero ?? raw.id ?? ""),
    numeroEcommerce: raw.numero_ecommerce ?? "",
    dataPedido: raw.data_pedido ?? "",
    dataPrevista: raw.data_prevista ?? "",
    nomeCliente: raw.nome ?? raw.nome_contato ?? "",
    valor: parseBRL(raw.valor),
    situacao: raw.situacao ?? "",
    codigoRastreamento: raw.codigo_rastreamento ?? "",
    urlRastreamento: raw.url_rastreamento ?? "",
    ecommerce: raw.ecommerce ?? raw.forma_pagamento ?? "",
    loja: raw.id_lista_preco ?? "",
  };
}

function formatOrderDetail(raw: any) {
  const base = formatOrder(raw);
  const itens = (raw.itens ?? []).map((i: any) => {
    const it = i.item ?? i;
    return {
      id: String(it.id ?? ""),
      codigo: it.codigo ?? it.codigo_item ?? "",
      descricao: it.descricao ?? it.nome ?? "",
      quantidade: parseFloat(String(it.quantidade ?? 1)),
      valorUnitario: parseBRL(it.valor_unitario),
      subtotal: parseBRL(it.valor),
    };
  });
  return {
    ...base,
    itens,
    enderecoEntrega: raw.endereco_entrega ?? null,
    transportador: raw.transportador ?? null,
    observacoes: raw.observacoes ?? raw.obs ?? "",
    taxas: parseBRL(raw.total_extras),
    desconto: parseBRL(raw.desconto),
  };
}

router.get("/tiny/orders", requireAuth, async (req, res): Promise<void> => {
  if (!TINY_TOKEN) {
    res.status(503).json({ error: "Token Tiny não configurado" });
    return;
  }
  const situacao = String(req.query.situacao ?? "");
  const pagina = String(req.query.pagina ?? "1");
  const nome = String(req.query.nome ?? "");
  const numero = String(req.query.numero ?? "");
  const dataInicial = String(req.query.dataInicial ?? "");
  const dataFinal = String(req.query.dataFinal ?? "");

  try {
    const params: Record<string, string> = { pagina };
    if (situacao) params.situacao = situacao;
    if (nome) params.nome = nome;
    if (numero) params.numero = numero;
    if (dataInicial) params.dataInicial = dataInicial;
    if (dataFinal) params.dataFinal = dataFinal;

    const data = await tinyGet("pedidos.pesquisa.php", params);
    const retorno = data?.retorno;

    if (retorno?.status === "Erro") {
      const errs: string[] = (retorno.erros ?? []).map((e: any) => e.erro ?? JSON.stringify(e));
      const msg = errs.join("; ");
      if (msg.toLowerCase().includes("não retornou") || msg.toLowerCase().includes("nao retornou")) {
        res.json({ orders: [], pagina: parseInt(pagina, 10), numPaginas: 1 });
        return;
      }
      res.status(400).json({ error: msg });
      return;
    }

    const rawList: any[] = retorno?.pedidos ?? [];
    const orders = rawList.map((p: any) => formatOrder(p.pedido ?? p));
    const numPaginas = parseInt(String(retorno?.numero_paginas ?? "1"), 10);

    res.json({ orders, pagina: parseInt(pagina, 10), numPaginas });
  } catch (err: any) {
    console.error("Tiny orders error:", err);
    res.status(502).json({ error: "Erro ao conectar com Tiny ERP: " + err.message });
  }
});

router.get("/tiny/orders/:id", requireAuth, async (req, res): Promise<void> => {
  if (!TINY_TOKEN) {
    res.status(503).json({ error: "Token Tiny não configurado" });
    return;
  }
  try {
    const data = await tinyGet("pedido.obter.php", { id: req.params.id });
    const retorno = data?.retorno;
    if (retorno?.status === "Erro") {
      const errs: string[] = (retorno.erros ?? []).map((e: any) => e.erro ?? JSON.stringify(e));
      res.status(400).json({ error: errs.join("; ") });
      return;
    }
    const raw = retorno?.pedido;
    if (!raw) { res.status(404).json({ error: "Pedido não encontrado" }); return; }
    res.json(formatOrderDetail(raw));
  } catch (err: any) {
    console.error("Tiny order detail error:", err);
    res.status(502).json({ error: "Erro ao conectar com Tiny ERP: " + err.message });
  }
});

router.get("/tiny/orders/:id/labels", requireAuth, async (req, res): Promise<void> => {
  if (!TINY_TOKEN) {
    res.status(503).json({ error: "Token Tiny não configurado" });
    return;
  }
  try {
    const data = await tinyGet("pedido.obter.etiquetas.php", { id: req.params.id });
    const retorno = data?.retorno;
    if (retorno?.status === "Erro") {
      const errs: string[] = (retorno.erros ?? []).map((e: any) => e.erro ?? JSON.stringify(e));
      res.status(400).json({ error: errs.join("; ") });
      return;
    }
    res.json(retorno ?? {});
  } catch (err: any) {
    console.error("Tiny labels error:", err);
    res.status(502).json({ error: "Erro ao conectar com Tiny ERP: " + err.message });
  }
});

router.get("/tiny/status", requireAuth, async (req, res): Promise<void> => {
  if (!TINY_TOKEN) {
    res.json({ configured: false });
    return;
  }
  try {
    const data = await tinyGet("info.php");
    res.json({ configured: true, info: data?.retorno ?? {} });
  } catch (err: any) {
    res.json({ configured: true, error: err.message });
  }
});

export default router;
