import { useEffect, useState } from "react";
import { Archive, BellRing, Check, Hand, Loader2, LogOut, Mail, UserCheck, UserX } from "lucide-react";

import { cn } from "../../../utils/cn";
import { useToast } from "../../../hooks/useToast";
import { Button } from "../../../components/ui/Button";
import * as inbox from "../../../services/inbox.service";
import { sessoesService } from "../../../services/sessoes.service";

/**
 * DE QUEM É A CONVERSA E O QUE FAZER COM ELA.
 *
 * Isto já foi três coisas: ícones soltos no cabeçalho (27/11, ruim), uma
 * faixa própria acima da conversa (27/11, segunda tentativa, boa) e agora
 * duas peças que o cabeçalho da conversa monta nos lugares certos.
 *
 * Por que mudou de novo (18/12/2026): a faixa funcionava, mas custava uma
 * linha inteira só dela. Somada ao cabeçalho do contato e à barra do app,
 * eram três faixas antes da primeira mensagem — 23% da tela no celular.
 *
 * O erro da PRIMEIRA tentativa não foi juntar, foi juntar virando ícone
 * mudo. Então a frase continua existindo, com as mesmas palavras; ela só
 * passou a morar na segunda linha do cabeçalho, no lugar de "Offline",
 * que ninguém usa para decidir nada. As ações continuam com rótulo onde
 * cabe rótulo.
 *
 *   EstadoAtendimento -> a frase (vai para a 2a linha do cabeçalho)
 *   AcoesAtendimento  -> os botões (vão para a fileira de ações)
 *   FaixaAtendimento  -> as duas juntas, como era. Mantida para quem
 *                        ainda montar a faixa separada.
 */

interface Props {
  sessaoId: string;
  dono?: string | null;
  posseExpiraEm?: string | null;
  atendimento?: "peper" | "manual";
  atendente: string;
  onMudou?: () => void;
  onAbrirContato?: () => void;
}

function faltam(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return "";
  const min = Math.ceil(ms / 60000);
  return min <= 1 ? "menos de 1 min" : `${min} min`;
}

/** O relógio da posse anda sozinho: prazo que só muda no F5 é enfeite. */
function useRestante(posseExpiraEm?: string | null): string {
  const [restante, setRestante] = useState(() => (posseExpiraEm ? faltam(posseExpiraEm) : ""));
  useEffect(() => {
    if (!posseExpiraEm) {
      setRestante("");
      return;
    }
    setRestante(faltam(posseExpiraEm));
    const t = setInterval(() => setRestante(faltam(posseExpiraEm)), 30000);
    return () => clearInterval(t);
  }, [posseExpiraEm]);
  return restante;
}

/**
 * A FRASE. Sai no lugar do "Offline" na segunda linha do cabeçalho.
 *
 * Três estados, três frases, nessa ordem de gravidade:
 *   sem dono -> "Ninguém assumiu · a Peper está respondendo"
 *   minha    -> "Atendimento seu · a Peper fica fora por 12 min"
 *   de outro -> "Em atendimento com Marcela"
 */
export function EstadoAtendimento({
  dono,
  posseExpiraEm,
  atendimento,
  atendente,
  className,
}: Pick<Props, "dono" | "posseExpiraEm" | "atendimento" | "atendente"> & { className?: string }) {
  const restante = useRestante(posseExpiraEm);
  const meu = dono === atendente;

  // A faixa antiga tinha FUNDO colorido - vermelho fraco quando ninguem
  // tinha assumido. Esse fundo era metade do aviso: dava para ver de
  // longe, sem ler. Virando uma linha de texto o aviso ia junto, entao a
  // frase virou pilula: mesmo sinal, numa fracao do espaco.
  const tom = meu
    ? "bg-folha/12 text-folha-ink"
    : dono
    ? "bg-surface-muted text-muted-foreground"
    : "bg-chama/12 text-chama-ink";

  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1.5 whitespace-nowrap rounded-full px-1.5 py-0.5",
        tom,
        className
      )}
    >
      {meu ? (
        <UserCheck className="h-3.5 w-3.5 shrink-0 text-folha-ink" />
      ) : dono ? (
        <UserCheck className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      ) : (
        <UserX className="h-3.5 w-3.5 shrink-0 text-chama-ink" />
      )}

      {meu ? (
        <>
          <strong className="font-semibold text-folha-ink">Atendimento seu</strong>
          {restante && <span className="hidden sm:inline"> · a Peper fica fora por {restante}</span>}
        </>
      ) : dono ? (
        <>
          <span>Em atendimento com </span>
          <strong className="truncate font-semibold text-foreground">{dono}</strong>
        </>
      ) : (
        <>
          <strong className="font-semibold text-chama-ink">Ninguém assumiu</strong>
          <span className="hidden truncate sm:inline">
            {atendimento === "peper"
              ? " · a Peper está respondendo"
              : " · o cliente está esperando"}
          </span>
        </>
      )}
    </span>
  );
}

