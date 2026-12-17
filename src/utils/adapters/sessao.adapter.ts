import { Sessao } from "../../types/sessoes.types";
import type { JanelaAtendimento } from "../../types/inbox.types";

interface ApiSessao {
  sessao_id: string;
  cliente: string;
  telefone: string;
  status: string;
  estado_atual: string;
  setor_responsavel: string;
  aguardando_atendente: boolean;
  data_inicio: string;
  ultima_interacao: string;
  is_group?: boolean;
  iniciada_por_atendente?: boolean;
  aguardando_desde?: string | null;
  contato_id?: string | null;
  foto_url?: string | null;
  atendimento?: string;
  etiquetas?: string[];
  dono?: string | null;
  lida_por?: Record<string, string>;
  sem_resposta?: boolean;
  sem_resposta_desde?: string | null;
  posse_expira_em?: string | null;
  pasta?: string;
  janela?: JanelaAtendimento;
  [key: string]: any;
}

export function adaptSessao(apiSessao: ApiSessao): Sessao {
  const mapStatus = (status: string): "online" | "offline" | "digitando" => {
    if (status === "humano" || status === "online") return "online";
    if (status === "digitando") return "digitando";
    return "offline";
  };

  // Antes comparava com estado_atual ("menu_principal", "promocoes" etc,
  // o estado do FLUXO DO BOT) contra valores ("atendimento_humano",
  // "aberta") que o backend nunca escreve nesse campo - então toda sessão
  // humana caía no "fechada" por padrão e o painel mostrava "Finalizada"
  // pra conversas que estavam abertas e ativas. O campo certo pra saber
  // se está aberta é o status da sessão (humano/ativa vs finalizada).
  const mapEstado = (status: string, aguardandoAtendente: boolean, iniciadaPorAtendente: boolean): "aberta" | "aguardando" | "fechada" => {
    if (aguardandoAtendente) return "aguardando";
    // "ativa" = ainda no fluxo do bot (nunca entrou em humano, ou pediu
    // cancelamento e voltou pro bot) - cinza, igual sempre foi. Só
    // "humano"/"aguardando_atendente" é atendimento humano de verdade
    // (azul). Isso quebrou quando corrigi o bug do "Finalizada" errado:
    // inclui "ativa" aqui por engano e pintou os clientes ainda-no-bot de
    // azul como se já estivessem em atendimento.
    // Exceção: sessão que o ATENDENTE iniciou fica com status "ativa" de
    // propósito (pro bot poder voltar sozinho depois dos 30min - ver
    // human.py), mas na prática É atendimento humano em andamento, então
    // conta como "aberta" mesmo com status "ativa".
    if (status === "humano" || status === "aguardando_atendente" || iniciadaPorAtendente) return "aberta";
    return "fechada";
  };

  return {
    id: apiSessao.sessao_id,
    nome: apiSessao.cliente || "Cliente",
    telefone: apiSessao.telefone || "",
    ultimaInteracao: apiSessao.ultima_interacao || apiSessao.data_inicio || new Date().toISOString(),
    estado: mapEstado(apiSessao.status, apiSessao.aguardando_atendente || false, apiSessao.iniciada_por_atendente || false),
    status: mapStatus(apiSessao.status),
    aguardandoAtendente: apiSessao.aguardando_atendente || false,
    createdAt: apiSessao.data_inicio || new Date().toISOString(),
    updatedAt: apiSessao.ultima_interacao || apiSessao.data_inicio || new Date().toISOString(),
    setorResponsavel: apiSessao.setor_responsavel,
    statusOriginal: apiSessao.status,
    estadoAtualOriginal: apiSessao.estado_atual,
    isGroup: apiSessao.is_group || false,
    iniciadaPorAtendente: apiSessao.iniciada_por_atendente || false,
    aguardandoDesde: apiSessao.aguardando_desde || null,
    contatoId: apiSessao.contato_id ?? null,
    fotoUrl: apiSessao.foto_url ?? null,
    atendimento: apiSessao.atendimento === "peper" ? "peper" : "manual",
    etiquetas: apiSessao.etiquetas || [],
    dono: apiSessao.dono ?? null,
    lidaPor: apiSessao.lida_por || {},
    semResposta: apiSessao.sem_resposta ?? false,
    semRespostaDesde: apiSessao.sem_resposta_desde ?? null,
    posseExpiraEm: apiSessao.posse_expira_em ?? null,
    // Janela de 24h da Meta. Vai crua do backend porque quem decide a
    // regra é ele — o painel só desenha o que recebe.
    janela: apiSessao.janela,
    pasta: apiSessao.pasta || "entrada",
  };
}

export function adaptSessoes(apiSessoes: ApiSessao[]): Sessao[] {
  if (!Array.isArray(apiSessoes)) return [];
  return apiSessoes.map(adaptSessao);
}