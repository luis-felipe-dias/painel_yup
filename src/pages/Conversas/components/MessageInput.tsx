import React, { useState, useRef, useEffect } from 'react';
import { Button } from '../../../components/ui/Button';
import { Send, Paperclip, Smile, Zap, Clock, Camera, Loader2, CornerUpLeft, X } from 'lucide-react';
import EmojiPicker from 'emoji-picker-react';
import { cn } from '../../../utils/cn';
import { RespostaRapidaPicker } from './RespostaRapidaPicker';
import { RespostaRapida, aplicarVariaveis } from '../../../types/respostaRapida.types';
import type { JanelaAtendimento } from '../../../types/inbox.types';

interface MessageInputProps {
  onSend: (text: string) => Promise<void>;
  /**
   * Janela de 24h. Quando fechada, o campo é bloqueado ANTES de o
   * atendente digitar — se deixássemos enviar, a Meta recusaria, a
   * mensagem apareceria no histórico como enviada e o cliente não
   * receberia nada. Atendente falando sozinho.
   */
  janela?: JanelaAtendimento;
  /** Dados do cliente, para preencher {primeiro_nome}, {telefone} etc. */
  clienteNome?: string;
  clienteTelefone?: string;
  atendenteNome?: string;
  /**
   * Manda um arquivo para o cliente. Recebe a legenda já digitada no
   * campo, porque é assim que o atendente espera: escolhe a foto, escreve
   * "é essa aqui" e envia junto, numa mensagem só.
   */
  onAnexar?: (arquivo: File, legenda: string) => Promise<void>;
  /**
   * Mensagem que o atendente escolheu responder, no formato que a barra
   * de citação mostra. Quem controla é o ConversaWindow: aqui só
   * desenhamos e oferecemos o X para desistir.
   */
  respondendoA?: { messageId: string; preview: string; autor: string } | null;
  onCancelarResposta?: () => void;
}

