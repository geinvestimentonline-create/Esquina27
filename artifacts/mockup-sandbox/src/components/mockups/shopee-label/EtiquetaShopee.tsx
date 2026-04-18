import React from "react";

const Barcode = ({ value }: { value: string }) => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
    <div style={{ display: "flex", gap: 1, height: 48 }}>
      {Array.from({ length: 60 }).map((_, i) => (
        <div
          key={i}
          style={{
            width: i % 3 === 0 ? 3 : i % 5 === 0 ? 2 : 1,
            height: "100%",
            backgroundColor: "#000",
            opacity: [2, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47].includes(i) ? 0 : 1,
          }}
        />
      ))}
    </div>
    <span style={{ fontSize: 9, letterSpacing: 2, fontFamily: "monospace" }}>{value}</span>
  </div>
);

const QRBlock = ({ size = 60 }: { size?: number }) => (
  <div
    style={{
      width: size,
      height: size,
      border: "2px solid #000",
      display: "grid",
      gridTemplateColumns: "repeat(7,1fr)",
      gridTemplateRows: "repeat(7,1fr)",
      padding: 3,
      background: "#fff",
    }}
  >
    {Array.from({ length: 49 }).map((_, i) => {
      const r = Math.floor(i / 7), c = i % 7;
      const corner =
        (r < 3 && c < 3) || (r < 3 && c > 3) || (r > 3 && c < 3);
      const filled = corner || [10, 12, 14, 25, 27, 30, 33, 36, 38, 40, 44].includes(i) || Math.random() > 0.55;
      return (
        <div key={i} style={{ background: filled ? "#000" : "#fff", borderRadius: 1 }} />
      );
    })}
  </div>
);

