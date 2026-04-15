import { useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG as QRCode } from "qrcode.react";
import { Printer, Search, CheckSquare, Square, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type LabelSize = "60x40" | "50x25";

interface Variation {
  id: number;
  sku: string;
  size: string;
  quantity: number;
  productName: string;
  productColor: string;
  productCode: string;
}

async function apiFetch(url: string) {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new Error("Erro");
  return res.json();
}

function LabelPreview({ variation, size }: { variation: Variation; size: LabelSize }) {
  const is60x40 = size === "60x40";
  return (
    <div
      className="label-item bg-white text-black border border-gray-300 flex items-center gap-1 overflow-hidden"
      style={{
        width: is60x40 ? "60mm" : "50mm",
        height: is60x40 ? "40mm" : "25mm",
        padding: is60x40 ? "2mm" : "1.5mm",
        boxSizing: "border-box",
        pageBreakInside: "avoid",
        breakInside: "avoid",
      }}
    >
      <QRCode
        value={variation.sku}
        size={is60x40 ? 80 : 55}
        level="M"
        style={{ flexShrink: 0 }}
      />
      <div style={{ flex: 1, minWidth: 0, paddingLeft: "1.5mm" }}>
        <div style={{ fontSize: is60x40 ? "7pt" : "5.5pt", fontWeight: "bold", lineHeight: 1.2, overflow: "hidden", maxHeight: is60x40 ? "8mm" : "6mm" }}>
          {variation.productName}
        </div>
        <div style={{ fontSize: is60x40 ? "6pt" : "5pt", color: "#555", marginTop: "0.5mm" }}>
          {variation.productColor}
        </div>
        <div style={{ fontSize: is60x40 ? "7pt" : "5.5pt", fontWeight: "bold", marginTop: "0.5mm" }}>
          TAM: {variation.size}
        </div>
        <div style={{ fontSize: is60x40 ? "5.5pt" : "4.5pt", fontFamily: "monospace", marginTop: "0.5mm", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {variation.sku}
        </div>
      </div>
    </div>
  );
}

export default function LabelsBatchPage() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [labelSize, setLabelSize] = useState<LabelSize>("60x40");
  const printRef = useRef<HTMLDivElement>(null);

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["labels-batch-products"],
    queryFn: () => apiFetch("/api/pricing/products"),
  });

  const allVariations: Variation[] = (products as Array<{
    id: number; code: string; name: string; color: string;
    variations: Array<{ id: number; sku: string; size: string; quantity: number }>;
  }>).flatMap(p =>
    p.variations.map(v => ({
      id: v.id,
      sku: v.sku,
      size: v.size,
      quantity: v.quantity,
      productName: p.name,
      productColor: p.color,
      productCode: p.code,
    }))
  );

  const filtered = allVariations.filter(v => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return v.sku.toLowerCase().includes(q) || v.productName.toLowerCase().includes(q) ||
           v.productColor.toLowerCase().includes(q) || v.productCode.toLowerCase().includes(q) || v.size.toLowerCase().includes(q);
  });

  const selectedVariations = allVariations.filter(v => selected.has(v.id));

  function toggleAll() {
    if (filtered.every(v => selected.has(v.id))) {
      setSelected(prev => { const n = new Set(prev); filtered.forEach(v => n.delete(v.id)); return n; });
    } else {
      setSelected(prev => { const n = new Set(prev); filtered.forEach(v => n.add(v.id)); return n; });
    }
  }

  function toggleOne(id: number) {
    setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  function handlePrint() {
    const printContent = printRef.current;
    if (!printContent) return;

    const is60x40 = labelSize === "60x40";
    const w = window.open("", "_blank");
    if (!w) return;

    w.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Etiquetas — Galpão 27</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    @page {
      size: A4 portrait;
      margin: 5mm;
    }
    body { font-family: Arial, sans-serif; background: white; }
    .labels-grid {
      display: flex;
      flex-wrap: wrap;
      gap: ${is60x40 ? "2mm" : "1.5mm"};
      align-content: flex-start;
    }
    .label-item {
      background: white;
      border: 1px solid #ccc;
      display: flex;
      align-items: center;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .label-item svg { flex-shrink: 0; }
    .label-info { padding-left: 1.5mm; flex: 1; min-width: 0; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="labels-grid">
    ${selectedVariations.map(v => `
      <div class="label-item" style="width:${labelSize.split('x')[0]}mm;height:${labelSize.split('x')[1]}mm;padding:${is60x40 ? '2' : '1.5'}mm;">
        <svg width="${is60x40 ? 80 : 55}" height="${is60x40 ? 80 : 55}" viewBox="0 0 ${is60x40 ? 80 : 55} ${is60x40 ? 80 : 55}">
          ${printRef.current?.querySelector(`[data-sku="${v.sku}"] svg`)?.innerHTML ?? ""}
        </svg>
        <div class="label-info">
          <div style="font-size:${is60x40 ? '7' : '5.5'}pt;font-weight:bold;line-height:1.2;max-height:${is60x40 ? '8' : '6'}mm;overflow:hidden;">${v.productName}</div>
          <div style="font-size:${is60x40 ? '6' : '5'}pt;color:#555;margin-top:0.5mm;">${v.productColor}</div>
          <div style="font-size:${is60x40 ? '7' : '5.5'}pt;font-weight:bold;margin-top:0.5mm;">TAM: ${v.size}</div>
          <div style="font-size:${is60x40 ? '5.5' : '4.5'}pt;font-family:monospace;margin-top:0.5mm;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${v.sku}</div>
        </div>
      </div>
    `).join("")}
  </div>
  <script>window.onload=function(){window.print();window.onafterprint=function(){window.close();}}</script>
</body>
</html>`);
    w.document.close();
  }

  const allFiltered = filtered.length > 0 && filtered.every(v => selected.has(v.id));

  return (
    <div className="p-6 space-y-5">
      <style>{`@media print { .no-print { display: none !important; } }`}</style>

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Tag size={22} className="text-indigo-400" /> Impressão em Lote de Etiquetas
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">Selecione os SKUs e imprima todas as etiquetas de uma vez</p>
        </div>
        {selected.size > 0 && (
          <Button onClick={handlePrint} className="gap-2 bg-green-600 hover:bg-green-700">
            <Printer size={16} /> Imprimir {selected.size} etiqueta{selected.size !== 1 ? "s" : ""}
          </Button>
        )}
      </div>

      {/* Format + controls */}
      <div className="flex flex-wrap items-center gap-3 bg-card border border-border rounded-xl px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-white">Formato:</span>
          {(["60x40", "50x25"] as LabelSize[]).map(s => (
            <button key={s} onClick={() => setLabelSize(s)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                labelSize === s ? "bg-indigo-600 border-indigo-500 text-white" : "bg-background border-border text-muted-foreground hover:text-white"
              }`}>
              {s} mm
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 ml-auto text-sm text-muted-foreground">
          <span>{selected.size} selecionado{selected.size !== 1 ? "s" : ""}</span>
          {selected.size > 0 && (
            <button onClick={() => setSelected(new Set())} className="text-xs text-red-400 hover:text-red-300 underline">
              limpar
            </button>
          )}
        </div>
      </div>

      {/* Search + select all */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Buscar SKU, produto, cor, tamanho..."
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <Button variant="outline" onClick={toggleAll} className="gap-1.5 shrink-0">
          {allFiltered ? <CheckSquare size={15} /> : <Square size={15} />}
          {allFiltered ? "Desmarcar todos" : "Marcar todos"}
        </Button>
      </div>

      {/* Hidden print area */}
      <div ref={printRef} className="hidden">
        {selectedVariations.map(v => (
          <div key={v.id} data-sku={v.sku}>
            <QRCode value={v.sku} size={80} level="M" />
          </div>
        ))}
      </div>

      {/* Variation list */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground text-sm">Carregando variações...</div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/50 text-muted-foreground text-xs">
                  <th className="px-4 py-3 text-left w-10"></th>
                  <th className="px-4 py-3 text-left font-medium">Produto</th>
                  <th className="px-4 py-3 text-left font-medium">SKU</th>
                  <th className="px-4 py-3 text-left font-medium">Variação</th>
                  <th className="px-4 py-3 text-right font-medium">Estoque</th>
                  <th className="px-4 py-3 text-center font-medium">Prévia</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(v => {
                  const isSel = selected.has(v.id);
                  return (
                    <tr key={v.id}
                      onClick={() => toggleOne(v.id)}
                      className={`border-b border-border/30 cursor-pointer transition-colors ${
                        isSel ? "bg-indigo-600/10 hover:bg-indigo-600/15" : "hover:bg-muted/10"
                      }`}>
                      <td className="px-4 py-3">
                        <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
                          isSel ? "bg-indigo-600 border-indigo-500" : "border-border"
                        }`}>
                          {isSel && <CheckSquare size={12} className="text-white" />}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-white">{v.productName}</p>
                        <p className="text-xs text-muted-foreground">{v.productColor} · #{v.productCode}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-indigo-300 text-xs">{v.sku}</td>
                      <td className="px-4 py-3 text-white">{v.size}</td>
                      <td className="px-4 py-3 text-right">
                        <span className={v.quantity === 0 ? "text-red-400" : v.quantity <= 5 ? "text-amber-400" : "text-green-400"}>
                          {v.quantity}
                        </span>
                      </td>
                      <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                        <div className="flex justify-center">
                          <LabelPreview variation={v} size={labelSize} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground text-sm">Nenhuma variação encontrada</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
