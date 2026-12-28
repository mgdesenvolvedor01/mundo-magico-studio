// Catálogo do estúdio: formatos, estilos, objetivos e projetos de exemplo.
export const FORMATS = [
  { id: 'arte', name: 'Arte publicitária', desc: 'Foto ou arte estática para o feed', w: 1080, h: 1350, kind: 'imagem', icon: 'image' },
  { id: 'story', name: 'Story', desc: 'Tela cheia para Instagram', w: 1080, h: 1920, kind: 'imagem', icon: 'image' },
  { id: 'banner', name: 'Banner promocional', desc: 'Horizontal para site e anúncios', w: 1920, h: 1080, kind: 'imagem', icon: 'image' },
  { id: 'carrossel', name: 'Carrossel', desc: 'Capa, benefícios e oferta em sequência', w: 1080, h: 1350, kind: 'carrossel', icon: 'copy' },
  { id: 'gif', name: 'GIF animado', desc: 'Quadrado, curto e em repetição', w: 1080, h: 1080, kind: 'animado', icon: 'play' },
  { id: 'video', name: 'Vídeo publicitário', desc: 'Vertical, com roteiro em cenas', w: 1080, h: 1920, kind: 'animado', icon: 'film' },
];
export const format = (id) => FORMATS.find((f) => f.id === id) || FORMATS[0];

export const GOALS = [
  { id: 'vender', name: 'Vender agora', cta: 'Compre agora' },
  { id: 'lancar', name: 'Lançar um produto', cta: 'Conheça' },
  { id: 'promo', name: 'Divulgar promoção', cta: 'Aproveite' },
  { id: 'marca', name: 'Fortalecer a marca', cta: 'Saiba mais' },
  { id: 'contato', name: 'Gerar contatos', cta: 'Fale com a gente' },
];
export const goal = (id) => GOALS.find((g) => g.id === id) || GOALS[0];