/**
 * OS BOTÕES. Entram na fileira de ações do cabeçalho.
 *
 * Um botão principal por estado, com rótulo onde cabe. O resto é ícone
 * com `title`, e no celular quase tudo desce para o menu de três pontos
 * do cabeçalho — lá cada item tem nome escrito.
 */
export function AcoesAtendimento({
  sessaoId,
  dono,
  atendente,
  onMudou,
  compacto = false,
}: Pick<Props, "sessaoId" | "dono" | "atendente" | "onMudou"> & { compacto?: boolean }) {
  const { showToast } = useToast();
  const [ocupado, setOcupado] = useState(false);
  const meu = dono === atendente;

  const agir = async (fn: () => Promise<void>, sucesso: string) => {
    setOcupado(true);
    try {
      await fn();
      showToast(sucesso, "success");
      onMudou?.();
    } catch (e: any) {
      // 409 = outra pessoa pegou primeiro. A mensagem do backend já diz
      // quem é, e isso vale mais que um "erro ao pegar".
      showToast(e?.message || "Não consegui aplicar.", "error");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <>
      {ocupado && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}

      {meu ? (
        <Button
          variant="outline"
          size="sm"
          className="h-8 shrink-0 rounded-full px-2.5 text-[13px]"
          disabled={ocupado}
          title="Devolve para a fila. A Peper volta a responder se o contato for dela."
          onClick={() => agir(() => inbox.soltarConversa(sessaoId, atendente), "Voltou para a fila.")}
        >
          <LogOut className="h-3.5 w-3.5 sm:mr-1.5" />
          <span className="hidden sm:inline">Deixar</span>
        </Button>
      ) : (
        <Button
          size="sm"
          className="h-8 shrink-0 rounded-full px-2.5 text-[13px]"
          disabled={ocupado}
          title={dono ? `Assume no lugar de ${dono}` : "Marca esta conversa como sua"}
          onClick={() =>
            agir(
              () =>
                dono
                  ? inbox.atribuirConversa(sessaoId, atendente, atendente)
                  : inbox.pegarConversa(sessaoId, atendente),
              "Atendimento é seu."
            )
          }
        >
          <Hand className="h-3.5 w-3.5 sm:mr-1.5" />
          <span className="hidden sm:inline">{dono ? "Assumir" : "Pegar"}</span>
        </Button>
      )}

      {/* CHAMAR ATENDENTE (17/12/2026)
          Para quando a Peper NAO entendeu que o cliente precisa de gente.
          Poe a conversa na fila como se ela mesma tivesse pedido ajuda.
          Fica a vista mesmo no celular: e o unico botao daqui que resolve
          um atendimento que esta dando errado AGORA. */}
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={ocupado}
        aria-label="Chamar atendente"
        title="Chamar atendente. Põe na fila de quem precisa de gente, em vermelho, e segura a Peper."
        onClick={() =>
          agir(async () => {
            const ok = await sessoesService.chamarAtendente(sessaoId);
            if (!ok) throw new Error("Não consegui pedir atendente.");
          }, "Pedido de atendente registrado.")
        }
      >
        <BellRing className="h-4 w-4 text-chama-ink" />
      </Button>

      {/* O resto so no largo. Em tela estreita estes tres descem para o
          menu de tres pontos do cabecalho, onde tem nome escrito. */}
      {!compacto && (
        <span className="hidden items-center gap-0.5 lg:flex">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={ocupado}
            aria-label="Marcar como não lida"
            title="Marcar como não lida. Volta a aparecer acesa na fila."
            onClick={() =>
              agir(async () => {
                const ok = await sessoesService.marcarLida(sessaoId, false);
                if (!ok) throw new Error("Não consegui marcar como não lida.");
              }, "Marcada como não lida.")
            }
          >
            <Mail className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={ocupado}
            aria-label="Concluir"
            title="Tira da Entrada. Não encerra o atendimento nem mexe no prazo."
            onClick={() =>
              agir(() => inbox.moverPasta(sessaoId, "concluidos", atendente), "Movida para Concluídos.")
            }
          >
            <Check className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={ocupado}
            aria-label="Mover para spam"
            title="Mover para spam"
            onClick={() => agir(() => inbox.moverPasta(sessaoId, "spam", atendente), "Movida para Spam.")}
          >
            <Archive className="h-4 w-4" />
          </Button>
        </span>
      )}
    </>
  );
}

/**
 * AS AÇÕES COM NOME ESCRITO, para o menu de três pontos.
 *
 * Mesmas operações dos ícones acima. No celular é por aqui que elas
 * existem, e aqui cada uma tem rótulo — que foi o problema da primeira
 * tentativa de juntar tudo no cabeçalho.
 */
export function ItensMenuAtendimento({
  sessaoId,
  atendente,
  onMudou,
  onFeito,
}: Pick<Props, "sessaoId" | "atendente" | "onMudou"> & { onFeito?: () => void }) {
  const { showToast } = useToast();
  const [ocupado, setOcupado] = useState(false);

  const agir = async (fn: () => Promise<void>, sucesso: string) => {
    setOcupado(true);
    try {
      await fn();
      showToast(sucesso, "success");
      onMudou?.();
    } catch (e: any) {
      showToast(e?.message || "Não consegui aplicar.", "error");
    } finally {
      setOcupado(false);
      onFeito?.();
    }
  };

  const classe =
    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[14px] text-foreground hover:bg-surface-muted disabled:opacity-50 lg:hidden";

  return (
    <>
      <button
        type="button"
        disabled={ocupado}
        className={classe}
        onClick={() =>
          agir(async () => {
            const ok = await sessoesService.marcarLida(sessaoId, false);
            if (!ok) throw new Error("Não consegui marcar como não lida.");
          }, "Marcada como não lida.")
        }
      >
        <Mail className="h-[18px] w-[18px] text-muted-foreground" />
        Marcar como não lida
      </button>
      <button
        type="button"
        disabled={ocupado}
        className={classe}
        onClick={() =>
          agir(() => inbox.moverPasta(sessaoId, "concluidos", atendente), "Movida para Concluídos.")
        }
      >
        <Check className="h-[18px] w-[18px] text-muted-foreground" />
        Tirar da Entrada
      </button>
      <button
        type="button"
        disabled={ocupado}
        className={classe}
        onClick={() => agir(() => inbox.moverPasta(sessaoId, "spam", atendente), "Movida para Spam.")}
      >
        <Archive className="h-[18px] w-[18px] text-muted-foreground" />
        Mover para spam
      </button>
    </>
  );
}

/** As duas peças na faixa de antes. Mantida para uso fora do cabeçalho. */
export function FaixaAtendimento(props: Props) {
  const { sessaoId, dono, posseExpiraEm, atendimento, atendente, onMudou } = props;
  const meu = dono === atendente;

  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-2 border-b px-3 py-1.5 text-[12.5px]",
        meu
          ? "border-folha/30 bg-folha/10"
          : dono
          ? "border-border bg-surface-muted/60"
          : "border-chama/25 bg-chama/[0.07]"
      )}
    >
      <EstadoAtendimento
        className="min-w-0 flex-1 truncate"
        dono={dono}
        posseExpiraEm={posseExpiraEm}
        atendimento={atendimento}
        atendente={atendente}
      />
      <AcoesAtendimento sessaoId={sessaoId} dono={dono} atendente={atendente} onMudou={onMudou} />
    </div>
  );
}
