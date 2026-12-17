import { Sessao } from "../../../types/sessoes.types";
import {
  getTempoEspera,
  estaNaoLida,
  precisaDeGente,
  minutosEsperando,
} from "../../../services/sessoes.service";
import { cn } from "../../../utils/cn";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Phone, AlertCircle, CheckCircle, XCircle, User, Users, Bot } from "lucide-react";

interface SessaoCardProps {
  sessao: Sessao;
  /** Etiquetas do contato, ja resolvidas (id -> nome/cor) pela lista.
   *  Vem de fora porque resolver dentro do card faria uma busca por
   *  linha; a lista busca uma vez e distribui. */
  etiquetas?: { id: string; nome: string; hex: string; status: string }[];
  isActive: boolean;
  onClick: () => void;
  atendenteNome?: string;
}

export function SessaoCard({ sessao, isActive, onClick, atendenteNome, etiquetas = [] }: SessaoCardProps) {
  // Dois relógios com significados diferentes, lado a lado:
  // - Badge (canto direito): tempo desde que a SESSÃO foi aberta
  //   (aguardandoDesde quando está aguardando atendente - é quando o
  //   cliente solicitou o atendimento; senão createdAt, quando a sessão
  //   começou).
  // - "há cerca de X" (texto ao lado): tempo desde a ÚLTIMA MENSAGEM,
  //   de qualquer um dos lados (ultimaInteracao).
  const tempoEspera = sessao.aguardandoAtendente && sessao.aguardandoDesde
    ? Math.max(0, Math.floor((Date.now() - new Date(sessao.aguardandoDesde).getTime()) / 60000))
    : getTempoEspera(sessao);

  // O RÓTULO SEGUE O STATUS DO BACKEND (17/12/2026)
  //
  // `sessao.estado` vem do adaptador, que chama de "fechada" tudo que
  // não é atendimento humano — inclusive `ativa`, a conversa que a Peper
  // está tocando agora. Com isso o card escrevia "Finalizada" numa
  // conversa viva. Quem decide se acabou é o backend, e só ele.
  const ENCERRADAS = ["finalizada", "encerrada", "fechada", "concluida"];
  const encerrada = ENCERRADAS.includes((sessao.statusOriginal || "").toLowerCase());

  const estado: "aguardando" | "atendendo" | "finalizada" = sessao.aguardandoAtendente
    ? "aguardando"
    : encerrada
      ? "finalizada"
      : "atendendo";

  // Paleta da marca aplicada por FUNÇÃO, não por cor solta:
  // Chama da Imaginação = quem está esperando · Folha de Aventuras = quem
  // já está sendo atendido · Bruma = encerrado.
  // JANELA DE 24h FECHADA — o card esfria (08/12/2026)
  //
  // Decisão do Pablo: conversa que já não aceita resposta não pode
  // disputar atenção com quem está esperando agora. Ela continua na
  // lista — some nada, nem muda de lugar —, mas em tom apagado, para o
  // olho bater primeiro no que ainda dá para resolver.
  //
  // Não é o mesmo que "finalizada": uma conversa pode estar aberta e com
  // a janela fechada (o cliente sumiu por mais de um dia), e é esse o
  // caso que mais enganava — card aceso, e nada a fazer sem modelo.
  const janelaFechada = sessao.janela?.pode_texto_livre === false;

  const skin = {
    aguardando: {
      bar: "before:bg-aguardando",
      bg: "bg-aguardando/[0.06] hover:bg-aguardando/[0.12]",
      avatar: "bg-aguardando text-white",
      ink: "text-aguardando-ink",
      badge: "bg-aguardando text-white",
      Icone: AlertCircle,
    },
    atendendo: {
      bar: "before:bg-atendendo",
      bg: "bg-atendendo/[0.07] hover:bg-atendendo/[0.14]",
      avatar: "bg-atendendo text-white",
      ink: "text-atendendo-ink",
      badge: "bg-atendendo-ink text-white",
      Icone: CheckCircle,
    },
    finalizada: {
      bar: "before:bg-finalizada",
      bg: "hover:bg-surface-muted",
      avatar: "bg-finalizada text-white",
      ink: "text-finalizada-ink",
      badge: "bg-finalizada text-white",
      Icone: XCircle,
    },
  }[estado];

  // COR DIZ UMA COISA SÓ: "PRECISA DE MIM?" (17/12/2026, decisão do Pablo)
  //
  // Antes eram três cores — vermelho esperando, verde em atendimento,
  // cinza encerrada. Na fila cheia isso vira enfeite: o atendente bate o
  // olho e vê um varal colorido, sem saber onde agir. Agora só existe
  // uma pergunta: alguém está esperando uma pessoa?
  //
  //   vermelho = sim, e ninguém pegou ainda
  //   cinza    = não (a Peper está cuidando, ou já acabou)
  //
  // O rótulo continua dizendo o estado por extenso ("Em atendimento",
  // "Finalizada"), então nada de informação se perde — ela só sai da
  // camada que serve para varrer a lista em um segundo.
  // TRES NIVEIS, NESTA ORDEM (17/12/2026, desenho fechado com o Pablo)
  //
  //   vermelho = alguem esta esperando uma PESSOA, e ninguem pegou
  //   verde    = tem coisa nova aqui que ninguem abriu ainda
  //   cinza    = ja foi visto (ou a Peper esta dando conta sozinha)
  //
  // O verde e o mesmo "atendendo" que saiu de cena quando a cor passou a
  // responder so "precisa de mim?". Ele volta com outro significado, e
  // agora util: nao disputa com o vermelho, fica abaixo dele.
  //
  // O que reacende o verde nao e uma rotina, e a conta em `estaNaoLida`:
  // mensagem nova (do cliente ou da Peper) empurra `ultimaInteracao`
  // para frente do carimbo de leitura.
  const naoLida = estaNaoLida(sessao);

  // "EM ATENDIMENTO" ERA MENTIRA METADE DAS VEZES (17/12/2026, Pablo)
  //
  // O rotulo saia igual para a conversa que a Peper estava tocando
  // sozinha e para a que a Marcela estava respondendo. Olhando a fila,
  // nao dava para saber onde havia gente trabalhando.
  //
  // `statusOriginal === "ativa"` e exatamente "ainda no fluxo do bot".
  // A excecao e a sessao que o ATENDENTE abriu: ela fica "ativa" de
  // proposito (ver human.py), mas tem gente dentro.
  const peperSozinha =
    estado === "atendendo" &&
    (sessao.statusOriginal || "").toLowerCase() === "ativa" &&
    !sessao.iniciadaPorAtendente;

  const skinNova = {
    bar: "before:bg-atendendo",
    bg: "bg-atendendo/[0.07] hover:bg-atendendo/[0.14]",
    avatar: "bg-atendendo text-white",
    ink: "text-atendendo-ink",
    badge: "bg-atendendo-ink text-white",
    Icone: skin.Icone,
  };

  // O VERMELHO DEIXA DE DEPENDER SO DA TRANSFERENCIA (17/12/2026)
  //
  // Medido hoje: 9 conversas com o cliente falando por ultimo, e so 5
  // com `aguardandoAtendente`. As outras quatro ficavam cinza, no meio
  // da lista - uma delas esperava desde as 13h34. O card nao mentia por
  // pouco: ele simplesmente nao sabia, porque so olhava a bandeira que a
  // Peper levanta ao transferir.
  const chamando = precisaDeGente(sessao);

  // A COR DE "PRECISA DE GENTE" E SEMPRE O VERMELHO (17/12/2026)
  //
  // Erro da primeira versao: `chamando` decidia SE o card acende, mas
  // QUAL cor continuava saindo de `skin`, que e escolhida por `estado` -
  // e `estado` so vira "aguardando" quando `aguardandoAtendente` e true.
  //
  // A Luara caiu exatamente nessa fresta: sem resposta desde as 12h37,
  // mais de oito horas, `aguardandoAtendente` false porque a Peper nunca
  // transferiu. O card subia para o topo da fila e aparecia VERDE, a cor
  // de "a Peper esta dando conta". Ia para o lugar certo vestido de
  // errado.
  //
  // Agora quem pede uma pessoa veste vermelho, tenha sido transferido ou
  // nao. O verde fica so com o que ele sempre quis dizer: tem mensagem
  // nova que ninguem abriu, e a Peper esta cuidando.
  const skinChamando = {
    bar: "before:bg-aguardando",
    bg: "bg-aguardando/[0.06] hover:bg-aguardando/[0.12]",
    avatar: "bg-aguardando text-white",
    ink: "text-aguardando-ink",
    badge: "bg-aguardando text-white",
    Icone: AlertCircle,
  };

  const skinUsada = chamando ? skinChamando : naoLida ? skinNova : {
    bar: "before:bg-finalizada",
    bg: "hover:bg-surface-muted",
    avatar: "bg-finalizada text-white",
    ink: "text-finalizada-ink",
    badge: "bg-finalizada text-white",
    Icone: skin.Icone,
  };

  const StatusIcone = peperSozinha ? Bot : skinUsada.Icone;

  const esperando = minutosEsperando(sessao);

  const rotuloStatus =
    estado === "aguardando" ? "Aguardando atendente"
      : chamando ? "Sem resposta"
      : estado === "finalizada" ? "Finalizada"
        : peperSozinha ? "Peper atendendo"
          : atendenteNome ? `Com ${atendenteNome}`
            : "Em atendimento";

  const getTempoEsperaLabel = () => {
    if (tempoEspera < 1) return "Agora";
    if (tempoEspera < 60) return `${tempoEspera}m`;
    const horas = Math.floor(tempoEspera / 60);
    return `${horas}h ${tempoEspera % 60}m`;
  };

  const getUltimaInteracao = () => {
    try {
      return formatDistanceToNow(new Date(sessao.ultimaInteracao), {
        addSuffix: true,
        locale: ptBR,
      });
    } catch {
      return "há pouco";
    }
  };

  const naoLidas = sessao.naoLidas ?? 0;

  return (
    <button
      onClick={onClick}
      type="button"
      className={cn(
        // A barra de status virou pseudo-elemento: a borda esquerda sumia
        // quando o card ficava selecionado, porque a cor de seleção
        // sobrescrevia a borda. Assim a faixa fica sempre visível.
        "relative w-full text-left px-4 py-3 transition-colors duration-200",
        "before:absolute before:left-0 before:top-0 before:bottom-0 before:w-[3px] before:content-['']",
        skinUsada.bar,
        skinUsada.bg,
        // `opacity` no card inteiro, e não cor por cor: mantém a leitura
        // de estado (quem espera continua vermelho) só que recuada.
        janelaFechada && !isActive && "opacity-55 saturate-50",
        isActive && "bg-accent-soft hover:bg-accent-soft ring-1 ring-inset ring-accent/40"
      )}
    >
      <div className="flex items-start gap-3">
        <div className="relative shrink-0">
          <div
            className={cn(
              "w-11 h-11 rounded-full flex items-center justify-center font-semibold text-base",
              skinUsada.avatar
            )}
          >
            {/* Foto quando existe; inicial quando nao. Quem conversa pela
                API oficial da Meta nunca tem foto - de la vem so nome e
                wa_id - entao a inicial e o estado normal, nao uma falha.
                `onError` cobre o link vencido: a Z-API derruba a URL em
                48h e imagem quebrada e pior que inicial. */}
            {sessao.isGroup ? (
              <Users className="w-5 h-5" />
            ) : sessao.fotoUrl ? (
              <img
                src={sessao.fotoUrl}
                alt=""
                loading="lazy"
                onError={(ev) => {
                  (ev.currentTarget as HTMLImageElement).style.display = "none";
                }}
                className="w-full h-full object-cover"
              />
            ) : (
              sessao.nome.charAt(0).toUpperCase()
            )}
          </div>

          {/* Contador de não lidas, no padrão que todo mundo já conhece de
              aplicativo de mensagem. Só aparece quando o backend manda o
              campo (ver /human/sessoes/abertas). */}
          {naoLidas > 0 && (
            <span className="tnum absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-white text-[10px] font-bold flex items-center justify-center border-2 border-surface">
              {naoLidas > 99 ? "99+" : naoLidas}
            </span>
          )}

          {naoLidas === 0 && estado === "aguardando" && (
            <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-aguardando animate-pulse border-2 border-surface" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          {/* Linha 1 — nome + relógios */}
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                "font-semibold text-[15px] truncate flex items-center gap-1.5",
                estado === "finalizada" ? "text-muted-foreground" : "text-foreground"
              )}
            >
              {/* QUEM RESPONDE ESTE CONTATO.
                  A proposta original era uma faixa na borda esquerda, mas
                  aquele lugar ja e do STATUS da conversa (aguardando /
                  aberta / finalizada), que e informacao mais urgente para
                  quem atende. Duas faixas no mesmo lugar nao se leem.
                  Entao o modo vira um sinal pequeno ao lado do nome.

                  So o contato da Peper e marcado: hoje ele e a minoria.
                  A cor marca a excecao, nao o robo - quando a maioria
                  virar Peper, o destaque troca de lado. */}
              {sessao.atendimento === "peper" && (
                <Bot
                  className="w-3.5 h-3.5 shrink-0 text-brincadeira"
                  aria-label="A Peper responde este contato"
                />
              )}
              <span className="truncate">{sessao.nome}</span>
            </span>

            <div className="flex items-center gap-2 shrink-0">
              {sessao.dono && (
                <span
                  title={`Conversa de ${sessao.dono}`}
                  className="max-w-[72px] truncate rounded-full bg-surface-muted px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground"
                >
                  {sessao.dono}
                </span>
              )}
              <span className="text-[12px] text-muted-foreground">{getUltimaInteracao()}</span>
              {/* O relogio de espera so vira ALERTA quando ha o que alertar.
                  Antes isto era uma pilula vermelha cheia em TODA conversa
                  aguardando, inclusive uma parada ha 14 dias: "334h 38m" em
                  vermelho forte, do lado de "Aguardando atendente" tambem em
                  vermelho, no mesmo card. Duas vezes a mesma informacao, no
                  tom mais alto que a tela tem. Quando tudo grita, nada e
                  urgente.

                  Agora sao tres faixas: ate 30 min, so texto; de 30 min a
                  24 h, fundo colorido (e o que da para resolver hoje);
                  acima de 24 h o numero some, porque o "ha 14 dias" ao
                  lado ja diz tudo e "334h 38m" nao e acionavel - conversa
                  parada ha duas semanas e abandono, nao urgencia. */}
              {tempoEspera < 1440 && (
                <span
                  className={cn(
                    "tnum rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    estado === "aguardando" && tempoEspera >= 30
                      ? skinUsada.badge
                      : "text-muted-foreground"
                  )}
                  title="Tempo desde que o cliente entrou na fila"
                >
                  {getTempoEsperaLabel()}
                </span>
              )}
            </div>
          </div>

          {/* Linha 2 — telefone */}
          <div className="flex items-center gap-1 text-[12.5px] text-muted-foreground truncate mt-0.5">
            <Phone className="w-3 h-3 shrink-0" />
            <span className="truncate">{sessao.telefone}</span>
          </div>

          {/* Linha 2b — ETIQUETAS do contato.
              O Pablo pediu: a etiqueta tem que aparecer na lista, nao so
              dentro da ficha. E o que permite bater o olho e saber que
              aquele e um orcamento, uma troca ou um curriculo sem abrir. */}
          {etiquetas.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {etiquetas.slice(0, 3).map((e) => (
                <span
                  key={e.id}
                  style={{ borderColor: e.hex, color: e.hex }}
                  className={cn(
                    "inline-flex items-center rounded-full border px-1.5 py-[1px] text-[10.5px] font-medium leading-tight",
                    e.status === "sugerida" && "border-dashed"
                  )}
                >
                  {e.nome}
                </span>
              ))}
              {etiquetas.length > 3 && (
                <span className="text-[10.5px] text-muted-foreground">
                  +{etiquetas.length - 3}
                </span>
              )}
            </div>
          )}

          {/* Linha 3 — status, setor, atendente, marcadores */}
          <div className="flex items-center flex-wrap gap-x-2 gap-y-1 mt-1.5">
            <span className={cn("flex items-center gap-1.5 text-[12.5px] font-medium", skinUsada.ink)}>
              <StatusIcone className="w-3.5 h-3.5" />
              {rotuloStatus}
            </span>

            {/* SETOR nao e etiqueta. Antes os dois usavam o mesmo chip
                cinza com icone de etiqueta, entao "atendimento" (o setor)
                parecia um rotulo que alguem colou no cliente. Agora o
                setor e texto simples; etiqueta e chip colorido. */}
            {sessao.setorResponsavel && (
              <span className="text-[12px] text-muted-foreground">
                {sessao.setorResponsavel}
              </span>
            )}

            {atendenteNome && !rotuloStatus.startsWith("Com ") && (
              <span className="flex items-center gap-1 text-[12px] text-accent-foreground bg-accent-soft px-2 py-0.5 rounded-full">
                <User className="w-3 h-3" />
                {atendenteNome}
              </span>
            )}

            {sessao.isGroup && (
              <span className="text-[11px] font-medium text-foreground/70 bg-secondary px-2 py-0.5 rounded-full">
                Grupo
              </span>
            )}

            {sessao.status === "digitando" && (
              <span className="flex items-center gap-1 text-[12px] font-medium text-accent-foreground bg-accent-soft px-2 py-0.5 rounded-full">
                <span className="animate-pulse">•••</span>
                Digitando
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
