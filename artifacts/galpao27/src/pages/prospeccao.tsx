import { useState, useCallback, lazy, Suspense } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, MapPin, Phone, Globe, Download, Building2, CheckCircle2, PhoneCall, XCircle, StickyNote, Loader2, ChevronDown, Map, Send, Copy, MessageCircle } from "lucide-react";
const LeadsMap = lazy(() => import("@/components/LeadsMap"));
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const CATEGORIA_TO_SLUG: Record<string, string> = {
  hamburgueria: "hamburgueria",
  pizzaria: "pizzaria",
  acai: "acai",
  lanchonete: "lanchonete",
  pastelaria: "pastelaria",
  churros: "lanchonete",
  sorvete: "sorvete",
  cafeteria: "cafeteria",
  restaurante: "pizzaria",
};

function getDemoUrl(categoria: string): string {
  const slug = CATEGORIA_TO_SLUG[categoria] ?? "hamburgueria";
  return `${window.location.origin}/cardapio-demo/${slug}`;
}

function getWhatsAppUrl(lead: { nome: string; categoria: string; telefone: string | null }): string {
  const demoUrl = getDemoUrl(lead.categoria);
  const msg = `Olá! Vi que a *${lead.nome}* ainda não tem um cardápio digital. Montamos uma demonstração personalizada para o seu tipo de estabelecimento — dá só uma olhada: ${demoUrl} 😊`;
  const base = "https://wa.me/";
  const digits = lead.telefone ? lead.telefone.replace(/\D/g, "") : "";
  const phone = digits && !digits.startsWith("55") ? `55${digits}` : digits;
  return phone ? `${base}${phone}?text=${encodeURIComponent(msg)}` : `${base}?text=${encodeURIComponent(msg)}`;
}

const CATEGORIAS = [
  { value: "", label: "Todas as categorias" },
  { value: "hamburgueria", label: "Hamburguerias" },
  { value: "pizzaria", label: "Pizzarias" },
  { value: "acai", label: "Açaí" },
  { value: "lanchonete", label: "Lanchonetes" },
  { value: "pastelaria", label: "Pastelarias" },
  { value: "churros", label: "Churros" },
  { value: "sorvete", label: "Sorveterias" },
  { value: "cafeteria", label: "Cafeterias" },
  { value: "restaurante", label: "Restaurantes" },
];

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  a_contatar: {
    label: "A contatar",
    color: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    icon: <Building2 size={12} />,
  },
  contatado: {
    label: "Contatado",
    color: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    icon: <PhoneCall size={12} />,
  },
  fechado: {
    label: "Fechado",
    color: "bg-green-500/10 text-green-400 border-green-500/20",
    icon: <CheckCircle2 size={12} />,
  },
  descartado: {
    label: "Descartado",
    color: "bg-red-500/10 text-red-400 border-red-500/20",
    icon: <XCircle size={12} />,
  },
};

interface Lead {
  id: number;
  nome: string;
  categoria: string;
  endereco: string;
  telefone: string | null;
  website: string | null;
  temApp: boolean;
  placeId: string | null;
  status: string;
  notas: string | null;
  lat: string | null;
  lng: string | null;
  rating: string | null;
  criadoEm: string;
}

interface SearchResult {
  placeId: string;
  nome: string;
  categoria: string;
  endereco: string;
  telefone: string | null;
  website: string | null;
  temApp: boolean;
  lat: string;
  lng: string;
  rating: string | null;
}

interface SearchResponse {
  center: { lat: number; lng: number };
  cep: string;
  total: number;
  results: SearchResult[];
  missingKey?: boolean;
}

async function apiFetch(url: string, options?: RequestInit) {
  const res = await fetch(url, { credentials: "include", ...options });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw Object.assign(new Error(data.error || "Erro na requisição"), data);
  }
  return res.json();
}

