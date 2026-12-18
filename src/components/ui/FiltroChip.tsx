import * as React from "react";
import { Check, ChevronDown, Search } from "lucide-react";

import { cn } from "../../utils/cn";
import { Popover, PopoverTrigger, PopoverContent } from "./Popover";

/**
 * OS FILTROS DAS LISTAS, TODOS COM A MESMA CARA.
 *
 * Por que isto existe (18/12/2026): a tela de Estoque tinha três
 * desenhos de filtro ao mesmo tempo — pílulas que CICLAVAM a cada clique
 * (sem mostrar as opções antes de escolher), pílulas que ligavam e
 * desligavam, e, por último, um <select> nativo.
 *
 * O <select> foi o pior dos três: o navegador desenha a lista dele com o
 * estilo do SISTEMA, não com o da página. No tema escuro a caixa abria
 * branca, piscando no meio de um painel escuro. Não há CSS que conserte
 * isso — a lista de um <select> não aceita a cor da página. A única
 * saída é não usar <select>.
 *
 * Aqui a lista é um Popover comum, desenhado com as cores do tema, e as
 * opções aparecem ANTES de escolher: ciclar por clique obrigava a passar
 * por três opções erradas para chegar na quarta, e em listas longas,
 * como categoria, isso é inviável.
 *
 * Dois componentes, uma aparência só:
 *   FiltroMenu   -> escolher um valor entre vários
 *   FiltroToggle -> liga/desliga
 */

export interface OpcaoFiltro {
  valor: string;
  nome: string;
  /** Quantos itens caem nesta opção. Aparece à direita, discreto. */
  total?: number;
  icone?: React.ReactNode;
}

/** A pílula em si. Ativa é sempre a MESMA cor, de propósito: cor
 *  diferente por filtro parecia significar alguma coisa e não
 *  significava nada. */
const baseChip =
  "foco-anel inline-flex h-8 max-w-[12rem] shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors md:text-xs";
const chipInativo =
  "border-transparent bg-surface-muted text-muted-foreground hover:text-foreground";
const chipAtivo = "border-primary bg-primary/12 text-foreground";

interface MenuProps {
  /** Palavra fixa à esquerda ("Depósito", "Ordem"). Some quando há
   *  escolha, porque o próprio valor já diz do que se trata. */
  rotulo: string;
  valor: string;
  opcoes: OpcaoFiltro[];
  onEscolher: (valor: string) => void;
  /** Texto completo do estado "sem escolha", usado no chip e na
   *  primeira opção do menu. Sem ele, vira `<rotulo>: todos`. */
  rotuloNeutro?: string;
  /** Valor que representa "sem escolha". */
  valorNeutro?: string;
  icone?: React.ReactNode;
  title?: string;
  className?: string;
}

export function FiltroMenu({
  rotulo,
  valor,
  opcoes,
  onEscolher,
  rotuloNeutro,
  valorNeutro = "todas",
  icone,
  title,
  className,
}: MenuProps) {
  const [aberto, setAberto] = React.useState(false);
  const [busca, setBusca] = React.useState("");

  // Busca só quando a lista é grande o bastante para valer o campo.
  // Numa lista de quatro, o campo é estorvo; numa de duzentas, sem ele
  // a lista é inútil.
  const comBusca = opcoes.length > 12;

  const visiveis = React.useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return opcoes;
    return opcoes.filter((o) => o.nome.toLowerCase().includes(q));
  }, [opcoes, busca]);

  const escolhida = opcoes.find((o) => o.valor === valor);
  const ativo = valor !== valorNeutro;

  const escolher = (v: string) => {
    onEscolher(v);
    setAberto(false);
    setBusca("");
  };

  return (
    <Popover
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (!v) setBusca("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          title={title || rotulo}
          className={cn(baseChip, ativo ? chipAtivo : chipInativo, className)}
        >
          {icone}
          {/* Sem escolha, o chip diz do que ele trata ("Depósito: todos").
              Com escolha, diz só o valor: repetir o nome do filtro ao
              lado da resposta rouba largura e não informa nada. */}
          <span className="truncate">
            {ativo ? escolhida?.nome ?? valor : rotuloNeutro || `${rotulo}: todos`}
          </span>
          <ChevronDown className="h-3 w-3 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-60 p-1">
        {comBusca && (
          <div className="relative mb-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Filtrar..."
              className="foco-anel h-8 w-full rounded-md border border-border bg-surface pl-7 pr-2 text-xs text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
        )}

        <div className="max-h-64 overflow-y-auto">
          <button
            type="button"
            onClick={() => escolher(valorNeutro)}
            className={cn(
              "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-surface-muted",
              !ativo ? "text-foreground" : "text-muted-foreground"
            )}
          >
            <Check className={cn("h-3.5 w-3.5 shrink-0", ativo && "opacity-0")} />
            <span className="truncate">{rotuloNeutro || `${rotulo}: todos`}</span>
          </button>

          {visiveis.map((o) => (
            <button
              key={o.valor}
              type="button"
              onClick={() => escolher(o.valor)}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-surface-muted",
                o.valor === valor ? "text-foreground" : "text-muted-foreground"
              )}
            >
              <Check className={cn("h-3.5 w-3.5 shrink-0", o.valor !== valor && "opacity-0")} />
              {o.icone}
              <span className="min-w-0 flex-1 truncate">{o.nome}</span>
              {typeof o.total === "number" && (
                <span className="tnum shrink-0 text-[11px] text-muted-foreground">{o.total}</span>
              )}
            </button>
          ))}

          {visiveis.length === 0 && (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">
              Nada com esse nome.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface ToggleProps {
  rotulo: string;
  ativo: boolean;
  onAlternar: () => void;
  icone?: React.ReactNode;
  title?: string;
}

export function FiltroToggle({ rotulo, ativo, onAlternar, icone, title }: ToggleProps) {
  return (
    <button
      type="button"
      onClick={onAlternar}
      aria-pressed={ativo}
      title={title || rotulo}
      className={cn(baseChip, ativo ? chipAtivo : chipInativo)}
    >
      {icone}
      <span className="truncate">{rotulo}</span>
      {ativo && <Check className="h-3 w-3 shrink-0" />}
    </button>
  );
}