export function MessageInput({
  onSend,
  janela,
  clienteNome,
  clienteTelefone,
  atendenteNome,
  onAnexar,
  respondendoA,
  onCancelarResposta,
}: MessageInputProps) {
  // Largura da tela, para o texto da dica. Media query no CSS nao serve:
  // o placeholder e atributo, nao estilo.
  const [estreito, setEstreito] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );
  useEffect(() => {
    const medir = () => setEstreito(window.innerWidth < 640);
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, []);

  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const bloqueado = janela?.pode_texto_livre === false;
  const fechando = janela?.estado === 'fechando';
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [atalhoAberto, setAtalhoAberto] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const emojiButtonRef = useRef<HTMLButtonElement>(null);
  // Dois inputs de arquivo, não um: o `capture` no segundo faz o celular
  // abrir a CÂMERA direto, em vez da galeria. No desktop ele é ignorado
  // pelo navegador e vira um seletor comum, então não atrapalha.
  const arquivoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [enviandoArquivo, setEnviandoArquivo] = useState(false);
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  // A lista de atalhos só abre quando a barra é o PRIMEIRO caractere da
  // mensagem. Assim o atendente pode escrever "10/12" ou "R$ 5/un" sem a
  // lista pulando na frente.
  const handleArquivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    // Limpa o valor na saída: sem isso, escolher O MESMO arquivo duas
    // vezes seguidas não dispara o onChange e parece que o botão travou.
    e.target.value = '';
    if (!arquivo || !onAnexar) return;

    setErroArquivo(null);
    setEnviandoArquivo(true);
    try {
      await onAnexar(arquivo, message.trim());
      setMessage('');
    } catch (err: any) {
      // O backend explica o motivo (formato, tamanho, janela de 24h).
      // Mostrar isso é o que evita o atendente tentar de novo às cegas.
      //
      // `detail` vem em três formatos diferentes: string nos erros que
      // escrevemos, ARRAY de objetos nos 422 de validação do FastAPI, e
      // objeto no 409 da janela de 24h. Jogar tudo em String() imprime
      // "[object Object]" na cara da atendente — foi o que aconteceu no
      // primeiro teste do anexo, em 03/12/2026, e escondeu um 422 que
      // teria apontado o problema na hora.
      const bruto = err?.response?.data?.detail;
      let detalhe = '';
      if (typeof bruto === 'string') {
        detalhe = bruto;
      } else if (Array.isArray(bruto)) {
        detalhe = bruto
          .map((d: any) => d?.msg || d?.loc?.join('.') || '')
          .filter(Boolean)
          .join('; ');
      } else if (bruto && typeof bruto === 'object') {
        detalhe = [bruto.mensagem, bruto.saida].filter(Boolean).join(' ');
      }
      const status = err?.response?.status;
      setErroArquivo(
        detalhe ||
          (status
            ? `Não consegui enviar esse arquivo (erro ${status}).`
            : 'Não consegui enviar esse arquivo. Tente de novo.'),
      );
    } finally {
      setEnviandoArquivo(false);
    }
  };

  const termoAtalho =
    atalhoAberto && message.startsWith('/') ? message.slice(1) : null;

  useEffect(() => {
    if (message.startsWith('/')) {
      if (!message.includes(' ') && !message.includes('\n')) {
        setAtalhoAberto(true);
        return;
      }
    }
    setAtalhoAberto(false);
  }, [message]);

  // Fechar seletor de emoji ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(event.target as Node) &&
        emojiButtonRef.current &&
        !emojiButtonRef.current.contains(event.target as Node)
      ) {
        setShowEmojiPicker(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || isSending) return;

    setIsSending(true);
    try {
      await onSend(message.trim());
      setMessage('');
      if (inputRef.current) {
        inputRef.current.style.height = 'auto';
        inputRef.current.focus();
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Com a lista de atalhos aberta, Enter/setas pertencem a ela.
    if (termoAtalho !== null) return;

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessage(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 100) + 'px';
  };

  const handleEmojiClick = (emojiData: any) => {
    setMessage((prev) => prev + emojiData.emoji);
    setShowEmojiPicker(false);
    inputRef.current?.focus();
  };

  // O texto entra na caixa JÁ com as variáveis resolvidas e NÃO é enviado
  // sozinho: o atendente lê, ajusta e manda. É o que evita o /pix sair com
  // o nome errado.
  const aplicarResposta = (r: RespostaRapida) => {
    const texto = aplicarVariaveis(r.texto, {
      nome: clienteNome,
      telefone: clienteTelefone,
      atendente: atendenteNome,
    });
    setMessage(texto);
    setAtalhoAberto(false);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.selectionStart = el.selectionEnd = texto.length;
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 100) + 'px';
    });
  };

  return (
    // Barra de digitação em vidro e grudada embaixo: é o elemento que o
    // atendente mais usa e o único que nunca pode sair da tela.
    <div className="glass area-segura-baixo sticky bottom-0 z-10 shrink-0 rounded-none border-x-0 border-b-0 px-3 pt-3">
      {bloqueado && (
        <div className="mx-auto mb-2 flex max-w-4xl items-start gap-2 rounded-xl border border-chama/40 bg-chama/10 px-3 py-2">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-chama" />
          <div className="text-[13px] leading-snug">
            <p className="font-medium text-foreground">
              Passou de 24h desde a última mensagem do cliente
            </p>
            <p className="text-muted-foreground">
              O WhatsApp não entrega mais texto comum nesta conversa. Para
              falar com ele agora, use um modelo aprovado — ou espere ele
              escrever de novo, que reabre por mais 24h.
            </p>
          </div>
        </div>
      )}
      {fechando && !bloqueado && (
        <div className="mx-auto mb-2 flex max-w-4xl items-center gap-2 rounded-xl border border-brincadeira/40 bg-brincadeira/10 px-3 py-1.5">
          <Clock className="h-4 w-4 shrink-0 text-brincadeira" />
          <p className="text-[13px] text-foreground">
            Resta <strong>{janela?.restante_legivel}</strong> para responder
            este cliente sem precisar de modelo aprovado.
          </p>
        </div>
      )}
      {erroArquivo && (
        <div className="max-w-4xl mx-auto mb-2 text-[13px] text-destructive bg-destructive/10 rounded-lg px-3 py-2">
          {erroArquivo}
        </div>
      )}
      {/* CITAÇÃO (04/12/2026)
          O atendente clicou em "Responder" num balão. A barra fica
          presa acima do campo até ele enviar ou clicar no X — mesmo
          comportamento do WhatsApp, para não restar dúvida de que a
          próxima mensagem vai sair grudada nesta. */}
      {respondendoA && (
        <div className="max-w-4xl mx-auto mb-2 flex items-start gap-2 rounded-lg border-l-4 border-brincadeira bg-secondary dark:bg-surface-muted px-3 py-2">
          <CornerUpLeft className="h-4 w-4 shrink-0 mt-0.5 text-brincadeira" />
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold text-brincadeira">
              Respondendo {respondendoA.autor}
            </p>
            <p className="truncate text-[13px] text-muted-foreground">
              {respondendoA.preview || 'Anexo'}
            </p>
          </div>
          <button
            type="button"
            title="Cancelar resposta"
            onClick={onCancelarResposta}
            className="shrink-0 rounded p-1 text-muted-foreground hover:bg-black/5 hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {/* A BARRA, NO GESTO QUE A EQUIPE JÁ TEM NA MÃO (04/12/2026)
          Modelo: o próprio WhatsApp. Os ícones moram DENTRO da pílula do
          campo e a ação principal é um círculo destacado fora dela. Isso
          devolve largura ao texto sem esconder nada atrás de menu, e
          dispensa aprender uma barra nova: a mão já sabe onde tocar.

          Duas trocas conscientes em relação ao WhatsApp:
          · o microfone sai (o painel não grava áudio — botão que promete
            e não cumpre é pior que botão ausente);
          · no celular, o lugar do emoji é do RAIO das respostas rápidas.
            Emoji o teclado do aparelho já tem; resposta pronta, não — e é
            ela que faz a atendente despachar em segundos. */}
      <form onSubmit={handleSubmit} className="relative mx-auto flex max-w-4xl items-end gap-2">
        <input
          ref={arquivoRef}
          type="file"
          className="hidden"
          accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,video/mp4"
          onChange={handleArquivo}
        />
        <input
          ref={cameraRef}
          type="file"
          className="hidden"
          accept="image/*"
          capture="environment"
          onChange={handleArquivo}
        />

        {/* A pílula: borda e fundo ficam AQUI, não no textarea, para os
            ícones viverem dentro dela. `items-end` mantém os ícones
            colados na base quando o texto cresce para várias linhas. */}
        <div
          className={cn(
            'flex flex-1 items-end gap-0.5 rounded-2xl border border-border/70 bg-surface px-1.5 py-1 transition-colors focus-within:border-brincadeira/60',
            bloqueado && 'opacity-60'
          )}
        >
          {/* Emoji — só do tablet para cima. */}
          <Button
            ref={emojiButtonRef}
            type="button"
            variant="ghost"
            size="icon"
            title="Emoji"
            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            className={cn(
              'hidden sm:flex h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:bg-surface-muted',
              showEmojiPicker && 'bg-accent-soft text-accent-foreground'
            )}
          >
            <Smile className="h-5 w-5" />
          </Button>

          {/* Respostas rápidas: primeira coisa ao alcance do polegar. */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title="Respostas rápidas (digite / )"
            onClick={() => {
              setMessage('/');
              setAtalhoAberto(true);
              inputRef.current?.focus();
            }}
            className={cn(
              'h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:bg-surface-muted',
              termoAtalho !== null && 'bg-accent-soft text-accent-foreground'
            )}
          >
            <Zap className="h-5 w-5" />
          </Button>

          <textarea
            ref={inputRef}
            value={message}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            // No celular o texto longo era cortado no meio ("Mensagem,
            // ou / para...") e virava enigma. A dica da barra "/" fica so
            // onde ela cabe inteira.
            placeholder={
              bloqueado
                ? 'Janela de 24h encerrada — só modelo aprovado'
                : estreito
                ? 'Mensagem'
                : 'Mensagem, ou / para resposta rápida'
            }
            rows={1}
            // 16px NÃO É CAPRICHO: abaixo disso o Safari do iPhone dá zoom
            // sozinho ao focar o campo e a tela inteira salta.
            className="max-h-[120px] min-h-[36px] flex-1 resize-none self-center border-0 bg-transparent px-1 py-2 text-[16px] text-foreground outline-none placeholder:text-muted-foreground sm:text-[14px]"
            disabled={isSending || bloqueado}
          />

          <Button
            type="button"
            variant="ghost"
            size="icon"
            title={bloqueado ? 'Janela de 24h encerrada' : 'Anexar arquivo'}
            disabled={bloqueado || enviandoArquivo || !onAnexar}
            onClick={() => arquivoRef.current?.click()}
            className="h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:bg-surface-muted"
          >
            {enviandoArquivo ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Paperclip className="h-5 w-5" />
            )}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            title={bloqueado ? 'Janela de 24h encerrada' : 'Tirar foto'}
            disabled={bloqueado || enviandoArquivo || !onAnexar}
            onClick={() => cameraRef.current?.click()}
            className="h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:bg-surface-muted"
          >
            <Camera className="h-5 w-5" />
          </Button>
        </div>

        {/* ENVIAR — o círculo da marca, sempre no mesmo lugar.
            É o único elemento colorido do rodapé de propósito: numa barra
            onde tudo brilha, nada brilha. */}
        <Button
          type="submit"
          size="icon"
          disabled={!message.trim() || isSending || bloqueado}
          title="Enviar"
          className="h-11 w-11 shrink-0 rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {isSending ? (
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <Send className="h-[18px] w-[18px]" />
          )}
        </Button>

        {termoAtalho !== null && (
          <RespostaRapidaPicker
            termo={termoAtalho}
            onEscolher={aplicarResposta}
            onFechar={() => setAtalhoAberto(false)}
          />
        )}

        {showEmojiPicker && (
          <div ref={pickerRef} className="absolute bottom-full left-0 mb-2 z-50">
            <div className="bg-popover rounded-lg shadow-pop border border-border overflow-hidden">
              <EmojiPicker
                onEmojiClick={handleEmojiClick}
                width={320}
                height={400}
                skinTonesDisabled={true}
                searchDisabled={false}
                previewConfig={{ showPreview: false }}
              />
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
