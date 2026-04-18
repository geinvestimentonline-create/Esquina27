export interface MenuItem {
  id: string;
  nome: string;
  descricao: string;
  preco: number;
  imagem: string;
  destaque?: boolean;
  tag?: string;
}

export interface MenuCategory {
  id: string;
  nome: string;
  emoji: string;
  itens: MenuItem[];
}

export interface RestaurantTemplate {
  slug: string;
  nome: string;
  subtitulo: string;
  corPrimaria: string;
  corSecundaria: string;
  logo: string;
  banner: string;
  categorias: MenuCategory[];
  horario: string;
  telefone: string;
  endereco: string;
  entregaMin: number;
  taxaEntrega: number;
}

const UNSPLASH_BURGERS = [
  "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400&q=80",
  "https://images.unsplash.com/photo-1550547660-d9450f859349?w=400&q=80",
  "https://images.unsplash.com/photo-1572802419224-296b0aeee0d9?w=400&q=80",
  "https://images.unsplash.com/photo-1554520735-0a6b8b6ce8b7?w=400&q=80",
];

const UNSPLASH_PIZZAS = [
  "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=400&q=80",
  "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=400&q=80",
  "https://images.unsplash.com/photo-1628840042765-356cda07504e?w=400&q=80",
  "https://images.unsplash.com/photo-1593560708920-61dd98c46a4e?w=400&q=80",
];

const UNSPLASH_ACAI = [
  "https://images.unsplash.com/photo-1553361371-9b22f78e8b1d?w=400&q=80",
  "https://images.unsplash.com/photo-1505252585461-04db1eb84625?w=400&q=80",
  "https://images.unsplash.com/photo-1611068120813-eca5a0f2b49c?w=400&q=80",
  "https://images.unsplash.com/photo-1560717845-968823efbee1?w=400&q=80",
];

