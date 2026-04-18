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

  lanchonete: {
    slug: "lanchonete",
    nome: "Lanchonete do Bairro",
    subtitulo: "Feito com carinho desde 1992",
    corPrimaria: "#B45309",
    corSecundaria: "#D97706",
    logo: "🥪",
    banner: "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=800&q=80",
    horario: "Seg-Sáb 7h–21h | Dom 8h–15h",
    telefone: "(11) 95555-5555",
    endereco: "Rua do Comércio, 45 – Centro, SP",
    entregaMin: 30,
    taxaEntrega: 349,
    categorias: [
      {
        id: "lanches",
        nome: "Lanches",
        emoji: "🥪",
        itens: [
          {
            id: "l1",
            nome: "Misto Quente",
            descricao: "Pão de forma, presunto e queijo grelhados na chapa",
            preco: 990,
            imagem: "https://images.unsplash.com/photo-1528736235302-52922df5c122?w=400&q=80",
            destaque: true,
            tag: "Mais pedido",
          },
          {
            id: "l2",
            nome: "Bauru Tradicional",
            descricao: "Rosbife, queijo derretido, tomate e pepino em pão francês",
            preco: 1590,
            imagem: "https://images.unsplash.com/photo-1509722747041-616f39b57569?w=400&q=80",
          },
          {
            id: "l3",
            nome: "X-Tudo",
            descricao: "Hambúrguer, ovo, presunto, queijo, alface, tomate e maionese",
            preco: 2190,
            imagem: "https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=400&q=80",
            tag: "Especial",
          },
          {
            id: "l4",
            nome: "Cachorro-Quente",
            descricao: "Salsicha, purê de batata, milho, ervilha e batata palha",
            preco: 1290,
            imagem: "https://images.unsplash.com/photo-1612392166886-ee8475b03af2?w=400&q=80",
          },
        ],
      },
      {
        id: "porcoes",
        nome: "Porções",
        emoji: "🍟",
        itens: [
          {
            id: "po1",
            nome: "Batata Frita P",
            descricao: "Batata frita crocante com sal e orégano",
            preco: 1290,
            imagem: "https://images.unsplash.com/photo-1630431341973-02e1b662ec35?w=400&q=80",
            destaque: true,
          },
          {
            id: "po2",
            nome: "Batata Frita G",
            descricao: "Porção grande de batata frita crocante",
            preco: 1990,
            imagem: "https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?w=400&q=80",
          },
          {
            id: "po3",
            nome: "Isca de Frango",
            descricao: "Frango empanado crocante com molho barbecue ou ranch",
            preco: 2490,
            imagem: "https://images.unsplash.com/photo-1562967914-608f82629710?w=400&q=80",
          },
        ],
      },
      {
        id: "bebidas-lanch",
        nome: "Bebidas",
        emoji: "🧃",
        itens: [
          {
            id: "bl1",
            nome: "Suco Natural 400ml",
            descricao: "Laranja, limão, maracujá ou goiaba — feito na hora",
            preco: 799,
            imagem: "https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=400&q=80",
          },
          {
            id: "bl2",
            nome: "Vitamina de Banana",
            descricao: "Banana, leite, mel e aveia — 400ml",
            preco: 999,
            imagem: "https://images.unsplash.com/photo-1553530666-ba11a7da3888?w=400&q=80",
          },
          {
            id: "bl3",
            nome: "Refrigerante Lata",
            descricao: "Coca-Cola, Guaraná ou Sprite 350ml",
            preco: 499,
            imagem: "https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=400&q=80",
          },
        ],
      },
    ],
  },

  pastelaria: {
    slug: "pastelaria",
    nome: "Pastelaria Boa Morte",
    subtitulo: "Pastéis crocantes e fresquinhos",
    corPrimaria: "#CA8A04",
    corSecundaria: "#EAB308",
    logo: "🥟",
    banner: "https://images.unsplash.com/photo-1541614101331-1a5a3a194e92?w=800&q=80",
    horario: "Ter-Dom 10h–20h | Segunda fechado",
    telefone: "(11) 94444-4444",
    endereco: "Mercadão Municipal, Banca 47 – Centro, SP",
    entregaMin: 20,
    taxaEntrega: 299,
    categorias: [
      {
        id: "pasteis-salgados",
        nome: "Salgados",
        emoji: "🥟",
        itens: [
          {
            id: "ps1",
            nome: "Pastel de Carne",
            descricao: "Carne moída temperada com tomate, cebola e salsa",
            preco: 890,
            imagem: "https://images.unsplash.com/photo-1586190848861-99aa4a171e90?w=400&q=80",
            destaque: true,
            tag: "Clássico",
          },
          {
            id: "ps2",
            nome: "Pastel de Queijo",
            descricao: "Queijo mozzarella derretido e cremoso",
            preco: 790,
            imagem: "https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=400&q=80",
            tag: "Mais pedido",
          },
          {
            id: "ps3",
            nome: "Pastel de Frango",
            descricao: "Frango desfiado com catupiry e temperos especiais",
            preco: 990,
            imagem: "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=400&q=80",
          },
          {
            id: "ps4",
            nome: "Pastel de Camarão",
            descricao: "Camarão ao alho com cream cheese",
            preco: 1390,
            imagem: "https://images.unsplash.com/photo-1559847844-5315695dadae?w=400&q=80",
            tag: "Especial",
          },
        ],
      },
      {
        id: "pasteis-doces",
        nome: "Doces",
        emoji: "🍫",
        itens: [
          {
            id: "pd1",
            nome: "Pastel de Nutella",
            descricao: "Nutella cremosa com morango fresco",
            preco: 1190,
            imagem: "https://images.unsplash.com/photo-1548365328-8c6db3220e4c?w=400&q=80",
            destaque: true,
          },
          {
            id: "pd2",
            nome: "Pastel de Banana",
            descricao: "Banana caramelizada com canela e leite condensado",
            preco: 990,
            imagem: "https://images.unsplash.com/photo-1603073163308-9654c3fb70b5?w=400&q=80",
          },
        ],
      },
      {
        id: "caldo-bebida",
        nome: "Caldos e Bebidas",
        emoji: "🍵",
        itens: [
          {
            id: "cb1",
            nome: "Caldo de Cana",
            descricao: "Caldo de cana gelado — 500ml",
            preco: 699,
            imagem: "https://images.unsplash.com/photo-1623428187969-5da2dcea5ebf?w=400&q=80",
            tag: "Tradicional",
          },
          {
            id: "cb2",
            nome: "Caldo Verde",
            descricao: "Sopa cremosa de batata com couve e linguiça",
            preco: 1290,
            imagem: "https://images.unsplash.com/photo-1547592180-85f173990554?w=400&q=80",
          },
        ],
      },
    ],
  },

  sorvete: {
    slug: "sorvete",
    nome: "Sorveteria Polar",
    subtitulo: "Gelatos artesanais e sorvetes cremosos",
    corPrimaria: "#0EA5E9",
    corSecundaria: "#E879F9",
    logo: "🍦",
    banner: "https://images.unsplash.com/photo-1501443762994-82bd5dace89a?w=800&q=80",
    horario: "Todos os dias 11h–22h",
    telefone: "(11) 93333-3333",
    endereco: "Alameda Santos, 321 – Jardins, SP",
    entregaMin: 20,
    taxaEntrega: 449,
    categorias: [
      {
        id: "casquinhas",
        nome: "Casquinhas",
        emoji: "🍦",
        itens: [
          {
            id: "sv1",
            nome: "Casquinha Simples",
            descricao: "1 sabor à escolha em casquinha crocante",
            preco: 790,
            imagem: "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=400&q=80",
            destaque: true,
            tag: "Mais pedido",
          },
          {
            id: "sv2",
            nome: "Casquinha Dupla",
            descricao: "2 sabores à escolha em casquinha especial",
            preco: 1290,
            imagem: "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=400&q=80",
          },
          {
            id: "sv3",
            nome: "Cone Trufado",
            descricao: "Cone recheado de chocolate com 2 bolas de gelato",
            preco: 1690,
            imagem: "https://images.unsplash.com/photo-1488900128323-21503983a07e?w=400&q=80",
            tag: "Especial",
          },
        ],
      },
      {
        id: "copinhos",
        nome: "Copinhos",
        emoji: "🍨",
        itens: [
          {
            id: "cp1",
            nome: "Copa P (200ml)",
            descricao: "Sorvete cremoso com calda e cobertura à escolha",
            preco: 1290,
            imagem: "https://images.unsplash.com/photo-1567206563114-c179706fef7e?w=400&q=80",
          },
          {
            id: "cp2",
            nome: "Copa M (350ml)",
            descricao: "Sorvete cremoso com frutas, calda e chantilly",
            preco: 1890,
            imagem: "https://images.unsplash.com/photo-1576506295286-5cda18df43e7?w=400&q=80",
            destaque: true,
          },
          {
            id: "cp3",
            nome: "Sundae Especial",
            descricao: "2 bolas de sorvete, calda quente de chocolate, amendoim e chantilly",
            preco: 2390,
            imagem: "https://images.unsplash.com/photo-1551024601-bec78aea704b?w=400&q=80",
            tag: "Favorito",
          },
        ],
      },
      {
        id: "milkshake",
        nome: "Milk Shakes",
        emoji: "🥤",
        itens: [
          {
            id: "ms1",
            nome: "Milk Shake Clássico",
            descricao: "Chocolate, morango ou baunilha — 400ml",
            preco: 1890,
            imagem: "https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=400&q=80",
          },
          {
            id: "ms2",
            nome: "Milk Shake Gourmet",
            descricao: "Nutella, Oreo ou Kitkat — 500ml extracremoso",
            preco: 2590,
            imagem: "https://images.unsplash.com/photo-1541658016709-82535e94bc69?w=400&q=80",
            destaque: true,
            tag: "Novo",
          },
        ],
      },
    ],
  },

  cafeteria: {
    slug: "cafeteria",
    nome: "Café Central",
    subtitulo: "Café especial e bolos artesanais",
    corPrimaria: "#78350F",
    corSecundaria: "#B45309",
    logo: "☕",
    banner: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800&q=80",
    horario: "Seg-Sex 7h–19h | Sáb 8h–17h | Dom fechado",
    telefone: "(11) 92222-2222",
    endereco: "Rua Oscar Freire, 654 – Jardins, SP",
    entregaMin: 30,
    taxaEntrega: 499,
    categorias: [
      {
        id: "cafes",
        nome: "Cafés",
        emoji: "☕",
        itens: [
          {
            id: "cf1",
            nome: "Espresso Duplo",
            descricao: "Blend especial de grãos arábica com crema perfeita",
            preco: 890,
            imagem: "https://images.unsplash.com/photo-1510591509098-f4fdc6d0ff04?w=400&q=80",
            destaque: true,
            tag: "Mais pedido",
          },
          {
            id: "cf2",
            nome: "Cappuccino",
            descricao: "Espresso, leite vaporizado e espuma cremosa — 200ml",
            preco: 1290,
            imagem: "https://images.unsplash.com/photo-1572442388796-11668a67e53d?w=400&q=80",
          },
          {
            id: "cf3",
            nome: "Latte Macchiato",
            descricao: "Leite vaporizado com shot de espresso — 300ml",
            preco: 1490,
            imagem: "https://images.unsplash.com/photo-1517701604599-bb29b565090c?w=400&q=80",
          },
          {
            id: "cf4",
            nome: "Cold Brew",
            descricao: "Café infucionado a frio por 18h — gelado e suave — 300ml",
            preco: 1690,
            imagem: "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=400&q=80",
            tag: "Novo",
          },
        ],
      },
      {
        id: "bolos",
        nome: "Bolos e Doces",
        emoji: "🍰",
        itens: [
          {
            id: "bk1",
            nome: "Bolo de Cenoura",
            descricao: "Bolo fofinho com cobertura de chocolate — fatia generosa",
            preco: 1390,
            imagem: "https://images.unsplash.com/photo-1621303837174-89787a7d4729?w=400&q=80",
            destaque: true,
            tag: "Favorito",
          },
          {
            id: "bk2",
            nome: "Cheesecake de Frutas",
            descricao: "Cheesecake cremoso com calda de frutas vermelhas",
            preco: 1690,
            imagem: "https://images.unsplash.com/photo-1533134242443-d4fd215305ad?w=400&q=80",
          },
          {
            id: "bk3",
            nome: "Brownie com Sorvete",
            descricao: "Brownie quente de chocolate com sorvete de baunilha",
            preco: 1890,
            imagem: "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=400&q=80",
          },
        ],
      },
      {
        id: "salgados-cafe",
        nome: "Salgados",
        emoji: "🥐",
        itens: [
          {
            id: "sc1",
            nome: "Croissant de Presunto",
            descricao: "Croissant amanteigado com presunto e queijo gruyère",
            preco: 1290,
            imagem: "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=400&q=80",
          },
          {
            id: "sc2",
            nome: "Quiche Lorraine",
            descricao: "Torta francesa com creme, bacon e queijo — fatia",
            preco: 1590,
            imagem: "https://images.unsplash.com/photo-1486365227551-f3f90034a57c?w=400&q=80",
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