function exportToCsv(leads: Lead[]) {
  const headers = ["Nome", "Categoria", "Endereço", "Telefone", "Website", "Tem Site/App", "Status", "Notas", "Avaliação"];
  const rows = leads.map(l => [
    l.nome,
    l.categoria,
    l.endereco,
    l.telefone ?? "",
    l.website ?? "",
    l.website || l.temApp ? "Sim" : "Não",
    STATUS_CONFIG[l.status]?.label ?? l.status,
    l.notas ?? "",
    l.rating ?? "",
  ]);
  const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function LeadCard({ lead, onStatusChange, onNotesChange }: {
  lead: Lead;
  onStatusChange: (id: number, status: string) => void;
  onNotesChange: (id: number, notas: string) => void;
}) {
  const [showNotes, setShowNotes] = useState(false);
  const [notes, setNotes] = useState(lead.notas ?? "");
  const status = STATUS_CONFIG[lead.status] ?? STATUS_CONFIG["a_contatar"];
  const { toast } = useToast();

  function handleCopyLink() {
    const url = getDemoUrl(lead.categoria);
    navigator.clipboard.writeText(url).then(() => {
      toast({ title: "Link copiado!", description: url });
    }).catch(() => {
      toast({ title: "Não foi possível copiar", description: url, variant: "destructive" });
    });
  }

  function handleWhatsApp() {
    window.open(getWhatsAppUrl(lead), "_blank", "noopener,noreferrer");
  }

  return (
    <div className="border border-card-border rounded-lg p-4 bg-card hover:border-muted transition-colors">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-foreground text-sm truncate">{lead.nome}</h3>
          <p className="text-xs text-muted-foreground capitalize">{lead.categoria}</p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {lead.rating && (
            <span className="text-xs text-amber-400">★ {lead.rating}</span>
          )}
          <Badge className={cn("text-xs border gap-1", status.color)}>
            {status.icon}
            {status.label}
          </Badge>
        </div>
      </div>

      {lead.endereco && (
        <div className="flex items-start gap-1.5 mb-1.5">
          <MapPin size={12} className="text-muted-foreground mt-0.5 flex-shrink-0" />
          <span className="text-xs text-muted-foreground">{lead.endereco}</span>
        </div>
      )}

      {lead.telefone && (
        <div className="flex items-center gap-1.5 mb-1.5">
          <Phone size={12} className="text-muted-foreground flex-shrink-0" />
          <span className="text-xs text-muted-foreground">{lead.telefone}</span>
        </div>
      )}

      <div className="flex items-center gap-1.5 mb-3">
        <Globe size={12} className="text-muted-foreground flex-shrink-0" />
        {lead.website ? (
          <a href={lead.website} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 hover:underline truncate">
            {lead.website}
          </a>
        ) : (
          <span className="text-xs text-green-400 font-medium">Sem site — oportunidade!</span>
        )}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <Select value={lead.status} onValueChange={(v) => onStatusChange(lead.id, v)}>
          <SelectTrigger className="h-7 text-xs w-36 bg-background border-muted">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
            >
              <Send size={12} className="mr-1" />
              Enviar demo
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuItem onClick={handleCopyLink} className="gap-2 cursor-pointer">
              <Copy size={13} />
              Copiar link
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleWhatsApp} className="gap-2 cursor-pointer">
              <MessageCircle size={13} />
              Abrir WhatsApp
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
          onClick={() => setShowNotes(!showNotes)}
        >
          <StickyNote size={12} className="mr-1" />
          Notas
          <ChevronDown size={12} className={cn("ml-1 transition-transform", showNotes && "rotate-180")} />
        </Button>
      </div>

      {showNotes && (
        <div className="mt-2 flex gap-2">
          <Textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Adicione notas sobre este lead..."
            className="text-xs min-h-[60px] bg-background border-muted resize-none"
          />
          <Button size="sm" variant="outline" className="self-end h-7 text-xs" onClick={() => onNotesChange(lead.id, notes)}>
            Salvar
          </Button>
        </div>
      )}
    </div>
  );
}