export const templates: Record<string, RestaurantTemplate> = {
  hamburgueria: {
    slug: "hamburgueria",
    nome: "Burger da Esquina",
    subtitulo: "Os melhores burgers artesanais",
    corPrimaria: "#E85D04",
    corSecundaria: "#FAA307",
    logo: "🍔",
    banner: "https://images.unsplash.com/photo-1550547660-d9450f859349?w=800&q=80",
    horario: "Seg-Sex 11h–23h | Sáb-Dom 11h–00h",
    telefone: "(11) 98888-8888",
    endereco: "Rua das Flores, 123 – Vila Madalena, SP",
    entregaMin: 35,
    taxaEntrega: 599,
    categorias: [
      {
        id: "burgers",
        nome: "Burgers",
        emoji: "🍔",
        itens: [
          {
            id: "b1",
            nome: "Classic Burguer",
            descricao: "Blend 180g, queijo cheddar, alface, tomate, cebola roxa e molho especial",
            preco: 3490,
            imagem: UNSPLASH_BURGERS[0],
            destaque: true,
            tag: "Mais pedido",
          },
          {
            id: "b2",
            nome: "BBQ Bacon",
            descricao: "Blend 200g, bacon crocante, queijo prato, cebola caramelizada e molho barbecue",
            preco: 4290,
            imagem: UNSPLASH_BURGERS[1],
            tag: "Novo",
          },
          {
            id: "b3",
            nome: "Double Smash",
            descricao: "Dois blends 120g smashados, queijo americano duplo, picles e mostarda",
            preco: 4890,
            imagem: UNSPLASH_BURGERS[2],
          },
          {
            id: "b4",
            nome: "Veggie Burguer",
            descricao: "Blend de grão-de-bico, rúcula, tomate seco, cream cheese e pão integral",
            preco: 3290,
            imagem: UNSPLASH_BURGERS[3],
            tag: "Vegetariano",
          },
        ],
      },
      {
        id: "combos",
        nome: "Combos",
        emoji: "🍟",
        itens: [
          {
            id: "c1",
            nome: "Combo Classic",
            descricao: "Classic Burguer + batata frita G + refrigerante 500ml",
            preco: 4990,
            imagem: "https://images.unsplash.com/photo-1551782450-17144efb9c50?w=400&q=80",
            destaque: true,
          },
          {
            id: "c2",
            nome: "Combo BBQ",
            descricao: "BBQ Bacon + batata frita G + refrigerante 500ml",
            preco: 5690,
            imagem: "https://images.unsplash.com/photo-1612950855447-60cad6a0f0e6?w=400&q=80",
          },
        ],
      },
      {
        id: "bebidas",
        nome: "Bebidas",
        emoji: "🥤",
        itens: [
          {
            id: "d1",
            nome: "Refrigerante 500ml",
            descricao: "Coca-Cola, Guaraná Antarctica ou Sprite",
            preco: 799,
            imagem: "https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=400&q=80",
          },
          {
            id: "d2",
            nome: "Milk Shake",
            descricao: "Chocolate, baunilha ou morango — 400ml bem cremoso",
            preco: 1890,
            imagem: "https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=400&q=80",
          },
        ],
      },
    ],
  },

  pizzaria: {
    slug: "pizzaria",
    nome: "Pizzaria Don Corleone",
    subtitulo: "Tradição italiana desde 1985",
    corPrimaria: "#C1121F",
    corSecundaria: "#E85D04",
    logo: "🍕",
    banner: "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=800&q=80",
    horario: "Ter-Dom 18h–00h | Segunda fechado",
    telefone: "(11) 97777-7777",
    endereco: "Av. Paulista, 456 – Bela Vista, SP",
    entregaMin: 45,
    taxaEntrega: 499,
    categorias: [
      {
        id: "tradicionais",
        nome: "Tradicionais",
        emoji: "🍕",
        itens: [
          {
            id: "p1",
            nome: "Margherita",
            descricao: "Molho de tomate, mozzarella fior di latte, manjericão fresco e azeite",
            preco: 4990,
            imagem: UNSPLASH_PIZZAS[0],
            destaque: true,
            tag: "Clássico",
          },
          {
            id: "p2",
            nome: "Calabresa",
            descricao: "Molho de tomate, mozzarella, calabresa fatiada e cebola",
            preco: 4590,
            imagem: UNSPLASH_PIZZAS[1],
          },
          {
            id: "p3",
            nome: "Quatro Queijos",
            descricao: "Mozzarella, catupiry, gorgonzola e parmesão",
            preco: 5490,
            imagem: UNSPLASH_PIZZAS[2],
            tag: "Favorito",
          },
        ],
      },
      {
        id: "especiais",
        nome: "Especiais",
        emoji: "⭐",
        itens: [
          {
            id: "p4",
            nome: "Don Corleone",
            descricao: "Molho rosé, camarão ao alho, rúcula e tomate seco",
            preco: 7490,
            imagem: UNSPLASH_PIZZAS[3],
            destaque: true,
            tag: "Chefe indica",
          },
        ],
      },
      {
        id: "bebidas-pizza",
        nome: "Bebidas",
        emoji: "🍷",
        itens: [
          {
            id: "pv1",
            nome: "Vinho da Casa",
            descricao: "Tinto suave — garrafa 750ml",
            preco: 5990,
            imagem: "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=400&q=80",
          },
          {
            id: "pv2",
            nome: "Refrigerante 2L",
            descricao: "Coca-Cola, Guaraná ou Sprite",
            preco: 1290,
            imagem: "https://images.unsplash.com/photo-1624517452488-04869289c4ca?w=400&q=80",
          },
        ],
      },
    ],
  },

  acai: {
    slug: "acai",
    nome: "Açaí do Bem",
    subtitulo: "Puro, saudável e delicioso",
    corPrimaria: "#6B21A8",
    corSecundaria: "#A855F7",
    logo: "🫐",
    banner: "https://images.unsplash.com/photo-1553361371-9b22f78e8b1d?w=800&q=80",
    horario: "Todos os dias 10h–22h",
    telefone: "(11) 96666-6666",
    endereco: "Rua Augusta, 789 – Consolação, SP",
    entregaMin: 25,
    taxaEntrega: 399,
    categorias: [
      {
        id: "tigelas",
        nome: "Tigelas",
        emoji: "🥣",
        itens: [
          {
            id: "a1",
            nome: "Tigela P (300ml)",
            descricao: "Açaí puro com granola, banana e mel",
            preco: 1990,
            imagem: UNSPLASH_ACAI[0],
          },
          {
            id: "a2",
            nome: "Tigela M (500ml)",
            descricao: "Açaí puro com granola, banana, morango e mel",
            preco: 2690,
            imagem: UNSPLASH_ACAI[1],
            destaque: true,
            tag: "Mais pedido",
          },
          {
            id: "a3",
            nome: "Tigela G (700ml)",
            descricao: "Açaí puro com granola, banana, morango, leite ninho e calda de chocolate",
            preco: 3490,
            imagem: UNSPLASH_ACAI[2],
          },
        ],
      },
      {
        id: "especiais-acai",
        nome: "Especiais",
        emoji: "⭐",
        itens: [
          {
            id: "a4",
            nome: "Açaí Premium",
            descricao: "Açaí com whey protein, granola sem glúten, castanhas e frutas vermelhas",
            preco: 4290,
            imagem: UNSPLASH_ACAI[3],
            destaque: true,
            tag: "Fitness",
          },
        ],
      },
      {
        id: "extras",
        nome: "Complementos",
        emoji: "🍓",
        itens: [
          {
            id: "x1",
            nome: "Granola Extra",
            descricao: "Porção extra de granola artesanal",
            preco: 390,
            imagem: "https://images.unsplash.com/photo-1597714026720-8f74c62310ba?w=400&q=80",
          },
          {
            id: "x2",
            nome: "Frutas Extras",
            descricao: "Morango, kiwi ou manga picados",
            preco: 590,
            imagem: "https://images.unsplash.com/photo-1550258987-190a2d41a8ba?w=400&q=80",
          },
        ],
      },
    ],
  },
};

export const DEFAULT_TEMPLATE = templates.hamburgueria;

export function getTemplate(slug: string | null): RestaurantTemplate {
  if (!slug) return DEFAULT_TEMPLATE;
  return templates[slug] ?? DEFAULT_TEMPLATE;
}

export function formatPrice(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}
