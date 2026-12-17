import { whatsappApi } from './api/client';
import { Sessao, SessaoFilter } from '../types/sessoes.types';
import { adaptSessoes } from '../utils/adapters/sessao.adapter';

export const SETORES: Record<string, string> = {
  atendimento: "Atendimento",
  financeiro: "Financeiro",
  comercial: "Comercial",
  ouvidoria: "Ouvidoria",
  tecnico: "Técnico",
  rh: "RH",
  qualidade: "Qualidade"
};

const MAPEAMENTO_SETORES: Record<string, string> = {
  'atendente': 'atendimento',
  'pedido': 'financeiro',
  'trocas': 'comercial',
  'reclamacao': 'ouvidoria',
  'sugestoes': 'qualidade',
  'impressao': 'tecnico',
  'encadernacao': 'tecnico',
  'plastificacao': 'tecnico',
  'curriculo': 'rh'
};

/**
 * LEITURA DA CONVERSA (17/12/2026, pedido do Pablo)
 *
 * "Eu nao sei qual cliente eu ja olhei." Nada no painel respondia isso:
 * o card dizia "Em atendimento" para todas, inclusive para as que a
 * Peper estava tocando sozinha.
 *
 * Quem marca e o ato de ABRIR a conversa, nao um botao. Botao de "marcar
 * como lida" num dia corrido nao e clicado por ninguem; abrir a conversa
 * e inevitavel. O botao existe para o caminho inverso: bati o olho,
 * quero voltar depois.
 */
export function loginAtual(): string {
  try {
    const u = JSON.parse(localStorage.getItem("usuario") || "{}");
    return String(u.login || u.nome || "adm").replace(/[.$]/g, "_");
  } catch {
    return "adm";
  }
}

/**
 * Nao existe rotina que "desmarque" quando chega mensagem nova: a conta
 * e feita aqui, na hora de desenhar. Mensagem do cliente OU da Peper
 * empurra `ultimaInteracao` para frente e o card reacende sozinho.
 */
/**
 * A LEITURA E DE CADA MAQUINA (17/12/2026, decisao do Pablo)
 *
 * Primeiro desenho: carimbo no servidor, por login. Como a equipe
 * inteira entra como `adm` enquanto o bot esta em teste, bastava UMA
 * pessoa abrir a conversa para o aviso apagar na tela de todas - e o
 * verde sumiu do painel em vez de organizar a fila.
 *
 * Agora cada PC guarda a propria leitura no navegador. Duas pessoas
 * podem acompanhar a mesma fila sem apagar o aviso uma da outra, e a
 * lista nao depende de login proprio para funcionar.
 *
 * O preco, dito com todas as letras: e por NAVEGADOR, nao por pessoa.
 * Trocar de PC, usar aba anonima ou limpar o cache zera o historico e
 * tudo volta a aparecer como nao lido. Para uma fila que se renova no
 * mesmo dia isso e aceitavel; se um dia a leitura precisar seguir a
 * pessoa entre maquinas, o campo `lidaPor` continua chegando do
 * servidor e vira a fonte - por isso o carimbo remoto nao foi removido.
 */
const CHAVE_LIDAS = "yup:conversas-lidas";

function lidasDestaMaquina(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_LIDAS) || "{}");
  } catch {
    return {};
  }
}

function gravaLeituraLocal(sessaoId: string, quando: string | null): void {
  try {
    const mapa = lidasDestaMaquina();
    if (quando) mapa[sessaoId] = quando;
    else delete mapa[sessaoId];
    localStorage.setItem(CHAVE_LIDAS, JSON.stringify(mapa));
  } catch {
    // Navegador sem storage: o painel segue funcionando, so nao lembra.
  }
}

export function estaNaoLida(sessao: Sessao): boolean {
  const em = lidasDestaMaquina()[sessao.id];
  if (!em) return true;
  const visto = new Date(em).getTime();
  const ultima = new Date(sessao.ultimaInteracao).getTime();
  if (Number.isNaN(visto) || Number.isNaN(ultima)) return false;
  return ultima > visto;
}

/**
 * QUANTO TEMPO O CLIENTE ESTA ESPERANDO (17/12/2026, pedido do Pablo)
 *
 * Minutos desde a ultima fala do cliente sem resposta; -1 quando ja
 * responderam. E o relogio que ordena a fila.
 */
export function minutosEsperando(sessao: Sessao): number {
  if (!sessao.semResposta || !sessao.semRespostaDesde) return -1;
  const t = new Date(sessao.semRespostaDesde).getTime();
  if (!Number.isFinite(t)) return -1;
  return Math.max(0, Math.floor((Date.now() - t) / 60000));
}

