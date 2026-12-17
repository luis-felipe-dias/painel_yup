import { useMemo, useState, type ReactNode } from "react";
import {
  Bot,
  Inbox,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  WifiOff,
  X,
} from "lucide-react";

import { Input } from "../../../components/ui/Input";
import { Button } from "../../../components/ui/Button";
import { SessaoCard } from "./SessaoCard";
import { Sessao } from "../../../types/sessoes.types";
import { useDebounce } from "../../../hooks/useDebounce";
import {
  sessoesService,
  minutosEsperando,
  precisaDeGente,
} from "../../../services/sessoes.service";
import { useQuery } from "@tanstack/react-query";
import { cn } from "../../../utils/cn";
import { ROTULO_PASTA, type Etiqueta, type Pasta } from "../../../types/inbox.types";
import * as inbox from "../../../services/inbox.service";

/**
 * A Caixa de Entrada, no padrão que a equipe já usa no Meta Business.
 *
 * O QUE MUDOU EM 27/11/2026 E POR QUÊ
 * A versão anterior tinha DOIS grupos de chips, um embaixo do outro
 * ("Todos / Sem atendente / Meus chats" e "Todas / Aguardando / Em
 * atendimento"), ambos com rolagem horizontal em tela de 926px. Seis chips
 * misturando dois eixos diferentes é mais difícil de ler que uma lista sem
 * filtro nenhum: a pessoa não sabe se está combinando ou trocando.
 *
 * Agora a estrutura é a do Meta, nessa ordem de cima para baixo:
 *   1. ABAS DE CANAL  — de onde a mensagem veio.
 *   2. BUSCA          — uma linha.
 *   3. PASTAS         — Entrada / Concluídos / Spam. É o eixo principal.
 *   4. FILTROS        — tudo o mais entra num painel que abre, não em chip
 *                       solto. Filtro que só é usado às vezes não merece
 *                       espaço permanente numa coluna de 320px.
 */

type FiltroAtribuicao = "todos" | "sem-dono" | "meus";
type FiltroStatus = "todas" | "aguardando" | "atendendo";
type FiltroModo = "todos" | "peper" | "manual";

/** Canais. Só o WhatsApp existe hoje; os outros entram nas fases 2 e 3. */
const CANAIS = [
  { id: "whatsapp", rotulo: "WhatsApp", pronto: true },
  { id: "instagram", rotulo: "Direct", pronto: false },
  { id: "coment_ig", rotulo: "Com. IG", pronto: false },
  { id: "coment_fb", rotulo: "Com. FB", pronto: false },
] as const;

const PASTAS: Pasta[] = ["entrada", "concluidos", "spam"];

interface SessaoListProps {
  sessoes: Sessao[];
  sessaoSelecionada: Sessao | null;
  onSelectSessao: (sessao: Sessao) => void;
  onRefetch: () => void;
  isLoading?: boolean;
  sessaoAtendenteMap?: Map<string, string>;
  onNovaConversa?: () => void;
  /** Nome do atendente logado — usado para o filtro "Minhas". */
  atendenteAtualNome?: string;
  /** Erro de carregamento — a lista vazia por falha não pode parecer calma. */
  erro?: boolean;
  /** Setores que este usuário pode ver. A busca TAMBÉM precisa respeitar. */
  setoresPermitidos?: string[];
}

function Chip({
  ativo,
  onClick,
  children,
  contador,
}: {
  ativo: boolean;
  onClick: () => void;
  children: ReactNode;
  contador?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors",
        ativo
          ? "bg-primary text-primary-foreground"
          : "bg-surface-muted text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
      {typeof contador === "number" && contador > 0 && (
        <span
          className={cn(
            "tnum rounded-full px-1.5 text-[10px] font-bold",
            ativo ? "bg-white/25" : "bg-background"
          )}
        >
          {contador}
        </span>
      )}
    </button>
  );
}