// Paletas das PEÇAS (não da interface): fundo, fundo 2, texto, destaque.
const p = (name, bg, bg2, ink, accent) => ({ name, bg, bg2, ink, accent });
export const STYLES = [
  { id: 'luxo', name: 'Luxuoso e sofisticado', short: 'Luxuoso', desc: 'Fundo profundo, moldura fina, serifa clássica e muito respiro.', head: 'Bodoni Moda', hw: 500, body: 'Jost', bw: 400, motion: 'suave',
    palettes: [p('Ônix e ouro', '#15100c', '#3a2715', '#f3e3c3', '#d3a551'), p('Vinho', '#2a0a14', '#5a1a2c', '#f6e2dc', '#d99a7c'), p('Marfim', '#efe6d6', '#dccbb0', '#2a1e12', '#9a6b25')] },
  { id: 'minimal', name: 'Minimalista e elegante', short: 'Minimalista', desc: 'Produto isolado, quase nada em volta, texto pequeno e preciso.', head: 'Jost', hw: 400, body: 'Jost', bw: 400, motion: 'suave',
    palettes: [p('Papel', '#f2f1ee', '#e3e1dc', '#1b1b1a', '#1b1b1a'), p('Areia', '#e6dccd', '#d6c8b4', '#2b241c', '#7b4f2c'), p('Grafite', '#26282a', '#34373a', '#f1f1ef', '#f1f1ef')] },
  { id: 'moderno', name: 'Moderno e comercial', short: 'Moderno', desc: 'Blocos de cor, grade firme e leitura rápida da oferta.', head: 'Red Hat Display', hw: 800, body: 'Red Hat Text', bw: 500, motion: 'dinamico',
    palettes: [p('Cobalto', '#f4f5f7', '#2347e0', '#10142b', '#2347e0'), p('Tangerina', '#fff6ec', '#f26a1b', '#2a1204', '#c94a05'), p('Floresta', '#f1f4ea', '#1c5b45', '#0d2a20', '#1c5b45')] },
  { id: 'criativo', name: 'Criativo e impactante', short: 'Impactante', desc: 'Título gigante atrás do produto, cor chapada e tensão visual.', head: 'Anton', hw: 400, body: 'Red Hat Text', bw: 600, motion: 'impacto',
    palettes: [p('Coral elétrico', '#ff5a3c', '#ff8a5c', '#1c0703', '#fff0d9'), p('Ácido', '#d6f23c', '#a9d600', '#14180a', '#14180a'), p('Violeta', '#5b2be0', '#7e52ff', '#fdf6ff', '#ffd23c')] },
  { id: 'natural', name: 'Natural e realista', short: 'Natural', desc: 'Luz suave, tons de terra e a fotografia como protagonista.', head: 'Fraunces', hw: 500, body: 'Red Hat Text', bw: 500, motion: 'suave',
    palettes: [p('Barro', '#e9dcc7', '#c79a6b', '#33210f', '#8a4a1f'), p('Musgo', '#dfe3d0', '#8c9a6c', '#232b16', '#4f5f2c'), p('Linho escuro', '#3b2e22', '#6c533b', '#f5ead9', '#e0a766')] },
  { id: 'editorial', name: 'Editorial e cinematográfico', short: 'Editorial', desc: 'Capa de revista: imagem em tela cheia, serifa grande e legenda.', head: 'Instrument Serif', hw: 400, body: 'Red Hat Text', bw: 500, motion: 'cinema',
    palettes: [p('Noite', '#0e1216', '#2b3a44', '#f4efe6', '#e6c08a'), p('Película', '#2b1d18', '#6a3f2c', '#fbeee0', '#f2a56b'), p('Estúdio claro', '#dcdad5', '#b8b5ae', '#121212', '#8f2f1e')] },
  { id: 'promo', name: 'Promocional e persuasivo', short: 'Promocional', desc: 'Preço em destaque, selo de oferta e chamada impossível de perder.', head: 'Archivo Black', hw: 400, body: 'Red Hat Text', bw: 700, motion: 'impacto',
    palettes: [p('Oferta', '#ffd400', '#ffb700', '#170f00', '#d81313'), p('Vermelho', '#d3121f', '#a50a15', '#ffffff', '#ffe04a'), p('Azul varejo', '#0b3fd6', '#062a99', '#ffffff', '#ffd83a')] },
];
export const style = (id) => STYLES.find((s) => s.id === id) || STYLES[2];
export const FONTS = [...new Set(STYLES.flatMap((s) => [s.head, s.body]))];
export const MOTIONS = [
  { id: 'suave', name: 'Suave' }, { id: 'dinamico', name: 'Dinâmico' }, { id: 'impacto', name: 'Impacto' }, { id: 'cinema', name: 'Cinema' }, { id: 'nenhum', name: 'Sem animação' },
];
export const MODES = [
  { id: 'original', name: 'Modo original', desc: 'Suas fotos ficam intactas. O estúdio trabalha composição, luz, fundo, textos e elementos gráficos.' },
  { id: 'criativo', name: 'Modo criativo', desc: 'Pede novos cenários e ambientes por IA, preservando produto, embalagem e logotipo.' },
];
export const emptyBrief = () => ({ produto: '', titulo: '', textos: '', preco: '', condicoes: '', beneficios: ['', '', ''], publico: '', objetivo: 'vender', cta: '', cenario: '', conceito: '' });
export const newDraft = () => ({ step: 0, mode: 'original', styleId: 'moderno', palette: 0, formats: ['arte', 'story'], media: [], brief: emptyBrief() });

const T0 = 1798300000000;
export const SAMPLES = [
  { id: 'ex-ambar', sample: true, mode: 'original', styleId: 'luxo', palette: 0, formats: ['story', 'arte', 'video'], createdAt: T0, updatedAt: T0,
    media: [{ id: 'ex-perfume', type: 'image', name: 'perfume.svg', url: 'assets/perfume.svg', w: 900, h: 1300, cutout: true }],
    brief: { ...emptyBrief(), produto: 'Âmbar Noir', titulo: 'A noite tem assinatura', textos: 'Eau de parfum 75 ml', preco: 'R$ 389', condicoes: 'ou 6x de R$ 64,83 sem juros', beneficios: ['Notas de âmbar e baunilha', 'Frasco de vidro recarregável', 'Edição de fim de ano'], publico: 'Adultos de 28 a 45 anos que compram perfumaria premium', objetivo: 'lancar', cta: 'Conheça' } },
  { id: 'ex-cafe', sample: true, mode: 'original', styleId: 'promo', palette: 0, formats: ['banner', 'carrossel', 'gif'], createdAt: T0 - 9e6, updatedAt: T0 - 9e6,
    media: [{ id: 'ex-cafe-m', type: 'image', name: 'cafe.svg', url: 'assets/cafe.svg', w: 900, h: 1300, cutout: true }],
    brief: { ...emptyBrief(), produto: 'Café Serra Alta', titulo: 'Seu café da semana mais barato', textos: 'Café em grãos 500 g', preco: 'R$ 34,90', condicoes: 'Oferta válida até 31/01', beneficios: ['Torra média', 'Grãos selecionados', 'Pacote com válvula'], publico: 'Quem prepara café em casa todos os dias', objetivo: 'promo', cta: 'Aproveite' } },
];
