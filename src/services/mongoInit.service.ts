import { painelApi } from './api/client';

/**
 * Checagem de saúde do banco do painel.
 *
 * 01/12/2026 — este arquivo foi reduzido a isto, e vale registrar o porquê.
 *
 * Ele tinha uma função `inicializarAdmin()` que carregava a senha do
 * administrador como valor padrão no código:
 *
 *     const adminPassword = import.meta.env.VITE_ADMIN_PASSWORD || '<senha>';
 *     console.log(`🔑 Senha: ${adminPassword}`);
 *
 * Duas coisas erradas de uma vez. Primeiro, o front-end é público: tudo que
 * está aqui vai para o JavaScript que QUALQUER visitante do painel baixa.
 * Conferido no ar — a senha estava legível no bundle, e era a mesma do
 * `.env`, não um exemplo. Segundo, o `console.log` imprimia a senha no
 * console do navegador de quem abrisse a página.
 *
 * A função também chamava `POST /auth/inicializar`, rota que NÃO existe no
 * servidor: era código morto desde sempre, e todo chamado dava 404.
 *
 * Criar o primeiro administrador é tarefa de servidor, com a senha vindo do
 * `.env` dele. O navegador não participa disso e não precisa conhecer
 * senha nenhuma.
 */
export const mongoInitService = {
  async verificarConexao(): Promise<boolean> {
    try {
      // `painelApi`, não `api`: o `api` exportado por client.ts é o cliente
      // do BOT, e a rota /auth/health é do painel. Com o cliente errado a
      // chamada ia para peper.grupoyup.com.br e voltava 404 em toda carga
      // da página — o aviso "[WhatsApp] 404" que aparecia no console.
      const response = await painelApi.get('/auth/health');
      return response.data?.status === 'connected';
    } catch (error) {
      console.error('Não consegui falar com o banco do painel:', error);
      return false;
    }
  },
};