export function SessaoList({
  sessoes = [],
  sessaoSelecionada,
  onSelectSessao,
  onRefetch,
  isLoading = false,
  sessaoAtendenteMap,
  onNovaConversa,
  atendenteAtualNome,
  erro = false,
  setoresPermitidos,
}: SessaoListProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [canal, setCanal] = useState<string>("whatsapp");
  const [pasta, setPasta] = useState<Pasta>("entrada");
  const [atribuicao, setAtribuicao] = useState<FiltroAtribuicao>("todos");
  const [status, setStatus] = useState<FiltroStatus>("todas");
  const [modo, setModo] = useState<FiltroModo>("todos");
  const [abrirFiltros, setAbrirFiltros] = useState(false);
  const [etiquetaFiltro, setEtiquetaFiltro] = useState<string | null>(null);

  // UMA busca para a lista inteira. Resolver etiqueta dentro de cada card
  // faria uma chamada por linha.
  const { data: etiquetas = [] } = useQuery<Etiqueta[]>({
    queryKey: ["etiquetas", "lista"],
    queryFn: async () => (await inbox.listarEtiquetas()).etiquetas,
    staleTime: 5 * 60 * 1000,
  });

  const porId = useMemo(() => {
    const m = new Map<string, Etiqueta>();
    for (const e of etiquetas) m.set(e.id, e);
    return m;
  }, [etiquetas]);

  const etiquetasDe = (s: Sessao) =>
    (s.etiquetas || [])
      .map((id) => porId.get(id))
      .filter((e): e is Etiqueta => Boolean(e) && e!.status !== "recusada" && e!.status !== "arquivada");


  const debouncedSearch = useDebounce(searchTerm, 400);

  const { data: searchResults = [] } = useQuery({
    queryKey: ["sessoes", "search", debouncedSearch, setoresPermitidos],
    queryFn: () => sessoesService.buscar(debouncedSearch, setoresPermitidos),
    enabled: debouncedSearch.length > 0,
  });

  const baseBruta = debouncedSearch ? searchResults : sessoes;

  /**
   * UMA LINHA POR CLIENTE (17/12/2026, pedido do Pablo)
   *
   * O Luis apareceu em Concluidos, mandou mensagem, e continuou em
   * Concluidos. Nao era bug de pasta: o backend abre uma SESSAO NOVA
   * quando o cliente volta a escrever, e a antiga fica onde estava. O
   * painel mostrava as duas - a velha parada em Concluidos e a nova na
   * Entrada -, e a velha e a que chamava a atencao, porque e a que tem
   * historico.
   *
   * Dois clientes, o mesmo sintoma: a Noh tambem aparecia duas vezes,
   * ali por causa da corrida no webhook (ja corrigida no bot). Aqui a
   * regra e so de exibicao e cobre os dois casos: por cliente, fica a
   * conversa com a ultima interacao mais recente. As outras nao somem
   * do banco - continuam abriveis pela busca e pelo historico do
   * contato -, elas so param de ocupar linha na fila.
   *
   * Quem nao tem contato identificado (`contatoId` vazio) passa direto:
   * sem chave nao da para dizer que duas sao a mesma pessoa, e perder
   * uma conversa e pior que mostrar duas.
   */
  const base = useMemo(() => {
    const vencedora = new Map<string, Sessao>();
    const semChave: Sessao[] = [];
    for (const s of baseBruta) {
      const chave = s.contatoId || s.telefone;
      if (!chave) {
        semChave.push(s);
        continue;
      }
      const atual = vencedora.get(chave);
      const quando = new Date(s.ultimaInteracao).getTime();
      const quandoAtual = atual ? new Date(atual.ultimaInteracao).getTime() : -1;
      if (!atual || quando > quandoAtual) vencedora.set(chave, s);
    }
    return [...vencedora.values(), ...semChave];
  }, [baseBruta]);

  /** Dono: o campo novo do bot vence; o mapa antigo do painel é reserva. */
  const donoDe = (s: Sessao) => s.dono ?? sessaoAtendenteMap?.get(s.id) ?? null;

  /**
   * A PASTA QUE VALE, não a que está gravada (17/12/2026, Pablo).
   *
   * Duas coisas tiravam a Entrada do sério. A primeira: sessões
   * finalizadas continuavam aparecendo ali, porque o campo `pasta` só
   * passou a ser gravado depois que muita conversa já existia — a
   * Entrada virava um arquivo morto com "Finalizada" em metade das
   * linhas. A segunda: conversa cuja janela de 24h da Meta fechou não
   * aceita mais resposta livre. Ela pode estar "aberta" no banco e,
   * na prática, não há nada a fazer — ocupar a Entrada com ela é
   * oferecer trabalho que não existe.
   *
   * Então a pasta é DERIVADA na hora: acabou ou não dá mais para
   * responder, vai para Concluídos. Nada é apagado e nada depende de
   * migração no banco; o dia em que o backend gravar certo, isto aqui
   * continua dando o mesmo resultado.
   */
  const pastaDe = (s: Sessao): Pasta => {
    const gravada = (s.pasta ?? "entrada") as Pasta;
    if (gravada === "spam") return "spam";

    // O QUE CONTA É O STATUS DO BACKEND, NÃO O `estado` DERIVADO.
    //
    // Erro da primeira versão (17/12/2026): usei `s.estado === "fechada"`.
    // Mas o adaptador chama de "fechada" TODA sessão cujo status não é
    // "humano" nem "aguardando_atendente" — e isso inclui `ativa`, que é
    // justamente a conversa que a PEPER está atendendo agora. Resultado:
    // quem estava sendo atendido pelo bot, dentro da janela, sumia da
    // Entrada e ia parar em Concluídos. O contrário do que a fila
    // precisa mostrar.
    //
    // Encerrada é só o que o backend declara encerrado. Conversa viva
    // com a Peper fica na Entrada até acabar ou a janela fechar.
    const ENCERRADAS = ["finalizada", "encerrada", "fechada", "concluida"];
    const acabou = ENCERRADAS.includes((s.statusOriginal || "").toLowerCase());
    const janelaFechada = s.janela?.pode_texto_livre === false;
    return acabou || janelaFechada ? "concluidos" : gravada;
  };

  const daPasta = useMemo(
    () => base.filter((s) => pastaDe(s) === pasta),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, pasta]
  );

  /** Só as etiquetas que aparecem nesta pasta — filtro com opção vazia
   *  é ruído. */
  const emUso = useMemo(() => {
    const vistos = new Set<string>();
    for (const s of daPasta) for (const id of s.etiquetas || []) vistos.add(id);
    return etiquetas.filter((e) => vistos.has(e.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daPasta, etiquetas]);

  const contagens = useMemo(() => {
    const porPasta: Record<string, number> = { entrada: 0, concluidos: 0, spam: 0 };
    for (const s of base) porPasta[pastaDe(s)] = (porPasta[pastaDe(s)] || 0) + 1;
    return {
      pastas: porPasta,
      semDono: daPasta.filter((s) => !donoDe(s)).length,
      meus: atendenteAtualNome
        ? daPasta.filter((s) => donoDe(s) === atendenteAtualNome).length
        : 0,
      aguardando: daPasta.filter((s) => precisaDeGente(s)).length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, daPasta, sessaoAtendenteMap, atendenteAtualNome]);

  const visiveis = useMemo(() => {
    return daPasta.filter((s) => {
      const dono = donoDe(s);
      if (atribuicao === "sem-dono" && dono) return false;
      if (atribuicao === "meus" && dono !== atendenteAtualNome) return false;
      if (status === "aguardando" && !precisaDeGente(s)) return false;
      if (status === "atendendo" && (s.aguardandoAtendente || s.estado !== "aberta")) return false;
      if (modo !== "todos" && (s.atendimento ?? "manual") !== modo) return false;
      if (etiquetaFiltro && !(s.etiquetas || []).includes(etiquetaFiltro)) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daPasta, atribuicao, status, modo, etiquetaFiltro, sessaoAtendenteMap, atendenteAtualNome]);

  /**
   * ORDEM DA FILA (17/12/2026, decisão do Pablo)
   *
   * Dois blocos, nesta ordem:
   *   1. quem espera uma pessoa (card vermelho)
   *   2. quem a Peper está atendendo (cinza)
   *
   * Dentro de cada bloco, ORDEM DE CHEGADA: quem falou primeiro aparece
   * primeiro. É contraintuitivo para quem vem de aplicativo de mensagem,
   * onde o mais recente sobe — mas aqui a lista não é um chat, é uma
   * FILA. Numa fila, quem chegou às 9h20 é atendido antes de quem chegou
   * às 9h25, mesmo que o segundo tenha mandado mensagem agora. Ordenar
   * pelo mais recente faz exatamente o contrário: premia quem insiste e
   * esquece quem espera calado.
   *
   * O relógio de cada conversa é o INÍCIO dela (`aguardandoDesde` quando
   * existe — o instante em que o cliente pediu gente — e `createdAt` nos
   * demais), nunca a última mensagem.
   */
  const ordenadas = useMemo(() => {
    const inicio = (s: Sessao) => {
      const quando = s.aguardandoAtendente && s.aguardandoDesde
        ? s.aguardandoDesde
        : s.createdAt;
      const t = new Date(quando).getTime();
      return Number.isFinite(t) ? t : 0;
    };
    // QUEM ESPERA HA MAIS TEMPO VEM PRIMEIRO (17/12/2026, Pablo)
    //
    // O criterio de bloco era `aguardandoAtendente`, que so e ligado
    // quando a PEPER transfere. Cliente que escreveu e ficou sem
    // resposta nenhuma caia no bloco de baixo e sumia na lista.
    //
    // Agora o primeiro bloco e "precisa de gente" - transferida OU sem
    // resposta ha mais de tres minutos -, e dentro dele a ordem e o
    // tempo de espera REAL, do mais antigo para o mais novo. Quem espera
    // ha cinco horas encosta no topo, mesmo sem ter sido transferido.
    //
    // O segundo bloco continua em ordem de chegada: numa fila, quem
    // chegou primeiro e atendido primeiro.
    return [...visiveis].sort((a, b) => {
      const chamaA = precisaDeGente(a) ? 0 : 1;
      const chamaB = precisaDeGente(b) ? 0 : 1;
      if (chamaA !== chamaB) return chamaA - chamaB;
      if (chamaA === 0) {
        // Ambas pedem alguem: desempata quem esta esperando ha mais
        // tempo. -1 (ja respondida, mas transferida) fica por ultimo.
        const ma = minutosEsperando(a);
        const mb = minutosEsperando(b);
        if (ma !== mb) return mb - ma;
      }
      return inicio(a) - inicio(b);
    });
  }, [visiveis]);

  const filtrosAtivos =
    (atribuicao !== "todos" ? 1 : 0) +
    (status !== "todas" ? 1 : 0) +
    (modo !== "todos" ? 1 : 0) +
    (etiquetaFiltro ? 1 : 0);

  const limpar = () => {
    setAtribuicao("todos");
    setStatus("todas");
    setModo("todos");
    setEtiquetaFiltro(null);
  };

  const atualizar = async () => {
    setIsRefreshing(true);
    await onRefetch();
    setTimeout(() => setIsRefreshing(false), 300);
  };

  return (
    <div className="flex h-full flex-col bg-surface/60">
      {/* ---------- 1. canais */}
      <div className="rolagem-limpa flex shrink-0 gap-1 overflow-x-auto border-b border-border px-2 pt-2">
        {CANAIS.map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={!c.pronto}
            onClick={() => c.pronto && setCanal(c.id)}
            title={c.pronto ? undefined : "Entra numa próxima fase"}
            className={cn(
              // px-2 e 12px cabem nos 320px da coluna sem rolagem. Aba
              // que rola de lado e aba que ninguem descobre.
              "relative shrink-0 px-2 pb-2 pt-1 text-[12px] font-semibold transition-colors",
              !c.pronto && "cursor-not-allowed opacity-35",
              c.pronto && canal === c.id
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {c.rotulo}
            {canal === c.id && c.pronto && (
              <span className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-t bg-primary" />
            )}
          </button>
        ))}
      </div>

      {/* ---------- 2. busca */}
      <div className="flex shrink-0 items-center gap-1.5 px-3 pt-2.5">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nome ou telefone"
            className="pl-8"
          />
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Atualizar" onClick={atualizar}>
          <RefreshCw className={cn("h-4 w-4", isRefreshing && "animate-spin")} />
        </Button>
        {onNovaConversa && (
          <Button variant="ghost" size="icon-sm" aria-label="Nova conversa" onClick={onNovaConversa}>
            <MessageSquarePlus className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* ---------- 3. pastas + botão de filtros */}
      <div className="flex shrink-0 items-center gap-1.5 px-3 py-2">
        {PASTAS.map((p) => (
          <Chip key={p} ativo={pasta === p} onClick={() => setPasta(p)} contador={contagens.pastas[p]}>
            {ROTULO_PASTA[p]}
          </Chip>
        ))}
        <button
          type="button"
          onClick={() => setAbrirFiltros((v) => !v)}
          aria-label="Filtros"
          className={cn(
            "foco-anel ml-auto inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[12px] font-medium transition-colors",
            filtrosAtivos
              ? "bg-accent text-white"
              : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {filtrosAtivos > 0 && <span className="tnum">{filtrosAtivos}</span>}
        </button>
      </div>

      {/* ---------- 4. filtros, só quando pedidos */}
      {abrirFiltros && (
        <div className="shrink-0 space-y-2.5 border-y border-border bg-background/40 px-3 py-3">
          <div>
            <p className="mb-1 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
              Responsável
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Chip ativo={atribuicao === "todos"} onClick={() => setAtribuicao("todos")}>
                Todas
              </Chip>
              <Chip
                ativo={atribuicao === "sem-dono"}
                onClick={() => setAtribuicao("sem-dono")}
                contador={contagens.semDono}
              >
                Sem dono
              </Chip>
              <Chip
                ativo={atribuicao === "meus"}
                onClick={() => setAtribuicao("meus")}
                contador={contagens.meus}
              >
                Minhas
              </Chip>
            </div>
          </div>

          <div>
            <p className="mb-1 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
              Situação
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Chip ativo={status === "todas"} onClick={() => setStatus("todas")}>
                Todas
              </Chip>
              <Chip
                ativo={status === "aguardando"}
                onClick={() => setStatus("aguardando")}
                contador={contagens.aguardando}
              >
                Aguardando
              </Chip>
              <Chip ativo={status === "atendendo"} onClick={() => setStatus("atendendo")}>
                Em atendimento
              </Chip>
            </div>
          </div>

          <div>
            <p className="mb-1 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
              Quem responde
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Chip ativo={modo === "todos"} onClick={() => setModo("todos")}>
                Todos
              </Chip>
              <Chip ativo={modo === "peper"} onClick={() => setModo("peper")}>
                <Bot className="h-3 w-3" />
                Peper
              </Chip>
              <Chip ativo={modo === "manual"} onClick={() => setModo("manual")}>
                Manual
              </Chip>
            </div>
          </div>

          {emUso.length > 0 && (
            <div>
              <p className="mb-1 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
                Etiqueta
              </p>
              <div className="flex flex-wrap gap-1.5">
                <Chip ativo={!etiquetaFiltro} onClick={() => setEtiquetaFiltro(null)}>
                  Todas
                </Chip>
                {emUso.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => setEtiquetaFiltro(etiquetaFiltro === e.id ? null : e.id)}
                    style={
                      etiquetaFiltro === e.id
                        ? { background: e.hex, borderColor: e.hex, color: "#fff" }
                        : { borderColor: e.hex, color: e.hex }
                    }
                    className="shrink-0 rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors"
                  >
                    {e.nome}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-0.5">
            {filtrosAtivos > 0 && (
              <Button variant="ghost" size="sm" onClick={limpar}>
                <X className="mr-1 h-3.5 w-3.5" />
                Limpar
              </Button>
            )}
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setAbrirFiltros(false)}>
              Fechar
            </Button>
          </div>
        </div>
      )}

      {/* ---------- contagem */}
      <div className="shrink-0 px-3 pb-1.5 text-[11.5px] text-muted-foreground">
        {visiveis.length} {visiveis.length === 1 ? "conversa" : "conversas"}
        {filtrosAtivos > 0 && <span className="opacity-60"> de {daPasta.length}</span>}
      </div>

      {/* ---------- lista */}
      <div className="scrollbar-custom min-h-0 flex-1 overflow-y-auto">
        {erro ? (
          <div className="flex flex-col items-center justify-center p-8 text-center">
            <WifiOff className="mb-3 h-8 w-8 text-destructive opacity-70" />
            <p className="text-[13.5px] font-semibold text-foreground">Não consegui carregar</p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              A lista está vazia por falha de conexão, não por falta de conversa.
            </p>
            <Button variant="outline" size="sm" className="mt-3" onClick={atualizar}>
              Tentar de novo
            </Button>
          </div>
        ) : isLoading ? (
          <div className="flex items-center justify-center gap-2 p-8 text-[13px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Carregando…
          </div>
        ) : visiveis.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center">
            <Inbox className="mb-3 h-8 w-8 text-muted-foreground opacity-40" />
            <p className="text-[13.5px] font-semibold text-foreground">
              {filtrosAtivos > 0 ? "Nada neste filtro" : `Nada em ${ROTULO_PASTA[pasta]}`}
            </p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              {filtrosAtivos > 0 ? "Tente limpar os filtros." : "Aguarde novas interações."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {ordenadas.map((s) => (
              <SessaoCard
                key={s.id}
                sessao={{ ...s, dono: donoDe(s) }}
                etiquetas={etiquetasDe(s)}
                isActive={sessaoSelecionada?.id === s.id}
                // O dono resolvido vai junto na selecao. Mandar o objeto
                // cru fazia a barra da conversa dizer "Sem dono" e
                // oferecer "Pegar" numa conversa que ja era de alguem -
                // exatamente o atropelo que a atribuicao existe para
                // evitar.
                onClick={() => onSelectSessao({ ...s, dono: donoDe(s) })}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
