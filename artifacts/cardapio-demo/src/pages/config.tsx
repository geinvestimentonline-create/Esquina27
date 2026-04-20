import { useState, useEffect, useRef } from "react";
import { useRoute } from "wouter";
import { getTemplate, templates, type MenuCategory, type MenuItem } from "@/data/templates";
import { Settings, Save, RotateCcw, Lock, Eye, EyeOff, ChevronLeft, ChevronDown, ChevronUp, Plus, Trash2, ImageIcon, Upload, X, GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

const SENHA_CONFIG = "demo2024";

function precoParaTexto(centavos: number): string {
  return (centavos / 100).toFixed(2).replace(".", ",");
}

function textoParaPreco(texto: string): number {
  const num = parseFloat(texto.replace(",", ".").replace(/[^\d.]/g, ""));
  if (isNaN(num)) return 0;
  return Math.round(num * 100);
}

function gerarId(): string {
  return Math.random().toString(36).slice(2, 9);
}

interface ItemEditorProps {
  item: MenuItem;
  onChange: (updated: MenuItem) => void;
  onRemove: () => void;
}

function ItemEditor({ item, onChange, onRemove }: ItemEditorProps) {
  const [precoTexto, setPrecoTexto] = useState(precoParaTexto(item.preco));
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPrecoTexto(precoParaTexto(item.preco));
  }, [item.preco]);

  const handlePrecoBlur = () => {
    const valor = textoParaPreco(precoTexto);
    setPrecoTexto(precoParaTexto(valor));
    onChange({ ...item, preco: valor });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onChange({ ...item, imagem: reader.result as string });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleClearImage = () => {
    onChange({ ...item, imagem: "" });
  };

  return (
    <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
      <div className="flex items-start gap-2">
        <div className="flex-1 space-y-2">
          <input
            type="text"
            value={item.nome}
            onChange={e => onChange({ ...item, nome: e.target.value })}
            placeholder="Nome do item"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:border-orange-400 outline-none bg-white transition-colors"
          />
          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">R$</span>
              <input
                type="text"
                value={precoTexto}
                onChange={e => setPrecoTexto(e.target.value)}
                onBlur={handlePrecoBlur}
                placeholder="0,00"
                className="w-full border border-gray-200 rounded-lg pl-8 pr-3 py-2 text-sm focus:border-orange-400 outline-none bg-white transition-colors"
              />
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <ImageIcon size={13} className="text-gray-300 flex-shrink-0" />
            <input
              type="text"
              value={item.imagem.startsWith("data:") ? "" : item.imagem}
              onChange={e => onChange({ ...item, imagem: e.target.value })}
              placeholder="URL da foto (https://...)"
              className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-xs focus:border-orange-400 outline-none bg-white transition-colors"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 px-2 py-2 rounded-lg border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-500 text-xs font-medium transition-colors flex-shrink-0"
              title="Fazer upload de foto"
            >
              <Upload size={12} />
              Upload foto
            </button>
          </div>
          {item.imagem && (
            <div className="relative">
              <img
                src={item.imagem}
                alt={item.nome}
                className="w-full h-24 object-cover rounded-lg"
                onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
              />
              <button
                type="button"
                onClick={handleClearImage}
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/50 hover:bg-black/70 flex items-center justify-center text-white transition-colors"
                title="Remover foto"
              >
                <X size={10} />
              </button>
            </div>
          )}
        </div>
        <button
          onClick={onRemove}
          className="w-7 h-7 rounded-lg bg-red-50 hover:bg-red-100 flex items-center justify-center text-red-400 hover:text-red-600 transition-colors flex-shrink-0 mt-0.5"
          title="Remover item"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}

interface CategoryEditorProps {
  categoria: MenuCategory;
  onChange: (updated: MenuCategory) => void;
  onRemove: () => void;
  dragHandleProps?: React.HTMLAttributes<HTMLDivElement>;
  isDragging?: boolean;
  isDragOver?: boolean;
}

function CategoryEditor({ categoria, onChange, onRemove, dragHandleProps, isDragging, isDragOver }: CategoryEditorProps) {
  const [aberta, setAberta] = useState(false);
  const [editandoNome, setEditandoNome] = useState(false);

  const handleItemChange = (index: number, updated: MenuItem) => {
    const novosItens = categoria.itens.map((it, i) => i === index ? updated : it);
    onChange({ ...categoria, itens: novosItens });
  };

  const handleRemoveItem = (index: number) => {
    const novosItens = categoria.itens.filter((_, i) => i !== index);
    onChange({ ...categoria, itens: novosItens });
  };

  const handleAddItem = () => {
    const novoItem: MenuItem = {
      id: gerarId(),
      nome: "",
      descricao: "",
      preco: 0,
      imagem: "",
    };
    onChange({ ...categoria, itens: [...categoria.itens, novoItem] });
    setAberta(true);
  };

  return (
    <div
      className={cn(
        "border rounded-xl overflow-hidden transition-all duration-150",
        isDragging ? "opacity-40 scale-[0.98] border-orange-300" : "border-gray-200",
        isDragOver ? "border-orange-400 ring-2 ring-orange-200" : ""
      )}
    >
      <div className="flex items-center bg-white">
        <div
          {...dragHandleProps}
          className="flex-shrink-0 px-2 py-3 cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 transition-colors touch-none"
          title="Arrastar para reordenar"
        >
          <GripVertical size={16} />
        </div>
        <button
          onClick={() => setAberta(!aberta)}
          className="flex-1 flex items-center gap-2 px-1 py-3 hover:bg-gray-50 transition-colors text-left min-w-0"
        >
          <span className="text-base">{categoria.emoji || "📋"}</span>
          <span className="flex-1 font-medium text-gray-700 text-sm truncate">{categoria.nome || "Nova categoria"}</span>
          <span className="text-xs text-gray-400 mr-1 flex-shrink-0">{categoria.itens.length} {categoria.itens.length === 1 ? "item" : "itens"}</span>
          {aberta ? <ChevronUp size={14} className="text-gray-400 flex-shrink-0" /> : <ChevronDown size={14} className="text-gray-400 flex-shrink-0" />}
        </button>
        <button
          onClick={e => { e.stopPropagation(); setEditandoNome(!editandoNome); setAberta(true); }}
          className="w-8 h-8 mr-1 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0"
          title="Renomear categoria"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
          </svg>
        </button>
        <button
          onClick={e => { e.stopPropagation(); onRemove(); }}
          className="w-8 h-8 mr-2 rounded-lg bg-red-50 hover:bg-red-100 flex items-center justify-center text-red-400 hover:text-red-600 transition-colors flex-shrink-0"
          title="Remover categoria"
        >
          <Trash2 size={13} />
        </button>
      </div>

      {aberta && (
        <div className="border-t border-gray-100 bg-white">
          {editandoNome && (
            <div className="p-3 pb-0 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={categoria.emoji}
                  onChange={e => onChange({ ...categoria, emoji: e.target.value })}
                  placeholder="Emoji"
                  className="w-16 border border-gray-200 rounded-lg px-2 py-2 text-sm text-center focus:border-orange-400 outline-none bg-white transition-colors"
                  maxLength={4}
                />
                <input
                  type="text"
                  value={categoria.nome}
                  onChange={e => onChange({ ...categoria, nome: e.target.value })}
                  placeholder="Nome da categoria"
                  className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:border-orange-400 outline-none bg-white transition-colors"
                  autoFocus
                />
              </div>
            </div>
          )}
          <div className="p-3 space-y-2">
            {categoria.itens.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-2">Nenhum item nesta categoria</p>
            )}
            {categoria.itens.map((item, index) => (
              <ItemEditor
                key={item.id}
                item={item}
                onChange={updated => handleItemChange(index, updated)}
                onRemove={() => handleRemoveItem(index)}
              />
            ))}
            <button
              onClick={handleAddItem}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg border border-dashed border-gray-300 hover:border-orange-400 text-gray-400 hover:text-orange-500 text-xs font-medium transition-colors"
            >
              <Plus size={13} />
              Adicionar item
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ConfigPage() {
  const [, params] = useRoute("/:slug/config");
  const slug = params?.slug ?? null;
  const template = getTemplate(slug);

  const [autenticado, setAutenticado] = useState(false);
  const [senha, setSenha] = useState("");
  const [senhaErro, setSenhaErro] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);

  const [nome, setNome] = useState(template.nome);
  const [subtitulo, setSubtitulo] = useState(template.subtitulo);
  const [telefone, setTelefone] = useState(template.telefone);
  const [horario, setHorario] = useState(template.horario);
  const [corPrimaria, setCorPrimaria] = useState(template.corPrimaria);
  const [logo, setLogo] = useState(template.logo);
  const [categorias, setCategorias] = useState<MenuCategory[]>(template.categorias);
  const [salvo, setSalvo] = useState(false);
  const dragIndexRef = useRef<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);

  useEffect(() => {
    const key = `cardapio-config-${template.slug}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      try {
        const data = JSON.parse(saved);
        if (data.nome) setNome(data.nome);
        if (data.subtitulo) setSubtitulo(data.subtitulo);
        if (data.telefone) setTelefone(data.telefone);
        if (data.horario) setHorario(data.horario);
        if (data.corPrimaria) setCorPrimaria(data.corPrimaria);
        if (data.logo) setLogo(data.logo);
        if (data.categorias) setCategorias(data.categorias);
      } catch {}
    } else {
      setCategorias(template.categorias);
    }
  }, [template.slug]);

  const handleLogin = () => {
    if (senha === SENHA_CONFIG) {
      setAutenticado(true);
      setSenhaErro(false);
    } else {
      setSenhaErro(true);
    }
  };

  const handleSalvar = () => {
    const key = `cardapio-config-${template.slug}`;
    localStorage.setItem(key, JSON.stringify({ nome, subtitulo, telefone, horario, corPrimaria, logo, categorias }));
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  const handleReset = () => {
    const key = `cardapio-config-${template.slug}`;
    localStorage.removeItem(key);
    setNome(template.nome);
    setSubtitulo(template.subtitulo);
    setTelefone(template.telefone);
    setHorario(template.horario);
    setCorPrimaria(template.corPrimaria);
    setLogo(template.logo);
    setCategorias(template.categorias);
  };

  const handleCategoriaChange = (index: number, updated: MenuCategory) => {
    setCategorias(prev => prev.map((c, i) => i === index ? updated : c));
  };

  const handleRemoveCategoria = (index: number) => {
    setCategorias(prev => prev.filter((_, i) => i !== index));
  };

  const handleAddCategoria = () => {
    const nova: MenuCategory = {
      id: gerarId(),
      nome: "",
      emoji: "📋",
      itens: [],
    };
    setCategorias(prev => [...prev, nova]);
  };

  const handleDragStart = (index: number) => {
    dragIndexRef.current = index;
    setDraggingIndex(index);
  };

  const handleDragEnter = (index: number) => {
    if (dragIndexRef.current === null || dragIndexRef.current === index) return;
    setDragOverIndex(index);
  };

  const handleDragEnd = () => {
    if (dragIndexRef.current !== null && dragOverIndex !== null && dragIndexRef.current !== dragOverIndex) {
      setCategorias(prev => {
        const next = [...prev];
        const [removed] = next.splice(dragIndexRef.current!, 1);
        next.splice(dragOverIndex, 0, removed);
        return next;
      });
    }
    dragIndexRef.current = null;
    setDraggingIndex(null);
    setDragOverIndex(null);
  };

  const backHref = slug ? `${import.meta.env.BASE_URL}${slug}` : import.meta.env.BASE_URL;

  if (!autenticado) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl p-6">
          <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-orange-100 mx-auto mb-4">
            <Lock size={20} className="text-orange-500" />
          </div>
          <h1 className="text-center font-bold text-gray-900 text-xl mb-1">Área Restrita</h1>
          <p className="text-center text-gray-500 text-sm mb-6">Digite a senha para configurar o cardápio</p>

          <div className="relative mb-3">
            <input
              type={mostrarSenha ? "text" : "password"}
              value={senha}
              onChange={e => { setSenha(e.target.value); setSenhaErro(false); }}
              onKeyDown={e => e.key === "Enter" && handleLogin()}
              placeholder="Senha de configuração"
              className={cn(
                "w-full border rounded-xl px-4 py-3 text-sm pr-10 outline-none transition-colors",
                senhaErro ? "border-red-400 bg-red-50" : "border-gray-200 focus:border-orange-400"
              )}
              autoFocus
            />
            <button
              type="button"
              onClick={() => setMostrarSenha(!mostrarSenha)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
            >
              {mostrarSenha ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {senhaErro && (
            <p className="text-xs text-red-500 mb-3">Senha incorreta. Tente novamente.</p>
          )}

          <button
            onClick={handleLogin}
            className="w-full bg-orange-500 hover:bg-orange-600 text-white py-3 rounded-xl font-semibold text-sm transition-colors mb-3"
          >
            Entrar
          </button>

          <a href={backHref} className="flex items-center justify-center gap-1 mt-4 text-xs text-gray-400 hover:text-gray-600 transition-colors">
            <ChevronLeft size={14} />
            Voltar ao cardápio
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-lg mx-auto bg-white min-h-screen">
        <div className="flex items-center gap-3 p-4 border-b bg-white sticky top-0 z-10">
          <a href={backHref} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors">
            <ChevronLeft size={16} />
          </a>
          <div className="flex-1">
            <h1 className="font-bold text-gray-900">Personalizar Cardápio</h1>
            <p className="text-xs text-gray-400">{template.nome}</p>
          </div>
          <Settings size={18} className="text-gray-400" />
        </div>

        <div className="p-4 space-y-5">
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-2">Template</label>
            <div className="grid grid-cols-4 gap-1.5">
              {Object.values(templates).map(t => (
                <a
                  key={t.slug}
                  href={`${import.meta.env.BASE_URL}${t.slug}/config`}
                  className={cn(
                    "p-2 rounded-xl border text-center transition-all",
                    t.slug === template.slug ? "border-orange-400 bg-orange-50" : "border-gray-200 hover:border-gray-300 bg-white"
                  )}
                >
                  <div className="text-xl mb-0.5">{t.logo}</div>
                  <div className="text-[10px] font-medium text-gray-600 truncate leading-tight">{t.slug}</div>
                </a>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1.5">Nome do estabelecimento</label>
              <input
                type="text"
                value={nome}
                onChange={e => setNome(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:border-orange-400 outline-none transition-colors"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1.5">Slogan / subtítulo</label>
              <input
                type="text"
                value={subtitulo}
                onChange={e => setSubtitulo(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:border-orange-400 outline-none transition-colors"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1.5">Telefone</label>
              <input
                type="text"
                value={telefone}
                onChange={e => setTelefone(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:border-orange-400 outline-none transition-colors"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1.5">Horário de funcionamento</label>
              <input
                type="text"
                value={horario}
                onChange={e => setHorario(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:border-orange-400 outline-none transition-colors"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1.5">Emoji / logo</label>
              <input
                type="text"
                value={logo}
                onChange={e => setLogo(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:border-orange-400 outline-none transition-colors"
              />
              <p className="text-xs text-gray-400 mt-1">Use um emoji como logo, ex: 🍔 🍕 🫐 🌮</p>
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1.5">Cor principal</label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={corPrimaria}
                  onChange={e => setCorPrimaria(e.target.value)}
                  className="w-12 h-12 rounded-xl border border-gray-200 cursor-pointer p-1"
                />
                <input
                  type="text"
                  value={corPrimaria}
                  onChange={e => setCorPrimaria(e.target.value)}
                  className="flex-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-mono focus:border-orange-400 outline-none transition-colors"
                />
              </div>
            </div>
          </div>

          <div className="rounded-2xl overflow-hidden border-2" style={{ borderColor: corPrimaria + "40" }}>
            <div className="px-4 py-3" style={{ background: `linear-gradient(135deg, ${corPrimaria}, ${corPrimaria}cc)` }}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/20 text-xl">
                  {logo}
                </div>
                <div>
                  <p className="text-white font-bold text-sm">{nome}</p>
                  <p className="text-white/80 text-xs">{subtitulo}</p>
                </div>
              </div>
            </div>
            <div className="px-4 py-3 bg-gray-50">
              <p className="text-xs text-gray-500">📞 {telefone}</p>
              <p className="text-xs text-gray-500">🕐 {horario}</p>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-2">Categorias do cardápio</label>
            <p className="text-xs text-gray-400 mb-3">Arraste pelo ícone <span className="inline-block align-middle"><GripVertical size={12} className="inline text-gray-400" /></span> para reordenar, renomeie, adicione ou remova categorias.</p>
            <div className="space-y-2">
              {categorias.map((cat, index) => (
                <div
                  key={cat.id}
                  draggable
                  onDragStart={() => handleDragStart(index)}
                  onDragEnter={() => handleDragEnter(index)}
                  onDragOver={e => e.preventDefault()}
                  onDragEnd={handleDragEnd}
                >
                  <CategoryEditor
                    categoria={cat}
                    onChange={updated => handleCategoriaChange(index, updated)}
                    onRemove={() => handleRemoveCategoria(index)}
                    isDragging={draggingIndex === index}
                    isDragOver={dragOverIndex === index}
                    dragHandleProps={{}}
                  />
                </div>
              ))}
              <button
                onClick={handleAddCategoria}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-dashed border-gray-300 hover:border-orange-400 text-gray-400 hover:text-orange-500 text-xs font-medium transition-colors"
              >
                <Plus size={13} />
                Nova categoria
              </button>
            </div>
          </div>

          <div className="flex gap-3 pb-8">
            <button
              onClick={handleReset}
              className="flex items-center gap-2 px-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50 transition-colors"
            >
              <RotateCcw size={14} />
              Resetar
            </button>
            <button
              onClick={handleSalvar}
              className={cn(
                "flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm text-white transition-all",
                salvo ? "bg-green-500" : "bg-orange-500 hover:bg-orange-600"
              )}
            >
              <Save size={14} />
              {salvo ? "Salvo!" : "Salvar alterações"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
