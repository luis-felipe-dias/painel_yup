import type { JanelaAtendimento } from "./inbox.types";

export interface Sessao {
  id: string;
  nome: string;
  telefone: string;
  ultimaInteracao: string;
  estado: "aberta" | "aguardando" | "fechada";
  status: "online" | "offline" | "digitando";
  aguardandoAtendente: boolean;
  createdAt: string;
  updatedAt: string;
  setorResponsavel?: string;
  statusOriginal?: string;
  estadoAtualOriginal?: string;
  // true = essa sessão é um GRUPO do WhatsApp, não um cliente individual
  isGroup?: boolean;
  // true = o atendente mandou a primeira mensagem (não foi o cliente que chamou)
  iniciadaPorAtendente?: boolean;
  // Desde quando o cliente está esperando resposta (null quando não está
  // aguardando) - diferente de ultimaInteracao, que é a última mensagem
  // de qualquer um dos lados.
  aguardandoDesde?: string | null;
  // Quantas mensagens do cliente ainda não foram respondidas. Vem de
  // /human/sessoes/abertas (campo unread_messages). O endpoint /human/sessoes
  // NÃO devolve esse número - por isso o contador só aparece depois que o
  // serviço passar a ler o endpoint de abertas.
  naoLidas?: number;
  // --- Caixa de Entrada (25/11/2026)
  // Id do CONTATO, não da sessão. O painel do contato (modo de
  // atendimento, etiquetas, notas) depende dele, e a lista não devolvia.
  contatoId?: string | null;
  /** Foto do contato. Vazia em quem so fala pela API oficial da Meta. */
  fotoUrl?: string | null;
  // "peper" | "manual" — permanente, do contato. É o que pinta a faixa.
  atendimento?: "peper" | "manual";
  etiquetas?: string[];
  // Atendente dono da conversa (null = na fila, livre para pegar).
  dono?: string | null;
  /**
   * Quando cada login abriu esta conversa: { "adm": "2026-12-17T18:06:50" }.
   * Mapa, e nao um carimbo so, porque a leitura da Marcela nao pode
   * apagar o aviso do Pablo. Hoje todos entram como `adm` e o efeito e
   * "a loja ja olhou"; quando cada um usar o seu login vira "eu ja olhei".
   */
  lidaPor?: Record<string, string>;
  /**
   * A ultima mensagem da conversa e do CLIENTE — ou seja, a bola esta
   * com a loja. Vem do backend, medido nas mensagens, porque
   * `aguardandoAtendente` so cobre o caso em que a Peper transferiu.
   */
  semResposta?: boolean;
  /** Quando o cliente falou e ficou sem resposta. Null se ja responderam. */
  semRespostaDesde?: string | null;
  // Enquanto no futuro, a Peper não responde esta conversa.
  posseExpiraEm?: string | null;
  pasta?: "entrada" | "concluidos" | "spam";
  /**
   * Janela de 24h da Cloud API da Meta, calculada pelo backend. Quando
   * `pode_texto_livre` é falso, o campo de digitação é bloqueado: a Meta
   * recusaria o envio e a mensagem ficaria no histórico como entregue.
   */
  janela?: JanelaAtendimento;
  // Campos adicionais para priorização
  prioridade?: 'alta' | 'media' | 'baixa';
  tempoEspera?: number; // em minutos
}

export interface SessaoFilter {
  status?: "aberta" | "aguardando" | "fechada";
  search?: string;
  page?: number;
  limit?: number;
}

// Ordem de prioridade para ordenação
export const PRIORIDADE_ORDEM = {
  aguardando: 0,  // Maior prioridade
  respondida: 1,   // Média prioridade
  finalizada: 2    // Menor prioridade
};