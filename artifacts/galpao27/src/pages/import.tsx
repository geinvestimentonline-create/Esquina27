import { useState, useRef } from "react";
import { Upload, Download, CheckCircle, AlertTriangle, XCircle, FileText, ChevronDown, ChevronUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

type Mode = "add" | "replace";

interface ImportResult {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: { row: number; message: string }[];
}

export default function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [csvPreview, setCsvPreview] = useState<string[][]>([]);
  const [mode, setMode] = useState<Mode>("add");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFile = (f: File) => {
    setFile(f);
    setResult(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split(/\r?\n/).filter(l => l.trim()).slice(0, 6);
      const sep = lines[0]?.includes(";") ? ";" : ",";
      setCsvPreview(lines.map(l => l.split(sep).map(c => c.replace(/"/g, "").trim())));
    };
    reader.readAsText(f, "utf-8");
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f && f.name.endsWith(".csv")) handleFile(f);
  };

  const handleImport = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const text = await file.text();
      const res = await fetch("/api/products/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ csvText: text, mode }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Erro na importação");
      }
      const data: ImportResult = await res.json();
      setResult(data);
      if (data.skipped === 0) {
        toast({ title: "Importação concluída!", description: `${data.created} criados, ${data.updated} atualizados.` });
      } else {
        toast({ title: "Importação com avisos", description: `${data.skipped} linhas ignoradas.`, variant: "destructive" });
      }
    } catch (err: unknown) {
      toast({ title: "Erro", description: (err as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const downloadTemplate = () => {
    window.open("/api/products/import/template", "_blank");
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Importação em Massa</h1>
        <p className="text-muted-foreground text-sm">Suba milhares de produtos de uma vez via planilha CSV</p>
      </div>

      {/* Template download */}
      <Card className="border-card-border bg-primary/5 border-primary/20">
        <CardContent className="p-4 flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold text-sm text-foreground">Primeiro: baixe o modelo de planilha</p>
            <p className="text-xs text-muted-foreground mt-0.5">Preencha no Excel ou Google Sheets e salve como CSV</p>
          </div>
          <Button variant="outline" onClick={downloadTemplate} className="flex-shrink-0">
            <Download size={16} className="mr-2" />
            Baixar Modelo
          </Button>
        </CardContent>
      </Card>

      {/* Format info */}
      <Card className="border-card-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <FileText size={15} className="text-muted-foreground" />
            Formato esperado da planilha
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-muted/50 border-b border-border">
                  {["codigo", "nome", "cor", "tamanho", "quantidade", "limite_baixo*"].map(h => (
                    <th key={h} className="text-left px-4 py-2 font-mono font-bold text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["061385", "Calça Cargo", "PRETO", "42", "10", "5"],
                  ["061385", "Calça Cargo", "PRETO", "44", "8", "5"],
                  ["062100", "Camiseta Básica", "BRANCO", "PE", "20", "3"],
                ].map((row, i) => (
                  <tr key={i} className="border-b border-border">
                    {row.map((cell, j) => (
                      <td key={j} className="px-4 py-2 font-mono text-foreground">{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 py-2 text-xs text-muted-foreground border-t border-border">
            * <strong>limite_baixo</strong> é opcional (padrão: 5). Uma linha por variação. Separador: vírgula ou ponto-e-vírgula. Aceita acentuação nos cabeçalhos.
          </p>
        </CardContent>
      </Card>

      {/* Mode */}
      <Card className="border-card-border">
        <CardContent className="p-4 space-y-3">
          <p className="text-sm font-semibold">Modo de importação</p>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setMode("add")}
              className={`p-3 rounded-lg border text-left transition-colors ${mode === "add" ? "border-primary bg-primary/5" : "border-border hover:bg-muted"}`}
            >
              <p className="text-sm font-semibold">Somar ao existente</p>
              <p className="text-xs text-muted-foreground mt-0.5">Se o produto já existe, soma a quantidade</p>
            </button>
            <button
              onClick={() => setMode("replace")}
              className={`p-3 rounded-lg border text-left transition-colors ${mode === "replace" ? "border-primary bg-primary/5" : "border-border hover:bg-muted"}`}
            >
              <p className="text-sm font-semibold">Substituir quantidade</p>
              <p className="text-xs text-muted-foreground mt-0.5">Sobrescreve o estoque atual com o valor da planilha</p>
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Upload area */}
      <Card className="border-card-border">
        <CardContent className="p-4 space-y-4">
          <div
            className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
              file ? "border-primary/40 bg-primary/5" : "border-border hover:border-primary/40 hover:bg-muted/30"
            }`}
            onDragOver={e => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={32} className={`mx-auto mb-3 ${file ? "text-primary" : "text-muted-foreground/50"}`} />
            {file ? (
              <>
                <p className="font-semibold text-foreground">{file.name}</p>
                <p className="text-sm text-muted-foreground mt-1">{(file.size / 1024).toFixed(0)} KB — clique para trocar</p>
              </>
            ) : (
              <>
                <p className="font-semibold text-foreground">Arraste o arquivo CSV ou clique para selecionar</p>
                <p className="text-sm text-muted-foreground mt-1">Apenas arquivos .csv</p>
              </>
            )}
          </div>
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />

          {/* Preview */}
          {csvPreview.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground mb-2 font-medium">Prévia das primeiras linhas:</p>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/50 border-b border-border">
                      {csvPreview[0]?.map((h, i) => (
                        <th key={i} className="text-left px-3 py-2 font-mono font-bold text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {csvPreview.slice(1).map((row, i) => (
                      <tr key={i} className="border-b border-border last:border-0">
                        {row.map((cell, j) => (
                          <td key={j} className="px-3 py-1.5 font-mono text-foreground">{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <Button onClick={handleImport} disabled={!file || loading} className="w-full" data-testid="button-import">
            <Upload size={16} className="mr-2" />
            {loading ? "Importando... aguarde" : "Iniciar Importação"}
          </Button>
        </CardContent>
      </Card>

      {/* Result */}
      {result && (
        <Card className={`border-2 ${result.skipped === 0 ? "border-green-300" : "border-amber-300"}`}>
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              {result.skipped === 0 ? (
                <CheckCircle size={20} className="text-green-600" />
              ) : (
                <AlertTriangle size={20} className="text-amber-600" />
              )}
              <p className="font-bold text-foreground">Importação concluída</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-muted rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-foreground">{result.total}</p>
                <p className="text-xs text-muted-foreground">Total de linhas</p>
              </div>
              <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-green-700">{result.created}</p>
                <p className="text-xs text-green-600">Criados</p>
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-blue-700">{result.updated}</p>
                <p className="text-xs text-blue-600">Atualizados</p>
              </div>
              <div className={`rounded-lg p-3 text-center border ${result.skipped > 0 ? "bg-amber-50 border-amber-200" : "bg-muted border-border"}`}>
                <p className={`text-2xl font-bold ${result.skipped > 0 ? "text-amber-700" : "text-muted-foreground"}`}>{result.skipped}</p>
                <p className={`text-xs ${result.skipped > 0 ? "text-amber-600" : "text-muted-foreground"}`}>Ignorados</p>
              </div>
            </div>

            {result.errors.length > 0 && (
              <div>
                <button
                  onClick={() => setShowErrors(!showErrors)}
                  className="flex items-center gap-2 text-sm text-amber-700 font-medium"
                >
                  <XCircle size={14} />
                  {result.errors.length} erro(s) encontrado(s)
                  {showErrors ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {showErrors && (
                  <div className="mt-2 max-h-48 overflow-y-auto space-y-1">
                    {result.errors.map((e, i) => (
                      <div key={i} className="text-xs bg-amber-900/25 border border-amber-500/40 rounded px-3 py-2 text-amber-200">
                        <span className="font-mono font-bold text-amber-100">Linha {e.row}:</span> {e.message}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