export default function ProspeccaoPage() {
  const [cep, setCep] = useState("04689-100");
  const [categoriaFiltro, setCategoriaFiltro] = useState("");
  const [statusFiltro, setStatusFiltro] = useState("");
  const [searching, setSearching] = useState(false);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [showMap, setShowMap] = useState(true);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: leads = [], isLoading: loadingLeads } = useQuery<Lead[]>({
    queryKey: ["leads"],
    queryFn: () => apiFetch("/api/leads"),
  });

  const updateLead = useMutation({
    mutationFn: ({ id, ...updates }: { id: number; status?: string; notas?: string }) =>
      apiFetch(`/api/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["leads"] }),
    onError: () => toast({ title: "Erro ao atualizar lead", variant: "destructive" }),
  });

  const saveLead = useMutation({
    mutationFn: (lead: SearchResult) =>
      apiFetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lead),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["leads"] }),
  });

  const handleSearch = useCallback(async () => {
    setSearching(true);
    try {
      const params = new URLSearchParams({ cep });
      const catParam = categoriaFiltro === "__all__" ? "" : categoriaFiltro;
      if (catParam) params.set("categoria", catParam);

      const data: SearchResponse = await apiFetch(`/api/prospeccao/search?${params}`);

      for (const result of data.results) {
        const exists = leads.some(l => l.placeId === result.placeId);
        if (!exists) {
          await saveLead.mutateAsync(result);
        }
      }

      setMapCenter(data.center);
      setShowMap(true);
      toast({
        title: `Busca concluída`,
        description: `${data.results.length} estabelecimentos encontrados no raio de 5km`,
      });
    } catch (err: unknown) {
      const error = err as { missingKey?: boolean; message?: string };
      if (error.missingKey) {
        toast({
          title: "API não configurada",
          description: "Configure a chave GOOGLE_PLACES_API_KEY para buscar estabelecimentos",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Erro na busca",
          description: error.message || "Erro ao buscar estabelecimentos",
          variant: "destructive",
        });
      }
    } finally {
      setSearching(false);
    }
  }, [cep, categoriaFiltro, leads, saveLead, toast]);

  const activeStatus = statusFiltro === "__all__" ? "" : statusFiltro;
  const activeCategoria = categoriaFiltro === "__all__" ? "" : categoriaFiltro;

  const filteredLeads = leads.filter(l => {
    if (activeCategoria && l.categoria !== activeCategoria) return false;
    if (activeStatus && l.status !== activeStatus) return false;
    return true;
  });

  const semSite = leads.filter(l => !l.website && !l.temApp).length;
  const contatados = leads.filter(l => l.status === "contatado").length;
  const fechados = leads.filter(l => l.status === "fechado").length;

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground mb-1">Prospecção de Comércios</h1>
        <p className="text-sm text-muted-foreground">
          Encontre estabelecimentos sem site/app num raio de 5km e gerencie seus leads
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Card className="border-card-border">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground mb-1">Total de leads</p>
            <p className="text-2xl font-bold">{leads.length}</p>
          </CardContent>
        </Card>
        <Card className="border-card-border">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground mb-1">Sem site/app</p>
            <p className="text-2xl font-bold text-green-400">{semSite}</p>
          </CardContent>
        </Card>
        <Card className="border-card-border">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground mb-1">Contatados</p>
            <p className="text-2xl font-bold text-amber-400">{contatados}</p>
          </CardContent>
        </Card>
        <Card className="border-card-border">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground mb-1">Fechados</p>
            <p className="text-2xl font-bold text-blue-400">{fechados}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-card-border mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Buscar Estabelecimentos</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label className="text-xs text-muted-foreground mb-1.5 block">CEP de referência</label>
              <Input
                value={cep}
                onChange={e => setCep(e.target.value)}
                placeholder="00000-000"
                className="bg-background border-muted text-sm"
                maxLength={9}
              />
            </div>
            <div className="flex-1">
              <label className="text-xs text-muted-foreground mb-1.5 block">Categoria</label>
              <Select value={categoriaFiltro} onValueChange={setCategoriaFiltro}>
                <SelectTrigger className="bg-background border-muted text-sm">
                  <SelectValue placeholder="Todas as categorias" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIAS.map(c => (
                    <SelectItem key={c.value} value={c.value || "__all__"}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="self-end">
              <Button onClick={handleSearch} disabled={searching} className="w-full sm:w-auto">
                {searching ? <Loader2 size={16} className="mr-2 animate-spin" /> : <Search size={16} className="mr-2" />}
                {searching ? "Buscando..." : "Buscar (5km)"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {(mapCenter || leads.some(l => l.lat && l.lng)) && (
        <Card className="border-card-border mb-6">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Map size={14} />
                Mapa de Leads
              </CardTitle>
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setShowMap(!showMap)}>
                {showMap ? "Ocultar" : "Mostrar"}
              </Button>
            </div>
          </CardHeader>
          {showMap && (
            <CardContent className="p-3">
              <Suspense fallback={<div className="h-[360px] flex items-center justify-center bg-muted/30 rounded-xl"><Loader2 size={20} className="animate-spin text-muted-foreground" /></div>}>
                <LeadsMap
                  center={mapCenter ?? { lat: parseFloat(leads.find(l => l.lat)?.lat ?? "-23.5"), lng: parseFloat(leads.find(l => l.lat)?.lng ?? "-46.6") }}
                  leads={filteredLeads}
                />
              </Suspense>
              <div className="flex items-center gap-4 mt-2 flex-wrap">
                {[
                  { status: "a_contatar", color: "bg-blue-500", label: "A contatar" },
                  { status: "contatado", color: "bg-amber-500", label: "Contatado" },
                  { status: "fechado", color: "bg-green-500", label: "Fechado" },
                  { status: "descartado", color: "bg-red-500", label: "Descartado" },
                ].map(item => (
                  <div key={item.status} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <div className={`w-3 h-3 rounded-full ${item.color}`} />
                    {item.label}
                  </div>
                ))}
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <div className="w-3 h-3 rounded-full bg-purple-600" />
                  CEP referência
                </div>
              </div>
            </CardContent>
          )}
        </Card>
      )}

      <div className="flex flex-col sm:flex-row gap-3 mb-4 items-start sm:items-center justify-between">
        <div className="flex gap-2 flex-wrap">
          <Select value={statusFiltro} onValueChange={setStatusFiltro}>
            <SelectTrigger className="h-8 text-xs w-36 bg-background border-muted">
              <SelectValue placeholder="Todos os status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os status</SelectItem>
              {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={categoriaFiltro} onValueChange={v => setCategoriaFiltro(v === "__all__" ? "" : v)}>
            <SelectTrigger className="h-8 text-xs w-40 bg-background border-muted">
              <SelectValue placeholder="Filtrar categoria" />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIAS.map(c => (
                <SelectItem key={c.value} value={c.value || "__all__"}>{c.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{filteredLeads.length} leads</span>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() => exportToCsv(filteredLeads)}
            disabled={filteredLeads.length === 0}
          >
            <Download size={14} className="mr-1.5" />
            Exportar CSV
          </Button>
        </div>
      </div>

      {loadingLeads ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 size={24} className="animate-spin text-muted-foreground" />
        </div>
      ) : filteredLeads.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Building2 size={40} className="text-muted-foreground/40 mb-3" />
          <p className="text-muted-foreground text-sm">
            {leads.length === 0
              ? "Faça uma busca para encontrar comércios próximos"
              : "Nenhum lead encontrado com os filtros aplicados"}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredLeads.map(lead => (
            <LeadCard
              key={lead.id}
              lead={lead}
              onStatusChange={(id, status) => updateLead.mutate({ id, status })}
              onNotesChange={(id, notas) => updateLead.mutate({ id, notas })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
