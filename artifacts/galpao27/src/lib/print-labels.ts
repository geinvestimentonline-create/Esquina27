import QRCode from "qrcode";

export interface PrintVariation {
  sku: string;
  size: string;
  productName: string;
  productColor: string;
  quantity: number;
  externalSku?: string | null;
}

export type PrintLabelSize = "60x40" | "50x25";

const LABEL_CSS: Record<PrintLabelSize, string> = {
  "60x40": `
    .label {
      width: 60mm;
      height: 40mm;
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 3mm;
      padding: 3mm;
      box-sizing: border-box;
      border: 0.3mm solid #ccc;
      border-radius: 2mm;
      page-break-inside: avoid;
      break-inside: avoid;
      overflow: hidden;
    }
    .label img { width: 24mm; height: 24mm; flex-shrink: 0; }
    .label .info { flex: 1; overflow: hidden; display: flex; flex-direction: column; gap: 1mm; }
    .label .sku { font-family: monospace; font-size: 5.5pt; font-weight: bold; word-break: break-all; line-height: 1.2; }
    .label .name { font-size: 5pt; color: #555; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .label .tags { display: flex; gap: 1mm; flex-wrap: wrap; align-items: center; }
    .label .tag { font-size: 5pt; font-weight: bold; background: #eee; padding: 0.5mm 1.5mm; border-radius: 1mm; }
    .label .qty { font-size: 7pt; font-weight: 900; color: #000; }
    .label .ext { font-size: 4.5pt; color: #777; }
  `,
  "50x25": `
    .label {
      width: 50mm;
      height: 25mm;
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 2mm;
      padding: 2mm;
      box-sizing: border-box;
      border: 0.3mm solid #ccc;
      border-radius: 1.5mm;
      page-break-inside: avoid;
      break-inside: avoid;
      overflow: hidden;
    }
    .label img { width: 16mm; height: 16mm; flex-shrink: 0; }
    .label .info { flex: 1; overflow: hidden; display: flex; flex-direction: column; gap: 0.8mm; }
    .label .sku { font-family: monospace; font-size: 4.5pt; font-weight: bold; word-break: break-all; line-height: 1.2; }
    .label .name { font-size: 4pt; color: #555; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .label .tags { display: flex; gap: 1mm; flex-wrap: wrap; align-items: center; }
    .label .tag { font-size: 4pt; font-weight: bold; background: #eee; padding: 0.3mm 1mm; border-radius: 1mm; }
    .label .qty { font-size: 6pt; font-weight: 900; color: #000; }
    .label .ext { font-size: 3.5pt; color: #777; }
  `,
};

export async function printLabels(
  variations: PrintVariation[],
  size: PrintLabelSize
): Promise<void> {
  const qrDataUrls: string[] = await Promise.all(
    variations.map(v =>
      QRCode.toDataURL(v.sku, {
        margin: 1,
        width: size === "60x40" ? 120 : 80,
        color: { dark: "#000", light: "#fff" },
      })
    )
  );

  const labelsHtml = variations
    .map(
      (v, i) => `
    <div class="label">
      <img src="${qrDataUrls[i]}" alt="QR ${v.sku}" />
      <div class="info">
        <div class="sku">${v.sku}</div>
        ${size === "60x40" ? `<div class="name">${v.productName} · ${v.productColor}</div>` : ""}
        <div class="tags">
          <span class="tag">Tam ${v.size}</span>
        </div>
        <div class="qty">${v.quantity} un.</div>
        ${v.externalSku ? `<div class="ext">Ext: ${v.externalSku}</div>` : ""}
      </div>
    </div>`
    )
    .join("\n");

  const perRow = size === "60x40" ? 3 : 4;
  const gap = size === "60x40" ? "4mm" : "3mm";

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Etiquetas QR Code</title>
  <style>
    @page {
      margin: 10mm;
      size: A4 portrait;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: Arial, sans-serif;
      background: white;
      color: black;
    }
    .grid {
      display: flex;
      flex-wrap: wrap;
      gap: ${gap};
    }
    ${LABEL_CSS[size]}
  </style>
</head>
<body>
  <div class="grid">
    ${labelsHtml}
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 300);
    };
  </script>
</body>
</html>`;

  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) {
    alert("Permita pop-ups para imprimir as etiquetas.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