/**
 * A Peper responde em segundos. Se passaram tres minutos e ninguem
 * respondeu, alguma coisa nao andou - e dai que vale acender o card.
 * Abaixo disso o vermelho so piscaria no fluxo normal dela.
 */
export const MINUTOS_PARA_ACENDER = 3;

/** O card pede uma pessoa: a Peper transferiu, ou ninguem respondeu. */
export function precisaDeGente(sessao: Sessao): boolean {
  return (
    Boolean(sessao.aguardandoAtendente) ||
    minutosEsperando(sessao) >= MINUTOS_PARA_ACENDER
  );
}

export const sessoesService = {
  async listar(filter?: SessaoFilter, setoresPermitidos?: string[]): Promise<Sessao[]> {
    try {
      const response = await whatsappApi.get("/human/sessoes", {
        params: filter,
      });
      
      let sessoesData: any[] = [];
      
      if (response.data && typeof response.data === 'object') {
        if (Array.isArray(response.data.sessoes)) {
          sessoesData = response.data.sessoes;
        } else if (Array.isArray(response.data)) {
          sessoesData = response.data;
        } else if (Array.isArray(response.data.data)) {
          sessoesData = response.data.data;
        } else {
          for (const key of Object.keys(response.data)) {
            if (Array.isArray(response.data[key])) {
              sessoesData = response.data[key];
              break;
            }
          }
        }
      }
      
      const adapted = adaptSessoes(sessoesData);
      
      // Adicionar setor responsável
      const comSetor = adapted.map(sessao => ({
        ...sessao,
        // O setor gravado na sessão (transferência manual feita por um
        // atendente) tem precedência. O mapeamento por estado do bot é só
        // o palpite inicial, pra sessão que nunca foi transferida.
        setorResponsavel: sessao.setorResponsavel || MAPEAMENTO_SETORES[sessao.estadoAtualOriginal || ''] || 'atendimento'
      }));
      
      // Conversas é só clientes 1:1 - grupo tem página própria (ver
      // listarGrupos) pra não poluir essa lista.
      const semGrupos = comSetor.filter(sessao => !sessao.isGroup);

      // Filtrar por setores permitidos (se houver)
      let filtradas = semGrupos;
      if (setoresPermitidos && setoresPermitidos.length > 0 && !setoresPermitidos.includes('*')) {
        filtradas = semGrupos.filter(sessao =>
          setoresPermitidos.includes(sessao.setorResponsavel || 'atendimento')
        );
        console.log(`🔍 Filtrando por setores: ${setoresPermitidos.join(', ')} -> ${filtradas.length} sessões`);
      }

      const sorted = ordenarSessoesPorPrioridade(filtradas);

      return sorted;
    } catch (error) {
      // Propaga de propósito. Devolvendo [] a tela mostrava "Nenhuma
      // conversa" com cara de normal quando na verdade o backend estava
      // fora - e o React Query nunca entrava em estado de erro, nunca
      // tentava de novo com backoff e o aviso nunca aparecia.
      console.error("❌ Erro ao listar sessões:", error);
      throw error;
    }
  },

  async listarGrupos(): Promise<Sessao[]> {
    try {
      const response = await whatsappApi.get("/human/sessoes");
      const sessoesData: any[] = Array.isArray(response.data?.sessoes) ? response.data.sessoes : [];
      const adapted = adaptSessoes(sessoesData).filter(sessao => sessao.isGroup);
      return adapted.sort((a, b) => new Date(b.ultimaInteracao).getTime() - new Date(a.ultimaInteracao).getTime());
    } catch (error) {
      console.error("❌ Erro ao listar grupos:", error);
      return [];
    }
  },

  async obter(id: string): Promise<Sessao | null> {
    try {
      const response = await whatsappApi.get(`/human/sessoes/${id}`);
      if (!response.data) return null;
      
      const adapted = adaptSessoes([response.data])[0];
      if (!adapted) return null;
      
      return {
        ...adapted,
        setorResponsavel: MAPEAMENTO_SETORES[adapted.estadoAtualOriginal || ''] || adapted.setorResponsavel || 'atendimento'
      };
    } catch (error) {
      console.error(`❌ Erro ao obter sessão ${id}:`, error);
      return null;
    }
  },

  async buscar(termo: string, setoresPermitidos?: string[]): Promise<Sessao[]> {
    try {
      const response = await whatsappApi.get("/human/sessoes", {
        params: { search: termo },
      });
      
      let sessoesData: any[] = [];
      
      if (response.data && typeof response.data === 'object') {
        if (Array.isArray(response.data.sessoes)) {
          sessoesData = response.data.sessoes;
        } else if (Array.isArray(response.data)) {
          sessoesData = response.data;
        } else if (Array.isArray(response.data.data)) {
          sessoesData = response.data.data;
        }
      }
      
      const adapted = adaptSessoes(sessoesData);
      const comSetor = adapted
        .filter(sessao => !sessao.isGroup)
        .map(sessao => ({
          ...sessao,
          setorResponsavel: MAPEAMENTO_SETORES[sessao.estadoAtualOriginal || ''] || sessao.setorResponsavel || 'atendimento'
        }));

      // Filtrar por setores permitidos
      let filtradas = comSetor;
      if (setoresPermitidos && setoresPermitidos.length > 0 && !setoresPermitidos.includes('*')) {
        filtradas = comSetor.filter(sessao =>
          setoresPermitidos.includes(sessao.setorResponsavel || 'atendimento')
        );
      }

      return ordenarSessoesPorPrioridade(filtradas);
    } catch (error) {
      console.error(`❌ Erro ao buscar sessões com termo "${termo}":`, error);
      return [];
    }
  },

  async cancelarAtendimento(sessaoId: string): Promise<boolean> {
    try {
      console.log(`🔄 Cancelando atendimento da sessão ${sessaoId}`);
      const response = await whatsappApi.post(`/human/sessoes/${sessaoId}/cancelar`, {});

      if (response.status === 200 || response.status === 201) {
        console.log(`✅ Atendimento cancelado com sucesso para ${sessaoId}`);
        return true;
      }
      return false;
    } catch (error) {
      console.error(`❌ Erro ao cancelar atendimento da sessão ${sessaoId}:`, error);
      throw error;
    }
  },

  // Encerra a conversa de vez (diferente de "cancelar", que só devolve o
  // controle pro bot). Endpoint já existia no backend, só não tinha botão
  // no painel pra chamar.
  /**
   * Manda um arquivo para o cliente pela conversa.
   *
   * Um POST multipart só: o backend sobe para a Meta, envia pelo
   * `media_id` e descarta o original. O painel não hospeda nada, e por
   * isso não existe URL pública de foto de cliente em lugar nenhum.
   *
   * Não definimos o Content-Type à mão de propósito — o navegador precisa
   * escrever o boundary do multipart, e um header fixo quebraria o upload.
   */
  async anexarArquivo(
    sessaoId: string,
    arquivo: File,
    legenda = '',
    atendenteNome = 'Atendente',
    atendentePerfil = '',
  ): Promise<{ sucesso: boolean; tipo?: string; nome?: string }> {
    const form = new FormData();
    form.append('arquivo', arquivo);
    form.append('legenda', legenda);
    form.append('atendente_nome', atendenteNome);
    form.append('atendente_perfil', atendentePerfil);

    const response = await whatsappApi.post(
      `/human/sessoes/${sessaoId}/anexar`,
      form,
    );
    return response.data;
  },

  /** Carimba (ou apaga) a leitura desta conversa para o login atual. */
  /**
   * Quem manda na cor e o registro LOCAL: ele e gravado primeiro e nao
   * depende da rede. O carimbo no servidor vai junto, de carona, para o
   * dia em que a leitura precisar seguir a pessoa entre maquinas - se
   * falhar, a tela desta maquina ja esta certa.
   */
  async marcarLida(sessaoId: string, lida = true): Promise<boolean> {
    gravaLeituraLocal(sessaoId, lida ? new Date().toISOString() : null);
    try {
      await whatsappApi.post(
        `/human/sessoes/${sessaoId}/lida`,
        {},
        { params: { quem: loginAtual(), lida } },
      );
    } catch (error) {
      console.warn(`Leitura de ${sessaoId} ficou so nesta maquina:`, error);
    }
    return true;
  },

  // ============================================
  // CHAMAR ATENDENTE NA MAO (17/12/2026)
  //
  // A Peper transfere quando ELA percebe que nao da conta. Quando nao
  // percebe - o cliente pede foto, pede atendente, e ela segue
  // respondendo - nao havia nada a fazer alem de responder por cima, e
  // responder por cima nao poe a conversa na fila nem acende nada.
  //
  // Este botao e o atalho: poe na fila, em vermelho, como se a propria
  // Peper tivesse pedido ajuda. Da para desfazer com "Deixar
  // atendimento" / devolver para a Peper.
  // ============================================
  async chamarAtendente(sessaoId: string, setor = ""): Promise<boolean> {
    const response = await whatsappApi.post(
      `/human/sessoes/${sessaoId}/chamar-atendente`,
      {},
      { params: setor ? { setor } : {} },
    );
    return response.status === 200 || response.status === 201;
  },

  async finalizarAtendimento(sessaoId: string): Promise<boolean> {
    try {
      const response = await whatsappApi.post(`/human/sessoes/${sessaoId}/finalizar`, {});
      return response.status === 200 || response.status === 201;
    } catch (error) {
      console.error(`❌ Erro ao finalizar atendimento da sessão ${sessaoId}:`, error);
      throw error;
    }
  },

  // Tira a conversa do atendimento humano e devolve para a Peper (IA).
  // Diferente de "cancelar" (o cliente desistiu) e de "finalizar" (encerra
  // a conversa): aqui a conversa continua, só muda quem atende. Sem isso,
  // uma sessão que entrou em atendimento humano ficava presa ali para
  // sempre - o bot calava e não voltava mais.
  async devolverAoBot(sessaoId: string): Promise<boolean> {
    try {
      const response = await whatsappApi.post(`/human/sessoes/${sessaoId}/devolver-ao-bot`, {});
      return response.data?.sucesso === true;
    } catch (error) {
      console.error(`❌ Erro ao devolver a sessão ${sessaoId} ao bot:`, error);
      throw error;
    }
  },

  async iniciarConversa(telefone: string, mensagem: string, atendenteNome?: string): Promise<{ sessaoId: string }> {
    const response = await whatsappApi.post("/human/sessoes/iniciar", {
      telefone,
      mensagem,
      atendente_nome: atendenteNome || "Atendente"
    });
    if (!response.data?.sucesso) {
      throw new Error("Falha ao iniciar conversa");
    }
    return { sessaoId: response.data.sessao_id };
  },

  async transferirSetor(sessaoId: string, setor: string): Promise<void> {
    const response = await whatsappApi.post(`/human/sessoes/${sessaoId}/transferir`, { setor });
    if (!response.data?.sucesso) {
      throw new Error("Falha ao transferir atendimento");
    }
  },

  podeCancelarAtendimento(sessao: Sessao): { pode: boolean; motivo: string } {
    if (sessao.aguardandoAtendente) {
      return {
        pode: false,
        motivo: "Cliente ainda aguardando atendimento. Responda antes de cancelar."
      };
    }

    const ultimaInteracao = new Date(sessao.ultimaInteracao);
    const agora = new Date();
    const diffMinutes = (agora.getTime() - ultimaInteracao.getTime()) / (1000 * 60);
    
    if (diffMinutes < 30) {
      return {
        pode: false,
        motivo: `Aguardar ${Math.ceil(30 - diffMinutes)} minutos para cancelar. Mínimo 30 minutos sem interação.`
      };
    }

    return {
      pode: true,
      motivo: "Cancelamento permitido"
    };
  }
};

