import React from "react";

const QRBlock = ({ size = 90 }: { size?: number }) => (
  <div style={{ width: size, height: size, border: "2px solid #000", display: "grid", gridTemplateColumns: "repeat(9,1fr)", gridTemplateRows: "repeat(9,1fr)", padding: 4, background: "#fff", flexShrink: 0 }}>
    {Array.from({ length: 81 }).map((_, i) => {
      const r = Math.floor(i / 9), c = i % 9;
      const corner = (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3);
      const filled = corner || [12,14,20,22,40,42,45,50,54,58,60,65,70].includes(i) || (i % 7 === 0) || (i % 11 === 3);
      return <div key={i} style={{ background: filled ? "#000" : "#fff" }} />;
    })}
  </div>
);

export default function EtiquetaShopee() {
  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#e5e7eb", display: "flex", alignItems: "center", justifyContent: "center", padding: 32, fontFamily: "Arial, sans-serif" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 24, alignItems: "center" }}>
        <p style={{ fontSize: 12, color: "#666", marginBottom: 0 }}>Tamanho real: 100 × 150 mm</p>

        {/* Label */}
        <div style={{ width: 378, height: 567, border: "2px solid #000", background: "#fff", display: "flex", flexDirection: "column", boxShadow: "0 4px 24px rgba(0,0,0,0.15)" }}>

          {/* Header — black bar */}
          <div style={{ background: "#111", color: "#fff", padding: "8px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
            <span style={{ fontSize: 16, fontWeight: 900, letterSpacing: 0.5 }}>GALPÃO 27</span>
            <span style={{ fontSize: 9, color: "#aaa" }}>Etiqueta de Expedição</span>
          </div>

          {/* QR + Info */}
          <div style={{ display: "flex", alignItems: "flex-start", padding: "14px 14px 10px", gap: 14, flex: 1 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, flexShrink: 0 }}>
              <QRBlock size={120} />
              <span style={{ fontSize: 7, color: "#888", textAlign: "center", lineHeight: 1.3 }}>Escaneie para<br />identificar</span>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 900, lineHeight: 1.25, color: "#000" }}>
                Calça Jeans Skinny Feminina
              </div>
              <div style={{ fontSize: 10, color: "#555", marginTop: 5 }}>Azul Escuro</div>
              <div style={{
                display: "inline-block", marginTop: 10,
                background: "#111", color: "#fff",
                fontSize: 28, fontWeight: 900,
                padding: "4px 18px", borderRadius: 6, letterSpacing: 1,
              }}>
                38
              </div>
            </div>
          </div>

          {/* Divider */}
          <div style={{ borderTop: "1px dashed #ccc", margin: "0 14px" }} />

          {/* SKU block */}
          <div style={{ padding: "10px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 7, fontWeight: 700, textTransform: "uppercase", background: "#f0f0f0", color: "#555", padding: "2px 5px", borderRadius: 3, flexShrink: 0 }}>
                SKU Interno
              </span>
              <span style={{ fontSize: 10, fontFamily: "monospace", fontWeight: 700, color: "#000" }}>G27-001-AE-38</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 7, fontWeight: 700, textTransform: "uppercase", background: "#fff0e6", color: "#c05000", padding: "2px 5px", borderRadius: 3, flexShrink: 0 }}>
                Marketplace
              </span>
              <span style={{ fontSize: 10, fontFamily: "monospace", color: "#555" }}>CJ-SKIN-AE-38</span>
            </div>
          </div>

          {/* Footer */}
          <div style={{ background: "#f5f5f5", borderTop: "1px solid #ddd", padding: "6px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
            <span style={{ fontSize: 8, color: "#999" }}>18/04/2026 — 09:42</span>
            <span style={{ fontSize: 8, color: "#bbb", fontFamily: "monospace" }}>CAL-001</span>
          </div>
        </div>

        <p style={{ fontSize: 11, color: "#555", textAlign: "center", maxWidth: 380, lineHeight: 1.5 }}>
          Esta etiqueta é gerada automaticamente ao bipar o produto na Estação de Expedição.
          <br />Imprime em papel térmico 100×150mm.
        </p>
      </div>
    </div>
  );
}
