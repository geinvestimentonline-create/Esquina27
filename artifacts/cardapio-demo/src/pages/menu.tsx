import { useState, useRef } from "react";
import { useRoute, Link } from "wouter";
import { getTemplate, formatPrice, templates, type MenuItem, type MenuCategory } from "@/data/templates";
import { ShoppingCart, Plus, Minus, X, Star, Clock, Bike, Phone, Settings, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface CartItem extends MenuItem {
  quantidade: number;
}

function useLocalConfig(slug: string) {
  const key = `cardapio-config-${slug}`;
  const saved = localStorage.getItem(key);
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch { return null; }
  }
  return null;
}

export default function MenuPage() {
  const [, params] = useRoute("/:slug");
  const slug = params?.slug ?? null;
  const baseTemplate = getTemplate(slug);
  const localConfig = useLocalConfig(baseTemplate.slug);
  const template = localConfig ? { ...baseTemplate, ...localConfig } : baseTemplate;

  const [categoriaAtiva, setCategoriaAtiva] = useState(template.categorias[0].id);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [itemDestacado, setItemDestacado] = useState<string | null>(null);
  const categoryRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const themeStyle = {
    "--cor-primaria": template.corPrimaria,
    "--cor-secundaria": template.corSecundaria,
  } as React.CSSProperties;

  const addToCart = (item: MenuItem) => {
    setCart(prev => {
      const existing = prev.find(c => c.id === item.id);
      if (existing) {
        return prev.map(c => c.id === item.id ? { ...c, quantidade: c.quantidade + 1 } : c);
      }
      return [...prev, { ...item, quantidade: 1 }];
    });
    setItemDestacado(item.id);
    setTimeout(() => setItemDestacado(null), 300);
  };

  const removeFromCart = (id: string) => {
    setCart(prev => {
      const existing = prev.find(c => c.id === id);
      if (existing && existing.quantidade > 1) {
        return prev.map(c => c.id === id ? { ...c, quantidade: c.quantidade - 1 } : c);
      }
      return prev.filter(c => c.id !== id);
    });
  };

  const cartTotal = cart.reduce((s, c) => s + c.preco * c.quantidade, 0);
  const cartCount = cart.reduce((s, c) => s + c.quantidade, 0);
  const entregaGratis = cartTotal >= 5000;
  const totalComEntrega = entregaGratis ? cartTotal : cartTotal + template.taxaEntrega;

  const scrollToCategory = (id: string) => {
    setCategoriaAtiva(id);
    const el = categoryRefs.current[id];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const getQtyInCart = (id: string) => cart.find(c => c.id === id)?.quantidade ?? 0;

  return (
    <div className="min-h-screen bg-[#f8f7f5]" style={themeStyle}>
      <div className="max-w-2xl mx-auto bg-white min-h-screen shadow-xl relative">
        {/* Banner Header */}
        <div className="relative">
          <img
            src={template.banner}
            alt={template.nome}
            className="w-full h-48 object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-4">
            <div className="flex items-center gap-3">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shadow-lg"
                style={{ background: template.corPrimaria }}
              >
                {template.logo}
              </div>
              <div>
                <h1 className="text-white text-xl font-bold leading-tight">{template.nome}</h1>
                <p className="text-white/80 text-sm">{template.subtitulo}</p>
              </div>
            </div>
          </div>
          <Link href={slug ? `/${slug}/config` : "/config"} className="absolute top-3 right-3">
            <button className="w-8 h-8 rounded-full bg-black/40 flex items-center justify-center text-white/70 hover:text-white hover:bg-black/60 transition-colors">
              <Settings size={14} />
            </button>
          </Link>
        </div>

        {/* Info strip */}
        <div className="flex items-center gap-4 px-4 py-3 border-b border-gray-100 bg-white text-xs text-gray-500 overflow-x-auto">
          <div className="flex items-center gap-1 flex-shrink-0">
            <Star size={12} className="text-amber-400 fill-amber-400" />
            <span className="font-medium text-gray-700">4.8</span>
            <span>(238)</span>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <Clock size={12} style={{ color: template.corPrimaria }} />
            <span>{template.entregaMin}–{template.entregaMin + 15} min</span>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <Bike size={12} style={{ color: template.corPrimaria }} />
            <span>{entregaGratis ? "Entrega grátis" : formatPrice(template.taxaEntrega)}</span>
          </div>
          <a href={`tel:${template.telefone}`} className="flex items-center gap-1 flex-shrink-0 ml-auto">
            <Phone size={12} style={{ color: template.corPrimaria }} />
            <span style={{ color: template.corPrimaria }} className="font-medium">{template.telefone}</span>
          </a>
        </div>

        {/* Categories nav */}
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 shadow-sm">
          <div className="flex gap-1 px-3 py-2 overflow-x-auto scrollbar-hide">
            {template.categorias.map((cat: MenuCategory) => (
              <button
                key={cat.id}
                onClick={() => scrollToCategory(cat.id)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-all",
                  categoriaAtiva === cat.id
                    ? "text-white shadow-sm"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                )}
                style={categoriaAtiva === cat.id ? { background: template.corPrimaria } : {}}
              >
                <span>{cat.emoji}</span>
                <span>{cat.nome}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Menu items */}
        <div className="pb-32">
          {template.categorias.map((cat: MenuCategory) => (
            <div
              key={cat.id}
              ref={el => { categoryRefs.current[cat.id] = el; }}
            >
              <div className="px-4 pt-5 pb-2">
                <h2 className="font-bold text-gray-900 text-lg flex items-center gap-2">
                  <span>{cat.emoji}</span>
                  {cat.nome}
                </h2>
              </div>
              <div className="px-4 space-y-3">
                {cat.itens.map((item: MenuItem) => {
                  const qty = getQtyInCart(item.id);
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "flex gap-3 p-3 rounded-2xl border transition-all duration-200",
                        item.destaque
                          ? "border-2 shadow-sm"
                          : "border-gray-100 bg-gray-50",
                        itemDestacado === item.id && "scale-[1.02]"
                      )}
                      style={item.destaque ? { borderColor: template.corPrimaria + "40", background: template.corPrimaria + "05" } : {}}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <h3 className="font-semibold text-gray-900 text-sm">{item.nome}</h3>
                          {item.tag && (
                            <span
                              className="text-xs px-1.5 py-0.5 rounded-full font-medium text-white flex-shrink-0"
                              style={{ background: item.tag === "Vegetariano" ? "#22c55e" : template.corPrimaria }}
                            >
                              {item.tag}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 leading-relaxed mb-2">{item.descricao}</p>
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-base" style={{ color: template.corPrimaria }}>
                            {formatPrice(item.preco)}
                          </span>
                          {qty === 0 ? (
                            <button
                              onClick={() => addToCart(item)}
                              className="flex items-center gap-1 text-sm font-semibold text-white px-3 py-1.5 rounded-xl transition-transform active:scale-95"
                              style={{ background: template.corPrimaria }}
                            >
                              <Plus size={14} />
                              Adicionar
                            </button>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => removeFromCart(item.id)}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-white transition-transform active:scale-90"
                                style={{ background: template.corPrimaria }}
                              >
                                <Minus size={12} />
                              </button>
                              <span className="text-sm font-bold w-4 text-center">{qty}</span>
                              <button
                                onClick={() => addToCart(item)}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-white transition-transform active:scale-90"
                                style={{ background: template.corPrimaria }}
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                      <img
                        src={item.imagem}
                        alt={item.nome}
                        className="w-24 h-24 object-cover rounded-xl flex-shrink-0"
                        onError={e => { (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&q=80"; }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Templates gallery */}
          <div className="px-4 pt-8 pb-4">
            <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl p-4">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Outros templates</p>
              <div className="flex flex-col gap-2">
                {Object.values(templates).map(t => (
                  <a
                    key={t.slug}
                    href={`${import.meta.env.BASE_URL}${t.slug}`}
                    className={cn(
                      "flex items-center gap-3 p-2.5 rounded-xl bg-white border transition-all",
                      t.slug === (slug ?? "hamburgueria") ? "border-2 shadow-sm" : "border-gray-100 hover:border-gray-200"
                    )}
                    style={t.slug === (slug ?? "hamburgueria") ? { borderColor: template.corPrimaria } : {}}
                  >
                    <span className="text-xl">{t.logo}</span>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-gray-900">{t.nome}</p>
                      <p className="text-xs text-gray-400">{t.subtitulo}</p>
                    </div>
                    <ChevronRight size={14} className="text-gray-300" />
                  </a>
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-3 text-center">
                Este é um cardápio de demonstração
              </p>
            </div>
          </div>
        </div>

        {/* Cart button */}
        {cart.length > 0 && (
          <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-2xl px-4 pb-6 z-20 pointer-events-none">
            <button
              onClick={() => setCartOpen(true)}
              className="w-full text-white py-4 px-5 rounded-2xl shadow-2xl flex items-center gap-3 pointer-events-auto transition-all active:scale-[0.98]"
              style={{ background: `linear-gradient(135deg, ${template.corPrimaria}, ${template.corSecundaria})` }}
            >
              <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center font-bold text-sm">
                {cartCount}
              </div>
              <span className="flex-1 text-left font-semibold">Ver sacola</span>
              <span className="font-bold">{formatPrice(cartTotal)}</span>
            </button>
          </div>
        )}

        {/* Cart drawer */}
        {cartOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center">
            <div className="absolute inset-0 bg-black/50" onClick={() => setCartOpen(false)} />
            <div className="relative w-full max-w-2xl bg-white rounded-t-3xl max-h-[85vh] overflow-hidden flex flex-col">
              <div className="flex items-center justify-between p-4 border-b">
                <h2 className="font-bold text-lg">Minha sacola</h2>
                <button onClick={() => setCartOpen(false)} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                  <X size={16} />
                </button>
              </div>
              <div className="overflow-y-auto flex-1">
                {cart.map(item => (
                  <div key={item.id} className="flex items-center gap-3 px-4 py-3 border-b border-gray-50">
                    <img src={item.imagem} alt={item.nome} className="w-14 h-14 object-cover rounded-xl" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold">{item.nome}</p>
                      <p className="text-sm font-bold" style={{ color: template.corPrimaria }}>{formatPrice(item.preco)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => removeFromCart(item.id)} className="w-7 h-7 rounded-full flex items-center justify-center text-white" style={{ background: template.corPrimaria }}>
                        <Minus size={12} />
                      </button>
                      <span className="w-4 text-center text-sm font-bold">{item.quantidade}</span>
                      <button onClick={() => addToCart(item)} className="w-7 h-7 rounded-full flex items-center justify-center text-white" style={{ background: template.corPrimaria }}>
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-4 border-t bg-gray-50">
                <div className="flex justify-between text-sm text-gray-500 mb-1">
                  <span>Subtotal</span>
                  <span>{formatPrice(cartTotal)}</span>
                </div>
                <div className="flex justify-between text-sm text-gray-500 mb-3">
                  <span>Entrega</span>
                  <span>{entregaGratis ? <span className="text-green-500">Grátis</span> : formatPrice(template.taxaEntrega)}</span>
                </div>
                <div className="flex justify-between font-bold text-base mb-4">
                  <span>Total</span>
                  <span>{formatPrice(totalComEntrega)}</span>
                </div>
                <button
                  className="w-full text-white py-3.5 rounded-xl font-bold text-sm shadow-md transition-all active:scale-[0.98]"
                  style={{ background: `linear-gradient(135deg, ${template.corPrimaria}, ${template.corSecundaria})` }}
                  onClick={() => alert("Esta é uma demonstração! Em um cardápio real, aqui o cliente finalizaria o pedido. 🎉")}
                >
                  Finalizar pedido — {formatPrice(totalComEntrega)}
                </button>
                <p className="text-xs text-gray-400 text-center mt-2">
                  Esta é uma demonstração. Nenhum pedido será processado.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
