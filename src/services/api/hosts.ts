// src/services/api/hosts.ts
//
// OS ENDEREÇOS DOS TRÊS SERVIÇOS, EM UM LUGAR SÓ.
//
// POR QUE ISTO EXISTE
// Até 27/11/2026 o endereço do backend de estoque estava escrito à mão em
// sete pontos do código (`https://api.nowlords.com.br` em estoque.service,
// estoqueCatalogo.service — três vezes — e liveUpdates), e os outros dois
// serviços moravam como IP e porta em .env, .env.production e no proxy do
// vite.config. Trocar de domínio exigia caçar string em seis arquivos, e
// esquecer um significa uma tela que continua chamando o endereço velho
// sem ninguém perceber até ela quebrar.
//
// Agora: variável de ambiente, com um lugar só de fallback.
//
// COMO SOBRESCREVER (arquivo .env na raiz do painel)
//   VITE_API_ESTOQUE_URL=https://api.grupoyup.com.br
//   VITE_API_WHATSAPP_URL=https://peper.grupoyup.com.br
//   VITE_API_PAINEL_URL=https://central.grupoyup.com.br

/** Backend de estoque (meu_projeto) — produtos, saldo, contagem. */
export const API_ESTOQUE = (
  import.meta.env.VITE_API_ESTOQUE_URL || "https://api.grupoyup.com.br"
).replace(/\/+$/, "");

/** Bot da Peper (whats-bot) — conversas, curadoria, etiquetas. */
export const API_WHATSAPP = (
  import.meta.env.VITE_API_WHATSAPP_URL || "https://peper.grupoyup.com.br"
).replace(/\/+$/, "");

/** server.js do próprio painel — login e MongoDB. */
export const API_PAINEL = (
  import.meta.env.VITE_API_PAINEL_URL || "https://central.grupoyup.com.br"
).replace(/\/+$/, "");

/** Prefixo usado pela maior parte das rotas de estoque. */
export const API_ESTOQUE_BASE = `${API_ESTOQUE}/estoque`;
