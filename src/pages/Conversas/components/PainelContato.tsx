import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bot,
  Check,
  Loader2,
  Plus,
  StickyNote,
  Tag,
  User,
  X,
} from "lucide-react";

import { cn } from "../../../utils/cn";
import { useToast } from "../../../hooks/useToast";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import * as inbox from "../../../services/inbox.service";
import {
  EXPLICA_MODO,
  ROTULO_MODO,
  type Etiqueta,
  type FichaContato,
  type ModoAtendimento,
} from "../../../types/inbox.types";

/**
 * A terceira coluna: quem responde este cliente, etiquetas e notas.
 *
 * O MODO DE ATENDIMENTO É O CORAÇÃO DESTA TELA
 * Até 25/11/2026 quem a Peper atendia era uma lista de telefones no
 * arquivo .env do servidor: mudar exigia editar e reiniciar o bot. Agora é
 * este botão.
 *
 * POR QUE O MODO NÃO FICA JUNTO DOS OUTROS BOTÕES DA CONVERSA
 * Porque ele não é da conversa, é do contato — vale para sempre, inclusive
 * nas próximas. Se ficasse ao lado de "concluir" ou "transferir", alguém ia
 * clicar achando que resolve o atendimento de agora e marcaria o cliente
 * como manual para o resto da vida.
 */

interface Props {
  contatoId: string | null;
  nomeFallback?: string;
  por: string;
  /** Avisa a lista para repintar a faixa de modo sem recarregar tudo. */
  onModoMudou?: (modo: ModoAtendimento) => void;
}