function ordenarSessoesPorPrioridade(sessoes: Sessao[]): Sessao[] {
  return [...sessoes].sort((a, b) => {
    if (a.aguardandoAtendente && !b.aguardandoAtendente) return -1;
    if (!a.aguardandoAtendente && b.aguardandoAtendente) return 1;
    
    const estadoPrioridade = { aberta: 0, aguardando: 1, fechada: 2 };
    const priorA = estadoPrioridade[a.estado] ?? 2;
    const priorB = estadoPrioridade[b.estado] ?? 2;
    if (priorA !== priorB) return priorA - priorB;
    
    const dataA = new Date(a.createdAt || a.ultimaInteracao).getTime();
    const dataB = new Date(b.createdAt || b.ultimaInteracao).getTime();
    if (dataA !== dataB) return dataA - dataB;
    
    const ultimaA = new Date(a.ultimaInteracao).getTime();
    const ultimaB = new Date(b.ultimaInteracao).getTime();
    return ultimaA - ultimaB;
  });
}

export function getPrioridadeSessao(sessao: Sessao): 'alta' | 'media' | 'baixa' {
  if (sessao.aguardandoAtendente) return 'alta';
  if (sessao.estado === 'aberta') return 'media';
  return 'baixa';
}

export function getTempoEspera(sessao: Sessao): number {
  const inicio = new Date(sessao.createdAt || sessao.ultimaInteracao);
  const agora = new Date();
  return Math.floor((agora.getTime() - inicio.getTime()) / (1000 * 60));
}

export function getTempoUltimaInteracao(sessao: Sessao): number {
  const ultima = new Date(sessao.ultimaInteracao);
  const agora = new Date();
  return Math.floor((agora.getTime() - ultima.getTime()) / (1000 * 60));
}