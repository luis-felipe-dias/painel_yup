// src/types/inbox.types.ts
//
// Caixa de Entrada: modo de atendimento do contato, etiquetas e posse.
// Espelha app/api/etiquetas.py e app/api/atribuicao.py do bot.

/** Permanente, do CONTATO. Não confundir com posse, que é da conversa. */
export type ModoAtendimento = "peper" | "manual";

export const ROTULO_MODO: Record<ModoAtendimento, string> = {
  peper: "Peper",
  manual: "Manual",
};

export const EXPLICA_MODO: Record<ModoAtendimento, string> = {
  peper:
    "A Peper faz a triagem e chama a equipe quando precisa. É o caminho de quem escreve pela primeira vez.",
  manual:
    "Nada automático responde esse contato: nem a Peper, nem o menu de botões. A mensagem dele entra direto na fila e espera uma pessoa.",
};

export type StatusEtiqueta = "sugerida" | "aprovada" | "recusada" | "arquivada";

export interface Etiqueta {
  id: string;
  nome: string;
  chave: string;
  cor: string;
  /** Já vem resolvido do backend — a paleta é fechada lá. */
  hex: string;
  descricao?: string | null;
  grupo?: string | null;
  status: StatusEtiqueta;
  criada_por?: string;
  aprovada_por?: string | null;
  usos: number;
}

export interface Nota {
  texto: string;
  por: string;
  em: string;
}

export interface FichaContato {
  sucesso: boolean;
  id: string;
  nome: string;
  telefone: string;
  atendimento: ModoAtendimento;
  /** Vazio para quem só conversa pela API oficial da Meta: lá o webhook
   *  traz só nome e wa_id, sem foto de perfil do cliente. */
  foto_url?: string | null;
  atendimento_por?: string | null;
  setor_padrao?: string | null;
  etiquetas: Etiqueta[];
  notas: Nota[];
}

/**
 * Janela de 24h da Cloud API da Meta, calculada no backend
 * (`app/core/janela.py`). Na Z-API vem sempre aberta: lá a janela
 * não existe.
 */
export interface JanelaAtendimento {
  estado: "aberta" | "fechando" | "fechada" | "desconhecida";
  pode_texto_livre: boolean;
  canal?: string;
  motivo?: string;
  expira_em?: string;
  expirou_em?: string;
  segundos_restantes?: number;
  restante_legivel?: string;
}

export interface ItemFila {
  sessao_id: string;
  contato_id: string | null;
  nome: string;
  setor: string | null;
  dono: string | null;
  esperando_desde: string | null;
  posse_expira_em: string | null;
  motivo_fila?: string | null;
}

export type Pasta = "entrada" | "concluidos" | "spam";

export const ROTULO_PASTA: Record<Pasta, string> = {
  entrada: "Entrada",
  concluidos: "Concluídos",
  spam: "Spam",
};

export const SETORES = [
  "atendimento",
  "financeiro",
  "tecnico",
  "comercial",
  "rh",
  "ouvidoria",
  "qualidade",
] as const;

export interface ContagemAtendimento {
  total: number;
  peper: number;
  manual: number;
  sem_definicao: number;
  padrao_novos: ModoAtendimento;
}
