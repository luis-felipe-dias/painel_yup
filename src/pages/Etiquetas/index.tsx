import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, Check, Loader2, Plus, RefreshCw, Tag, X } from "lucide-react";

import { cn } from "../../utils/cn";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../hooks/useToast";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import * as inbox from "../../services/inbox.service";
import type { Etiqueta } from "../../types/inbox.types";

/**
 * As etiquetas da casa, e a fila de sugestões.
 *
 * A REGRA (Pablo, 25/11/2026): só administrador cria; os demais sugerem.
 *
 * Por que a sugestão já vale enquanto espera: se o atendente tivesse que
 * esperar aprovação para marcar a conversa, ele não marcaria — marcaria
 * "depois", e depois não existe. Então a etiqueta sugerida já fica
 * aplicada, com borda tracejada, e a aprovação só confirma.
 *
 * Por que DESCRIÇÃO é obrigatória na prática: é ela que impede o terceiro
 * "GRUPO VIP". Quem vai criar lê para que serve a que já existe e desiste.
 */

export default function Etiquetas() {
  const { usuario } = useAuth();
  const { showToast } = useToast();
  const admin = usuario?.tipo === "admin";
  const por = usuario?.nome || "Atendente";

  const [lista, setLista] = useState<Etiqueta[]>([]);
  const [cores, setCores] = useState<Record<string, string>>({});
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);

  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [cor, setCor] = useState("bruma");

  const buscar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const r = await inbox.listarEtiquetas();
      setLista(r.etiquetas);
      setCores(r.cores);
      if (!r.cores[cor]) setCor(Object.keys(r.cores)[0] || "bruma");
    } catch (e: any) {
      setErro(e?.message || "Não consegui falar com o bot.");
    } finally {
      setCarregando(false);
    }
  }, [cor]);

  useEffect(() => {
    buscar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sugeridas = useMemo(() => lista.filter((e) => e.status === "sugerida"), [lista]);
  const aprovadas = useMemo(
    () => lista.filter((e) => e.status === "aprovada").sort((a, b) => b.usos - a.usos),
    [lista]
  );
  const foraDeUso = useMemo(
    () => lista.filter((e) => e.status === "recusada" || e.status === "arquivada"),
    [lista]
  );

  const criar = async () => {
    const n = nome.trim();
    if (!n) return;
    setOcupado("nova");
    try {
      const r = await inbox.criarEtiqueta({ nome: n, cor, descricao, por, admin });
      showToast(
        r.ja_existia
          ? `"${r.etiqueta.nome}" já existia.`
          : admin
          ? "Criada e já valendo."
          : "Sugerida. Um administrador precisa aprovar.",
        r.ja_existia ? "info" : "success"
      );
      setNome("");
      setDescricao("");
      await buscar();
    } catch (e: any) {
      showToast(e?.message || "Não consegui criar.", "error");
    } finally {
      setOcupado(null);
    }
  };

  const decidir = async (e: Etiqueta, aprovar: boolean) => {
    setOcupado(e.id);
    try {
      if (aprovar) {
        await inbox.aprovarEtiqueta(e.id, por);
        showToast(`"${e.nome}" aprovada.`, "success");
      } else {
        await inbox.recusarEtiqueta(e.id, por);
        showToast(`"${e.nome}" recusada. Some das conversas.`, "info");
      }
      await buscar();
    } catch (err: any) {
      showToast(err?.message || "Não consegui aplicar.", "error");
    } finally {
      setOcupado(null);
    }
  };

  const arquivar = async (e: Etiqueta) => {
    if (!window.confirm(`Arquivar "${e.nome}"?\n\nSome da lista de escolha e continua nas conversas antigas.`))
      return;
    setOcupado(e.id);
    try {
      await inbox.arquivarEtiqueta(e.id, por);
      await buscar();
    } catch (err: any) {
      showToast(err?.message || "Não consegui arquivar.", "error");
    } finally {
      setOcupado(null);
    }
  };

  const Chip = ({ e }: { e: Etiqueta }) => (
    <span
      style={{ borderColor: e.hex, color: e.hex }}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11.5px] font-medium",
        e.status === "sugerida" && "border-dashed"
      )}
    >
      {e.nome}
    </span>
  );

  return (
    <div className="scrollbar-custom h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-4 md:pt-6">
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-[19px] font-bold text-foreground">
              <Tag className="h-5 w-5" />
              Etiquetas
            </h1>
            <p className="text-[12.5px] text-muted-foreground">
              {admin
                ? "Você cria e aprova. Os atendentes sugerem."
                : "Você sugere; um administrador aprova. A sugestão já vale enquanto espera."}
            </p>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Atualizar" onClick={buscar}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </header>

        {erro && (
          <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-[13px] text-destructive">
            {erro}
          </div>
        )}

        {carregando ? (
          <div className="flex items-center justify-center gap-2 p-10 text-[13px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Carregando…
          </div>
        ) : (
          <div className="space-y-6">
            {/* ---- nova */}
            <section className="rounded-md border border-border bg-surface p-3.5">
              <h2 className="mb-3 text-[13px] font-bold text-foreground">
                {admin ? "Nova etiqueta" : "Sugerir etiqueta"}
              </h2>
              <div className="space-y-2.5">
                <Input
                  value={nome}
                  className="max-w-md"
                  placeholder="Nome, ex.: Lista escolar"
                  onChange={(ev) => setNome(ev.target.value)}
                />
                <Input
                  value={descricao}
                  className="max-w-xl"
                  placeholder="Para que serve — é isto que evita a etiqueta repetida"
                  onChange={(ev) => setDescricao(ev.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  {Object.entries(cores).map(([chave, hex]) => (
                    <button
                      key={chave}
                      type="button"
                      aria-label={chave}
                      onClick={() => setCor(chave)}
                      style={{ background: hex }}
                      className={cn(
                        "foco-anel h-7 w-7 rounded-full border-2 transition-transform",
                        cor === chave ? "scale-110 border-foreground" : "border-transparent"
                      )}
                    />
                  ))}
                </div>
                <Button onClick={criar} disabled={!nome.trim() || ocupado === "nova"}>
                  {ocupado === "nova" ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="mr-2 h-4 w-4" />
                  )}
                  {admin ? "Criar" : "Sugerir"}
                </Button>
              </div>
            </section>

            {/* ---- fila de sugestões */}
            {sugeridas.length > 0 && (
              <section>
                <h2 className="mb-2 text-[13px] font-bold text-foreground">
                  Esperando aprovação ({sugeridas.length})
                </h2>
                {!admin && (
                  <p className="mb-2 text-[11.5px] text-muted-foreground">
                    Já estão valendo nas conversas onde foram aplicadas.
                  </p>
                )}
                <div className="space-y-2">
                  {sugeridas.map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center gap-3 rounded-md border border-dashed border-border bg-surface p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <Chip e={e} />
                        <p className="mt-1 text-[11.5px] text-muted-foreground">
                          sugerida por {e.criada_por}
                          {e.descricao ? ` · ${e.descricao}` : ""}
                        </p>
                      </div>
                      {admin && (
                        <div className="flex gap-1.5">
                          <Button size="sm" disabled={ocupado === e.id} onClick={() => decidir(e, true)}>
                            <Check className="mr-1.5 h-4 w-4" />
                            Aprovar
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={ocupado === e.id}
                            onClick={() => decidir(e, false)}
                          >
                            <X className="mr-1.5 h-4 w-4" />
                            Recusar
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* ---- em uso */}
            <section>
              <h2 className="mb-2 text-[13px] font-bold text-foreground">
                Em uso ({aprovadas.length})
              </h2>
              {aprovadas.length === 0 ? (
                <div className="rounded-md border border-dashed border-border p-8 text-center text-[13px] text-muted-foreground">
                  Nenhuma ainda.
                </div>
              ) : (
                <div className="space-y-2">
                  {aprovadas.map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center gap-3 rounded-md border border-border bg-surface p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <Chip e={e} />
                        <p className="mt-1 text-[11.5px] text-muted-foreground">
                          {e.usos === 0
                            ? "nunca usada"
                            : e.usos === 1
                            ? "usada 1 vez"
                            : `usada ${e.usos} vezes`}
                          {e.descricao ? ` · ${e.descricao}` : ""}
                        </p>
                      </div>
                      {admin && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Arquivar ${e.nome}`}
                          disabled={ocupado === e.id}
                          onClick={() => arquivar(e)}
                        >
                          <Archive className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* ---- fora de uso */}
            {foraDeUso.length > 0 && (
              <section>
                <h2 className="mb-1 text-[13px] font-bold text-foreground">
                  Fora de uso ({foraDeUso.length})
                </h2>
                <p className="mb-2 text-[11.5px] leading-snug text-muted-foreground">
                  Somem da escolha e continuam no histórico. Guardar a recusa evita
                  que a mesma sugestão volte toda semana sem ninguém lembrar por que caiu.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {foraDeUso.map((e) => (
                    <span
                      key={e.id}
                      className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[11.5px] text-muted-foreground line-through"
                    >
                      {e.nome}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
