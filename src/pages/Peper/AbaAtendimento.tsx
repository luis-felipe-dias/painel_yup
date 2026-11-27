import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bot, Loader2, RefreshCw, User } from "lucide-react";

import { cn } from "../../utils/cn";
import { useToast } from "../../hooks/useToast";
import { Button } from "../../components/ui/Button";
import * as inbox from "../../services/inbox.service";
import type { ContagemAtendimento, ModoAtendimento } from "../../types/inbox.types";

/**
 * Quem a Peper atende, visto de cima — e a chave para virar todo mundo.
 *
 * POR QUE ESTA TELA EXISTE SEPARADA
 * Trocar o modo de um cliente é um clique na ficha dele. Trocar o de
 * catorze mil é outra coisa: significa a Peper começar a atender a loja
 * inteira na manhã seguinte. Decisão desse tamanho precisa do número na
 * frente antes do botão, e de uma confirmação que não dá para dar sem ler.
 *
 * O backend reforça o mesmo: a chamada sem `confirmoTotal` só devolve a
 * previsão, e recusa se o número tiver mudado entre a conferência e o
 * clique.
 */

export function AbaAtendimento({ por }: { por: string }) {
  const { showToast } = useToast();
  const [numeros, setNumeros] = useState<ContagemAtendimento | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [aplicando, setAplicando] = useState(false);
  const [pendente, setPendente] = useState<{
    modo: ModoAtendimento;
    apenasSemDefinicao: boolean;
    previstos: number;
  } | null>(null);

  const buscar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      setNumeros(await inbox.contarAtendimento());
    } catch (e: any) {
      setErro(e?.message || "Não consegui falar com o bot.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    buscar();
  }, [buscar]);

  const prever = async (modo: ModoAtendimento, apenasSemDefinicao: boolean) => {
    setAplicando(true);
    try {
      const r = await inbox.atendimentoEmMassa({ modo, por, apenasSemDefinicao });
      if (r.precisa_confirmar) {
        setPendente({ modo, apenasSemDefinicao, previstos: r.previstos });
      }
    } catch (e: any) {
      showToast(e?.message || "Não consegui calcular.", "error");
    } finally {
      setAplicando(false);
    }
  };

  const aplicar = async () => {
    if (!pendente) return;
    setAplicando(true);
    try {
      const r = await inbox.atendimentoEmMassa({
        modo: pendente.modo,
        por,
        apenasSemDefinicao: pendente.apenasSemDefinicao,
        confirmoTotal: pendente.previstos,
      });
      showToast(`${r.alterados} contato(s) agora em "${pendente.modo}".`, "success");
      setPendente(null);
      await buscar();
    } catch (e: any) {
      showToast(e?.message || "Não consegui aplicar.", "error");
    } finally {
      setAplicando(false);
    }
  };

  if (carregando) {
    return (
      <div className="flex items-center justify-center gap-2 p-10 text-[13px] text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando…
      </div>
    );
  }

  if (erro || !numeros) {
    return (
      <div className="space-y-3">
        <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-[13px] text-destructive">
          {erro || "Sem dados."}
        </div>
        <Button variant="outline" size="sm" onClick={buscar}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  const Cartao = ({
    titulo,
    valor,
    icone: Icone,
    tom,
  }: {
    titulo: string;
    valor: number;
    icone: any;
    tom: "peper" | "manual" | "neutro";
  }) => (
    <div
      className={cn(
        "rounded-md border p-3",
        tom === "peper"
          ? "border-brincadeira/40 bg-brincadeira/10"
          : tom === "manual"
          ? "border-border bg-surface"
          : "border-dashed border-border bg-surface"
      )}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
        <Icone className="h-3.5 w-3.5" />
        {titulo}
      </div>
      <div className="tnum mt-1 text-[22px] font-bold leading-none text-foreground">
        {valor.toLocaleString("pt-BR")}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2">
        <Cartao titulo="Peper" valor={numeros.peper} icone={Bot} tom="peper" />
        <Cartao titulo="Manual" valor={numeros.manual} icone={User} tom="manual" />
        <Cartao
          titulo="Sem definir"
          valor={numeros.sem_definicao}
          icone={AlertTriangle}
          tom="neutro"
        />
      </div>

      <p className="text-[12px] text-muted-foreground">
        {numeros.total.toLocaleString("pt-BR")} contatos no total. Quem chegar novo
        entra como <strong className="text-foreground">{numeros.padrao_novos}</strong>.
      </p>

      <div className="rounded-md border border-chama/30 bg-chama/[0.07] p-3 text-[12.5px] leading-relaxed text-chama-ink">
        <strong>Antes de virar todo mundo para a Peper:</strong> isso faz ela
        começar a responder clientes reais na próxima mensagem que chegar.
        O interruptor geral continua sendo o <code>IA_ENABLED</code> do
        servidor — com ele desligado, nada acontece, por mais que o contato
        diga “peper”.
      </div>

      <div>
        <h3 className="mb-2 text-[13px] font-bold text-foreground">Mudar em massa</h3>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={aplicando}
            onClick={() => prever("peper", true)}
          >
            Só os sem definir → Peper
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={aplicando}
            onClick={() => prever("peper", false)}
          >
            Todos → Peper
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={aplicando}
            onClick={() => prever("manual", false)}
          >
            Todos → Manual
          </Button>
        </div>
        <p className="mt-2 text-[11.5px] leading-snug text-muted-foreground">
          “Só os sem definir” preserva cada escolha que a equipe já fez contato
          a contato. “Todos” sobrescreve tudo, inclusive essas escolhas.
        </p>
      </div>

      {pendente && (
        <div className="rounded-md border-2 border-chama bg-surface p-3.5">
          <p className="text-[13.5px] font-semibold text-foreground">
            {pendente.previstos.toLocaleString("pt-BR")} contato(s) vão mudar para
            “{pendente.modo}”.
          </p>
          <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
            {pendente.modo === "peper"
              ? "A partir da próxima mensagem deles, quem responde é a Peper."
              : "A partir de agora, só gente responde esses contatos."}
          </p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" disabled={aplicando} onClick={aplicar}>
              {aplicando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={aplicando}
              onClick={() => setPendente(null)}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}

      <Button variant="ghost" size="sm" onClick={buscar}>
        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
        Atualizar números
      </Button>
    </div>
  );
}