export function PainelContato({ contatoId, nomeFallback, por, onModoMudou }: Props) {
  const { showToast } = useToast();
  const [ficha, setFicha] = useState<FichaContato | null>(null);
  const [todas, setTodas] = useState<Etiqueta[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [salvandoModo, setSalvandoModo] = useState(false);

  const [abrirEtiquetas, setAbrirEtiquetas] = useState(false);
  const [buscaEtiqueta, setBuscaEtiqueta] = useState("");
  const [nota, setNota] = useState("");
  const [escrevendoNota, setEscrevendoNota] = useState(false);

  const buscar = useCallback(async () => {
    if (!contatoId) {
      setFicha(null);
      setCarregando(false);
      return;
    }
    setCarregando(true);
    setErro("");
    try {
      const [f, lista] = await Promise.all([
        inbox.lerFichaContato(contatoId),
        inbox.listarEtiquetas(),
      ]);
      setFicha(f);
      // Recusada e arquivada não entram na escolha — mas continuam
      // marcadas em quem já tinha, e por isso a ficha pode devolvê-las.
      setTodas(lista.etiquetas.filter((e) => e.status === "aprovada" || e.status === "sugerida"));
    } catch (e: any) {
      setErro(e?.message || "Não consegui carregar os dados do contato.");
    } finally {
      setCarregando(false);
    }
  }, [contatoId]);

  useEffect(() => {
    buscar();
  }, [buscar]);

  const trocarModo = async (modo: ModoAtendimento) => {
    if (!ficha || modo === ficha.atendimento) return;
    setSalvandoModo(true);
    try {
      await inbox.definirAtendimento(ficha.id, modo, por);
      setFicha({ ...ficha, atendimento: modo, atendimento_por: por });
      onModoMudou?.(modo);
      showToast(
        modo === "manual"
          ? "A Peper não responde mais esse contato."
          : "A Peper volta a atender esse contato.",
        "success"
      );
    } catch (e: any) {
      showToast(e?.message || "Não consegui trocar.", "error");
    } finally {
      setSalvandoModo(false);
    }
  };

  const disponiveis = useMemo(() => {
    if (!ficha) return [];
    const jaTem = new Set(ficha.etiquetas.map((e) => e.id));
    const termo = buscaEtiqueta.trim().toLowerCase();
    return todas
      .filter((e) => !jaTem.has(e.id))
      .filter((e) => !termo || e.nome.toLowerCase().includes(termo));
  }, [todas, ficha, buscaEtiqueta]);

  const aplicar = async (etiqueta: Etiqueta) => {
    if (!ficha) return;
    try {
      await inbox.aplicarEtiqueta(ficha.id, etiqueta.id, por);
      setFicha({ ...ficha, etiquetas: [...ficha.etiquetas, etiqueta] });
      setBuscaEtiqueta("");
    } catch (e: any) {
      showToast(e?.message || "Não consegui aplicar.", "error");
    }
  };

  const sugerir = async () => {
    const nome = buscaEtiqueta.trim();
    if (!ficha || !nome) return;
    try {
      const r = await inbox.criarEtiqueta({ nome, por, admin: false });
      await inbox.aplicarEtiqueta(ficha.id, r.etiqueta.id, por);
      setFicha({ ...ficha, etiquetas: [...ficha.etiquetas, r.etiqueta] });
      setTodas((t) => (t.some((e) => e.id === r.etiqueta.id) ? t : [...t, r.etiqueta]));
      setBuscaEtiqueta("");
      showToast(
        r.ja_existia
          ? "Essa etiqueta já existia — apliquei a que já estava lá."
          : "Sugerida e já aplicada. Vale assim que o administrador aprovar.",
        r.ja_existia ? "info" : "success"
      );
    } catch (e: any) {
      showToast(e?.message || "Não consegui sugerir.", "error");
    }
  };

  const tirar = async (etiqueta: Etiqueta) => {
    if (!ficha) return;
    try {
      await inbox.removerEtiqueta(ficha.id, etiqueta.id);
      setFicha({ ...ficha, etiquetas: ficha.etiquetas.filter((e) => e.id !== etiqueta.id) });
    } catch (e: any) {
      showToast(e?.message || "Não consegui remover.", "error");
    }
  };

  const salvarNota = async () => {
    const texto = nota.trim();
    if (!ficha || !texto) return;
    try {
      await inbox.adicionarNota(ficha.id, texto, por);
      setFicha({
        ...ficha,
        notas: [...ficha.notas, { texto, por, em: new Date().toISOString() }],
      });
      setNota("");
      setEscrevendoNota(false);
    } catch (e: any) {
      showToast(e?.message || "Não consegui salvar a nota.", "error");
    }
  };

  if (!contatoId) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-[13px] text-muted-foreground">
        Escolha uma conversa para ver o contato.
      </div>
    );
  }

  if (carregando) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-[13px] text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando…
      </div>
    );
  }

  if (erro || !ficha) {
    return (
      <div className="space-y-3 p-4">
        <p className="text-[13px] text-destructive">{erro || "Contato não encontrado."}</p>
        <Button variant="outline" size="sm" onClick={buscar}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  return (
    <div className="scrollbar-custom h-full overflow-y-auto">
      <div className="space-y-4 p-3.5">
        <div className="flex items-center gap-2.5">
          {/* A foto vem da Z-API e tem validade: o link morre em 48h, por
              isso o backend renova antes de entregar. Quem so fala pela
              API oficial da Meta nao tem foto nenhuma - la o webhook traz
              so nome e wa_id. Nesse caso fica a inicial, que e melhor que
              uma imagem quebrada. */}
          {ficha.foto_url ? (
            <img
              src={ficha.foto_url}
              alt=""
              loading="lazy"
              onError={(ev) => {
                (ev.currentTarget as HTMLImageElement).style.display = "none";
              }}
              className="h-10 w-10 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/15 text-[15px] font-bold text-foreground">
              {(ficha.nome || nomeFallback || "?").charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <h3 className="truncate text-[14.5px] font-bold leading-tight text-foreground">
              {ficha.nome || nomeFallback}
            </h3>
            {ficha.telefone && (
              <p className="text-[11.5px] text-muted-foreground">{ficha.telefone}</p>
            )}
          </div>
        </div>

        {/* ---- modo de atendimento */}
        <section>
          <h4 className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
            Quem responde
          </h4>
          <div className="grid grid-cols-2 gap-2">
            {(["peper", "manual"] as ModoAtendimento[]).map((m) => {
              const ativo = ficha.atendimento === m;
              const Icone = m === "peper" ? Bot : User;
              return (
                <button
                  key={m}
                  type="button"
                  disabled={salvandoModo}
                  onClick={() => trocarModo(m)}
                  title={EXPLICA_MODO[m]}
                  className={cn(
                    "foco-anel flex h-9 items-center justify-center gap-1.5 rounded-md border px-2 text-[12.5px] font-semibold transition-colors",
                    ativo
                      ? m === "peper"
                        ? "border-brincadeira bg-brincadeira/15 text-brincadeira-ink"
                        : "border-primary bg-primary/10 text-foreground"
                      : "border-border text-muted-foreground hover:bg-surface-muted"
                  )}
                >
                  <Icone className="h-4 w-4" />
                  {ROTULO_MODO[m]}
                  {ativo && <Check className="h-3.5 w-3.5" />}
                </button>
              );
            })}
          </div>
          {/* A explicacao ocupava tres linhas fixas em todo contato. Vira
              dica no botao: quem ja sabe nao le de novo, quem nao sabe
              passa o mouse. */}
          <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
            {ficha.atendimento === "peper"
              ? "Triagem automática antes da equipe."
              : "Só gente responde este contato."}
            {ficha.atendimento_por ? ` Definido por ${ficha.atendimento_por}.` : ""}
          </p>
        </section>

        {/* ---- etiquetas */}
        <section>
          <h4 className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
            <Tag className="h-3.5 w-3.5" />
            Etiquetas
          </h4>

          {ficha.etiquetas.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {ficha.etiquetas.map((e) => (
                <span
                  key={e.id}
                  title={e.descricao || undefined}
                  style={{ borderColor: e.hex, color: e.hex }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-medium",
                    // Tracejada = ainda esperando o administrador aprovar,
                    // mas já valendo. O atendente não fica parado.
                    e.status === "sugerida" && "border-dashed"
                  )}
                >
                  {e.nome}
                  <button
                    type="button"
                    aria-label={`Tirar ${e.nome}`}
                    onClick={() => tirar(e)}
                    className="foco-anel opacity-60 hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {abrirEtiquetas ? (
            <div className="space-y-2">
              <Input
                autoFocus
                value={buscaEtiqueta}
                placeholder="Procurar ou criar…"
                onChange={(ev) => setBuscaEtiqueta(ev.target.value)}
              />
              <div className="scrollbar-custom max-h-44 space-y-1 overflow-y-auto">
                {disponiveis.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => aplicar(e)}
                    className="foco-anel flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[12.5px] hover:bg-surface-muted"
                  >
                    <span
                      aria-hidden
                      style={{ background: e.hex }}
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                    />
                    <span className="truncate text-foreground">{e.nome}</span>
                    {e.descricao && (
                      <span className="truncate text-[11px] text-muted-foreground">
                        {e.descricao}
                      </span>
                    )}
                  </button>
                ))}
                {buscaEtiqueta.trim() && disponiveis.length === 0 && (
                  <button
                    type="button"
                    onClick={sugerir}
                    className="foco-anel flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[12.5px] text-foreground hover:bg-surface-muted"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Sugerir “{buscaEtiqueta.trim()}”
                  </button>
                )}
              </div>
              <Button variant="ghost" size="sm" onClick={() => setAbrirEtiquetas(false)}>
                Fechar
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setAbrirEtiquetas(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Etiqueta
            </Button>
          )}
        </section>

        {/* ---- notas */}
        <section>
          <h4 className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
            <StickyNote className="h-3.5 w-3.5" />
            Notas internas
          </h4>

          {ficha.notas.length > 0 && (
            <div className="mb-2 space-y-2">
              {ficha.notas.map((n, i) => (
                <div key={i} className="rounded-md bg-surface-muted p-2.5">
                  <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-foreground">
                    {n.texto}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{n.por}</p>
                </div>
              ))}
            </div>
          )}

          {escrevendoNota ? (
            <div className="space-y-2">
              <textarea
                autoFocus
                value={nota}
                rows={3}
                onChange={(ev) => setNota(ev.target.value)}
                placeholder="O cliente só pode retirar depois das 14h…"
                className="foco-anel w-full rounded-md border border-input bg-surface p-2.5 text-[13px] leading-relaxed text-foreground"
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={salvarNota}>
                  Salvar
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setEscrevendoNota(false)}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setEscrevendoNota(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Nota
            </Button>
          )}
          <p className="mt-1.5 text-[10.5px] leading-snug text-muted-foreground">
            Só a equipe vê. Nunca vai para o WhatsApp do cliente.
          </p>
        </section>
      </div>
    </div>
  );
}
