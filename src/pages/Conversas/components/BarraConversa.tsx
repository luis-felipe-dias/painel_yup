import { useEffect, useState } from "react";
import { Archive, BellRing, Bot, Check, Hand, Loader2, LogOut, Mail, User, UserCheck, UserX } from "lucide-react";

import { cn } from "../../../utils/cn";
import { useToast } from "../../../hooks/useToast";
import { Button } from "../../../components/ui/Button";
import * as inbox from "../../../services/inbox.service";
import { sessoesService } from "../../../services/sessoes.service";

/**
 * A FAIXA DE ATENDIMENTO: de quem é a conversa e o que fazer com ela.
 *
 * Por que voltou a ser uma faixa própria (27/11, segunda tentativa):
 * espalhei isto como ícones soltos dentro do cabeçalho da conversa e o
 * resultado foi pior — o selo "sem dono" quebrava por cima do botão
 * "Pegar", e as ações viraram ícones mudos que ninguém sabe o que fazem.
 * Informação de estado precisa de uma linha com frase, não de um ícone
 * apertado entre dois outros.
 *
 * A faixa diz, em palavras, o estado e qual é a próxima ação:
 *   sem dono  -> "Ninguém assumiu"        [Pegar atendimento]
 *   minha     -> "Sua · Peper fora 28min" [Deixar atendimento]
 *   de outro  -> "Com a Marcela"          [Assumir]
 *
 * Um botão principal por estado. "Deixar atendimento" existia só como
 * "Soltar" num canto — o Pablo não achou, e com razão: quem larga uma
 * conversa precisa de um botão com nome, não de um verbo solto.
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

export function FaixaAtendimento({
  sessaoId,
  dono,
  posseExpiraEm,
  atendimento,
  atendente,
  onMudou,
  onAbrirContato,
}: Props) {
  const { showToast } = useToast();
  const [ocupado, setOcupado] = useState(false);
  const [restante, setRestante] = useState(() => (posseExpiraEm ? faltam(posseExpiraEm) : ""));

  // O relógio anda sozinho: prazo que só muda quando a tela recarrega
  // não é prazo, é enfeite.
  useEffect(() => {
    if (!posseExpiraEm) {
      setRestante("");
      return;
    }
    setRestante(faltam(posseExpiraEm));
    const t = setInterval(() => setRestante(faltam(posseExpiraEm)), 30000);
    return () => clearInterval(t);
  }, [posseExpiraEm]);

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
      {meu ? (
        <UserCheck className="h-4 w-4 shrink-0 text-folha-ink" />
      ) : dono ? (
        <User className="h-4 w-4 shrink-0 text-muted-foreground" />
      ) : (
        <UserX className="h-4 w-4 shrink-0 text-chama-ink" />
      )}

      <span className="min-w-0 flex-1 truncate">
        {meu ? (
          <>
            <strong className="font-semibold text-folha-ink">Atendimento seu</strong>
            {restante && (
              <span className="text-muted-foreground">
                {" "}· a Peper fica fora por {restante}
              </span>
            )}
          </>
        ) : dono ? (
          <>
            <span className="text-muted-foreground">Em atendimento com </span>
            <strong className="font-semibold text-foreground">{dono}</strong>
          </>
        ) : (
          <>
            <strong className="font-semibold text-chama-ink">Ninguém assumiu</strong>
            <span className="hidden text-muted-foreground sm:inline">
              {atendimento === "peper"
                ? " · a Peper está respondendo"
                : " · o cliente está esperando"}
            </span>
          </>
        )}
      </span>

      {ocupado && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}

      {meu ? (
        <Button
          variant="outline"
          size="sm"
          className="h-7 shrink-0 px-2.5"
          disabled={ocupado}
          title="Devolve para a fila. A Peper volta a responder se o contato for dela."
          onClick={() =>
            agir(() => inbox.soltarConversa(sessaoId, atendente), "Voltou para a fila.")
          }
        >
          <LogOut className="mr-1.5 h-3.5 w-3.5" />
          <span className="hidden sm:inline">Deixar atendimento</span>
          <span className="sm:hidden">Deixar</span>
        </Button>
      ) : (
        <Button
          size="sm"
          className="h-7 shrink-0 px-2.5"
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
          <Hand className="mr-1.5 h-3.5 w-3.5" />
          {dono ? "Assumir" : (
            <>
              <span className="hidden sm:inline">Pegar atendimento</span>
              <span className="sm:hidden">Pegar</span>
            </>
          )}
        </Button>
      )}

      {/* CHAMAR ATENDENTE (17/12/2026)
          Para quando a Peper NAO entendeu que o cliente precisa de
          gente. Poe a conversa na fila como se ela mesma tivesse
          pedido ajuda: vai para o vermelho, conta no tempo de espera e
          a Peper nao reassume sozinha depois dos 15 minutos.
          Pedir atendente e diferente de pegar a conversa - este botao
          chama a equipe, "Pegar" diz que o dono e voce. */}
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={ocupado}
        aria-label="Chamar atendente"
        title="Chamar atendente. Poe na fila de quem precisa de gente, em vermelho, e segura a Peper."
        onClick={() =>
          agir(async () => {
            const ok = await sessoesService.chamarAtendente(sessaoId);
            if (!ok) throw new Error("Não consegui pedir atendente.");
          }, "Pedido de atendente registrado.")
        }
      >
        <BellRing className="h-4 w-4 text-chama-ink" />
      </Button>

      {/* MARCAR COMO NAO LIDA (17/12/2026)
          Abrir a conversa ja marca como lida - e por isso que este botao
          faz o contrario. Bati o olho, nao vou resolver agora, quero que
          ela continue acesa na fila. */}
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={ocupado}
        aria-label="Marcar como nao lida"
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

      {/* Concluir e Spam so no largo. Em 926px sobram ~358px para a
          conversa: com eles na faixa, a frase de estado era truncada para
          "Aten..." - e a frase e o que explica o botao do lado. */}
      <span className="hidden items-center gap-0.5 lg:flex">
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

      {onAbrirContato && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0 xl:hidden"
          aria-label="Ver contato"
          title="Ver contato"
          onClick={onAbrirContato}
        >
          <Bot className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
