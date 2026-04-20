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

const PAGE_SIZE: Record<PrintLabelSize, { w: string; h: string; qrMm: number; fontSize: { sku: string; name: string; tag: string; ext: string }; imgMm: number; gap: string; pad: string }> = {
  "60x40": {
    w: "60mm", h: "40mm", qrMm: 26, imgMm: 26,
    fontSize: { sku: "9pt", name: "6pt", tag: "6pt", ext: "5.5pt" },
    gap: "3mm", pad: "2.5mm",
  },
  "50x25": {
    w: "50mm", h: "25mm", qrMm: 17, imgMm: 17,
    fontSize: { sku: "7.5pt", name: "5pt", tag: "5pt", ext: "4.5pt" },
    gap: "2mm", pad: "2mm",
  },
};

export async function printLabels(
  variations: PrintVariation[],
  size: PrintLabelSize
): Promise<void> {
  const cfg = PAGE_SIZE[size];

  const qrDataUrls: string[] = await Promise.all(
    variations.map(v =>
      QRCode.toDataURL(v.sku, {
        margin: 1,
        width: size === "60x40" ? 200 : 130,
        color: { dark: "#000", light: "#fff" },
      })
    )
  );

  const labelsHtml = variations
    .map(
      (v, i) => `
    <div class="label">
      <img src="${qrDataUrls[i]}" alt="QR" />
      <div class="info">
        <div class="sku">${v.sku}</div>
        ${size === "60x40" ? `<div class="name">${v.productName}</div><div class="color">${v.productColor}</div>` : ""}
        <div class="tags">
          <span class="tag">TAM: ${v.size}</span>
        </div>
        ${v.externalSku ? `<div class="ext">Ext: ${v.externalSku}</div>` : ""}
      </div>
    </div>`
    )
    .join("\n");

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Etiquetas QR Code</title>
  <style>
    @page {
      size: ${cfg.w} ${cfg.h};
      margin: 0;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      font-family: Arial, sans-serif;
      background: white;
      color: black;
      width: ${cfg.w};
    }
    .label {
      width: ${cfg.w};
      height: ${cfg.h};
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: ${cfg.gap};
      padding: ${cfg.pad};
      overflow: hidden;
      page-break-after: always;
    }
    .label:last-child { page-break-after: auto; }
    .label img {
      width: ${cfg.imgMm}mm;
      height: ${cfg.imgMm}mm;
      flex-shrink: 0;
    }
    .label .info {
      flex: 1;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      gap: 1mm;
    }
    .label .sku {
      font-family: monospace;
      font-size: ${cfg.fontSize.sku};
      font-weight: bold;
      word-break: break-all;
      line-height: 1.2;
    }
    .label .name {
      font-size: ${cfg.fontSize.name};
      font-weight: bold;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .label .color {
      font-size: ${cfg.fontSize.name};
      color: #555;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .label .tags { display: flex; gap: 1mm; align-items: center; flex-wrap: wrap; }
    .label .tag {
      font-size: ${cfg.fontSize.tag};
      font-weight: bold;
      background: #eee;
      padding: 0.3mm 1.2mm;
      border-radius: 1mm;
    }
    .label .ext {
      font-size: ${cfg.fontSize.ext};
      color: #666;
    }
  </style>
</head>
<body>
  ${labelsHtml}
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 300);
    };
  </script>
</body>
</html>`;

  const win = window.open("", "_blank", "width=600,height=400");
  if (!win) {
    alert("Permita pop-ups para imprimir as etiquetas.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