export default function EtiquetaShopee() {
  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#f3f4f6",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        fontFamily: "Arial, sans-serif",
      }}
    >
      <div
        style={{
          width: 380,
          border: "2px solid #000",
          backgroundColor: "#fff",
          fontSize: 11,
        }}
      >
        {/* Header Shopee */}
        <div
          style={{
            background: "#ee4d2d",
            padding: "8px 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div
              style={{
                background: "#fff",
                color: "#ee4d2d",
                fontWeight: 900,
                fontSize: 18,
                padding: "2px 8px",
                borderRadius: 4,
                letterSpacing: -1,
              }}
            >
              shopee
            </div>
            <span style={{ color: "#fff", fontSize: 10, fontWeight: 600 }}>
              Entrega Shopee
            </span>
          </div>
          <div style={{ color: "#fff", fontSize: 10, textAlign: "right" }}>
            <div style={{ fontWeight: 700 }}>SEDEX / PAC</div>
            <div>Correios</div>
          </div>
        </div>

        {/* Rastreio */}
        <div
          style={{
            padding: "8px 12px",
            borderBottom: "2px dashed #000",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 4,
          }}
        >
          <Barcode value="SH 2742 7001 0327 4 BR" />
          <div style={{ fontSize: 10, color: "#555", marginTop: 2 }}>
            Código de rastreio: <strong>SH274270010327</strong>
          </div>
        </div>

        {/* Remetente / Destinatário */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", borderBottom: "1px solid #ccc" }}>
          {/* De */}
          <div
            style={{
              padding: "8px 10px",
              borderRight: "1px solid #ccc",
            }}
          >
            <div
              style={{
                fontSize: 9,
                fontWeight: 700,
                color: "#ee4d2d",
                textTransform: "uppercase",
                marginBottom: 4,
              }}
            >
              ✦ REMETENTE
            </div>
            <div style={{ fontWeight: 700, fontSize: 11 }}>Galpão 27</div>
            <div style={{ color: "#444", fontSize: 10, lineHeight: 1.4 }}>
              R. das Fábricas, 27
              <br />
              Bairro Industrial
              <br />
              São Paulo / SP
              <br />
              CEP: 03001-000
            </div>
            <div style={{ marginTop: 4, fontSize: 9, color: "#666" }}>
              CNPJ: 12.345.678/0001-99
            </div>
          </div>
          {/* Para */}
          <div style={{ padding: "8px 10px" }}>
            <div
              style={{
                fontSize: 9,
                fontWeight: 700,
                color: "#000",
                textTransform: "uppercase",
                marginBottom: 4,
              }}
            >
              ✦ DESTINATÁRIO
            </div>
            <div style={{ fontWeight: 700, fontSize: 11 }}>Maria S.</div>
            <div style={{ color: "#444", fontSize: 10, lineHeight: 1.4 }}>
              Rua das Flores, 142 Apto 5
              <br />
              Jardim Primavera
              <br />
              Campinas / SP
              <br />
              CEP: 13010-050
            </div>
            <div style={{ marginTop: 4, fontSize: 9, color: "#666" }}>
              Tel: (19) 9****-8523
            </div>
          </div>
        </div>

        {/* Pedido + Produtos */}
        <div style={{ padding: "8px 12px", borderBottom: "1px solid #ccc" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: 6,
            }}
          >
            <div>
              <span style={{ fontSize: 9, color: "#888" }}>Nº PEDIDO </span>
              <strong style={{ fontSize: 11 }}>250418-ABC12345</strong>
            </div>
            <div>
              <span style={{ fontSize: 9, color: "#888" }}>LOJA </span>
              <strong style={{ fontSize: 10 }}>Galpão 27 — Loja 1</strong>
            </div>
          </div>

          {/* Produto */}
          <div
            style={{
              background: "#f9f9f9",
              border: "1px solid #e0e0e0",
              borderRadius: 4,
              padding: "6px 8px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 11 }}>
                  Calça Jeans Skinny Feminina
                </div>
                <div style={{ color: "#555", fontSize: 10, marginTop: 2 }}>
                  Variação: <strong>Azul Escuro / Tamanho 38</strong>
                </div>
                <div style={{ color: "#777", fontSize: 9, marginTop: 2 }}>
                  SKU Shopee: <span style={{ fontFamily: "monospace" }}>CJ-SKIN-AE-38</span>
                  &nbsp;|&nbsp;
                  SKU Interno: <span style={{ fontFamily: "monospace" }}>G27-001-AE-38</span>
                </div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0, marginLeft: 8 }}>
                <div style={{ fontSize: 10, color: "#888" }}>Qtd</div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>1</div>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6, gap: 12 }}>
            <div style={{ fontSize: 10, color: "#888" }}>
              Peso: <strong style={{ color: "#000" }}>0,4 kg</strong>
            </div>
            <div style={{ fontSize: 10, color: "#888" }}>
              Valor declarado: <strong style={{ color: "#ee4d2d" }}>R$ 89,90</strong>
            </div>
          </div>
        </div>

        {/* QR + Info extra */}
        <div
          style={{
            padding: "8px 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <QRBlock size={72} />
          <div style={{ flex: 1, fontSize: 9, color: "#555", lineHeight: 1.6 }}>
            <div>
              <strong>Data do pedido:</strong> 18/04/2026
            </div>
            <div>
              <strong>Prazo de entrega:</strong> 25/04/2026
            </div>
            <div>
              <strong>Modalidade:</strong> Shopee Xpress / SEDEX
            </div>
            <div style={{ marginTop: 4, color: "#999", fontSize: 8 }}>
              Gerado automaticamente pelo Galpão 27 Stock Control
            </div>
          </div>
          <div
            style={{
              writing: "vertical-lr",
              transform: "rotate(180deg)",
              fontSize: 8,
              color: "#bbb",
              textAlign: "center",
              writingMode: "vertical-lr",
            }}
          >
            SHOPEE BR — 2026
          </div>
        </div>

        {/* Rodapé */}
        <div
          style={{
            background: "#f5f5f5",
            padding: "5px 12px",
            borderTop: "1px solid #ddd",
            display: "flex",
            justifyContent: "space-between",
            fontSize: 8,
            color: "#999",
          }}
        >
          <span>shopee.com.br/seller/galpao27</span>
          <span>Não recuse a entrega. Em caso de avaria, registre foto.</span>
        </div>
      </div>
    </div>
  );
}
