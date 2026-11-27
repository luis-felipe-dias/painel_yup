// src/services/inbox.service.ts
//
// O que o painel fala com o bot sobre organização: quem responde cada
// cliente, etiquetas, notas e de quem é cada conversa.

import { whatsappApi } from "./api/client";
import type {
  ContagemAtendimento,
  Etiqueta,
  FichaContato,
  ItemFila,
  ModoAtendimento,
  Pasta,
} from "../types/inbox.types";

// ---------------------------------------------------------------- contato

export async function lerFichaContato(contatoId: string): Promise<FichaContato> {
  const { data } = await whatsappApi.get<FichaContato>(`/organizacao/contatos/${contatoId}`);
  return data;
}

/** Liga ou desliga a Peper para esse cliente. Fica registrado quem trocou. */
export async function definirAtendimento(
  contatoId: string,
  modo: ModoAtendimento,
  por: string
): Promise<void> {
  await whatsappApi.put(`/organizacao/contatos/${contatoId}/atendimento`, { modo, por });
}

export async function adicionarNota(contatoId: string, texto: string, por: string): Promise<void> {
  await whatsappApi.post(`/organizacao/contatos/${contatoId}/notas`, { texto, por });
}

export async function aplicarEtiqueta(
  contatoId: string,
  etiquetaId: string,
  por: string
): Promise<void> {
  await whatsappApi.post(`/organizacao/contatos/${contatoId}/etiquetas`, {
    etiqueta_id: etiquetaId,
    por,
  });
}

export async function removerEtiqueta(contatoId: string, etiquetaId: string): Promise<void> {
  await whatsappApi.delete(`/organizacao/contatos/${contatoId}/etiquetas/${etiquetaId}`);
}

// -------------------------------------------------------------- etiquetas

export async function listarEtiquetas(status?: string): Promise<{
  etiquetas: Etiqueta[];
  cores: Record<string, string>;
}> {
  const { data } = await whatsappApi.get("/organizacao/etiquetas", {
    params: status ? { status } : undefined,
  });
  return { etiquetas: data.etiquetas || [], cores: data.cores || {} };
}

/**
 * Atendente cria com admin=false: nasce como sugestão e já vale no
 * contato enquanto espera aprovação. Ninguém fica parado esperando.
 */
export async function criarEtiqueta(entrada: {
  nome: string;
  cor?: string;
  descricao?: string;
  grupo?: string;
  por: string;
  admin: boolean;
}): Promise<{ ok: boolean; ja_existia: boolean; etiqueta: Etiqueta }> {
  const { data } = await whatsappApi.post("/organizacao/etiquetas", entrada);
  return data;
}

export async function aprovarEtiqueta(
  id: string,
  por: string,
  correcao?: { nome?: string; cor?: string; descricao?: string }
): Promise<void> {
  await whatsappApi.post(`/organizacao/etiquetas/${id}/aprovar`, { por, ...correcao });
}

export async function recusarEtiqueta(id: string, por: string): Promise<void> {
  await whatsappApi.post(`/organizacao/etiquetas/${id}/recusar`, { por });
}

export async function arquivarEtiqueta(id: string, por: string): Promise<void> {
  await whatsappApi.post(`/organizacao/etiquetas/${id}/arquivar`, { por });
}

// ------------------------------------------------------------- atribuição

export async function listarFila(setor?: string, semDono = false): Promise<ItemFila[]> {
  const { data } = await whatsappApi.get("/atribuicao/fila", {
    params: { setor, sem_dono: semDono },
  });
  return data.itens || [];
}

/** Falha com 409 quando outra pessoa pegou primeiro — e isso é o certo. */
export async function pegarConversa(sessaoId: string, atendente: string): Promise<void> {
  await whatsappApi.post(`/atribuicao/sessoes/${sessaoId}/pegar`, { atendente });
}

export async function soltarConversa(sessaoId: string, atendente: string): Promise<void> {
  await whatsappApi.post(`/atribuicao/sessoes/${sessaoId}/soltar`, { atendente });
}

export async function atribuirConversa(
  sessaoId: string,
  para: string,
  por: string
): Promise<void> {
  await whatsappApi.post(`/atribuicao/sessoes/${sessaoId}/atribuir`, { para, por });
}

export async function moverPasta(sessaoId: string, pasta: Pasta, por: string): Promise<void> {
  await whatsappApi.post(`/atribuicao/sessoes/${sessaoId}/pasta`, { pasta, por });
}

export async function mudarSetor(sessaoId: string, setor: string, por: string): Promise<void> {
  await whatsappApi.post(`/atribuicao/sessoes/${sessaoId}/setor`, { setor, por });
}

// -------------------------------------------- modo de atendimento em massa

export async function contarAtendimento(): Promise<ContagemAtendimento> {
  const { data } = await whatsappApi.get("/organizacao/contatos-por-atendimento");
  return data;
}

/**
 * Sem `confirmoTotal`, o backend só devolve a previsão — não muda nada.
 * Com ele, aplica, e recusa se o número tiver mudado no meio do caminho.
 */
export async function atendimentoEmMassa(entrada: {
  modo: ModoAtendimento;
  por: string;
  apenasSemDefinicao?: boolean;
  confirmoTotal?: number;
}): Promise<any> {
  const { data } = await whatsappApi.post("/organizacao/contatos/atendimento-em-massa", {
    modo: entrada.modo,
    por: entrada.por,
    apenas_sem_definicao: entrada.apenasSemDefinicao ?? false,
    confirmo_total: entrada.confirmoTotal ?? null,
  });
  return data;
}
