import { style, format } from '../config.js';
export const images = {
  id: 'images', name: 'Geração de imagens', connected: false, transport: null,
  what: 'Cenários e ambientes novos do modo criativo.',
  needs: 'Conta em um serviço de geração de imagens, a escolher',
  where: ['Modo criativo', 'Aba Foto do editor'],
  tasks: { cenario: 'Gerar cenário' },
  buildRequest(task, project, piece) {
    return {
      servico: 'geracao_de_imagens', tarefa: task, produto: project.brief.produto,
      imagens_de_referencia: project.media.filter((m) => m.type === 'image').map((m) => m.name),
      cenario: project.brief.cenario || null, estilo: style(project.styleId).name,
      tamanho: piece ? `${format(piece.formatId).w}x${format(piece.formatId).h}` : null,
      preservar: ['forma do produto', 'embalagem', 'logotipo', 'textos do rótulo'],
    };
  },
};
