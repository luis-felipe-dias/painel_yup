import React, { useCallback, useMemo, useState, useEffect } from 'react';
import { useChat } from '../../../hooks/useChat';
import { Sessao } from '../../../types/sessoes.types';
import { Message } from '../../../types/chat.types';
import { MessageInput } from './MessageInput';
import { MensagemItem } from './MensagemItem';
import { useToast } from '../../../hooks/useToast';
import { sessoesService } from '../../../services/sessoes.service';
import { authService } from '../../../services/auth.service';
import { useAuth } from '../../../contexts/AuthContext';
import { useMessageSelection } from '../../../contexts/MessageSelectionContext';
import { cn } from '../../../utils/cn';
import { 
  ArrowLeft, 
  MoreVertical, 
  User,
  Loader2,
  ArrowDown,
  XCircle,
  Clock,
  AlertCircle,
  User as UserIcon,
  CheckSquare,
  Square,
  Share2,
  Users,
  Bot,
  ArrowRightLeft
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { EncaminharPopover } from './EncaminharPopover';
import { TransferirSetorPopover } from './TransferirSetorPopover';
import { Popover, PopoverTrigger, PopoverContent } from '../../../components/ui/Popover';

interface ConversaWindowProps {
  sessao: Sessao;
  onBack: () => void;
  onSessaoUpdated?: () => void;
  atendenteId?: string;
  atendenteNome?: string;
  // DE QUEM E A CONVERSA, DENTRO DO CABECALHO (18/12/2026)
  //
  // Vinha numa faixa propria logo acima. Funcionava, mas custava uma
  // linha inteira; com a barra do app e o cabecalho do contato eram tres
  // faixas antes da primeira mensagem - 23% da tela no celular.
  //
  // A pagina monta as pecas e passa prontas: a frase vai para a segunda
  // linha (no lugar de "Offline", que nao decide nada), os botoes para a
  // fileira de acoes, e as acoes raras para o menu de tres pontos, onde
  // tem nome escrito. Opcionais: sem elas o cabecalho e o de antes.
  estadoAtendimento?: React.ReactNode;
  acoesAtendimento?: React.ReactNode;
  itensMenuAtendimento?: React.ReactNode;
  // Abre o cadastro do contato. Abaixo de 1280px a coluna do contato nao
  // existe e o drawer so tinha um caminho: um botao na faixa que acabou
  // de sair. Agora o caminho e o proprio nome do contato, que e onde a
  // pessoa clicaria de qualquer jeito.
  onAbrirContato?: () => void;
}

export function ConversaWindow({ 
  sessao, 
  onBack, 
  onSessaoUpdated,
  atendenteId,
  atendenteNome,
  estadoAtendimento,
  acoesAtendimento,
  itensMenuAtendimento,
  onAbrirContato,
}: ConversaWindowProps) {
  const { showToast } = useToast();
  const { usuario } = useAuth();

  // Rótulo do perfil, em português e como a equipe fala. O banco guarda
  // 'admin' | 'supervisor' | 'atendente'; mostrar "admin" cru num balão
  // de conversa não diz nada a quem está lendo o histórico depois.
  const PERFIS: Record<string, string> = {
    admin: 'Administrativo',
    supervisor: 'Supervisão',
    atendente: 'Atendimento',
  };
  const perfilAtendente = usuario?.tipo ? PERFIS[usuario.tipo] || usuario.tipo : undefined;
  const [isCanceling, setIsCanceling] = useState(false);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [isDevolvendo, setIsDevolvendo] = useState(false);
  const [podeCancelar, setPodeCancelar] = useState({ pode: false, motivo: '' });
  const [tempoRestante, setTempoRestante] = useState(0);
  const [atendenteAtual, setAtendenteAtual] = useState<string | null>(atendenteNome || null);
  const [atendenteIdAtual, setAtendenteIdAtual] = useState<string | null>(atendenteId || null);
  const [modoSelecao, setModoSelecao] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  // CITAÇÃO (04/12/2026): mensagem que o atendente clicou para responder.
  // Vive aqui porque duas pontas precisam dela — a barra em cima do campo
  // de digitação e o envio, que manda o wamid junto.
  const [respondendoA, setRespondendoA] = useState<
    { messageId: string; preview: string; autor: string } | null
  >(null);
  
  const { mensagensSelecionadas, limparSelecao } = useMessageSelection();
  
  const {
    messages,
    isLoading,
    hasNewMessages,
    newMessagesCount,
    containerRef,
    bottomRef,
    sendMessage: sendMessageBase,
    handleScroll,
    scrollToBottom,
    recarregar: recarregarMensagens
  } = useChat(sessao.id);

  // Verificar se pode cancelar
  const verificarPodeCancelar = useCallback(() => {
    const result = sessoesService.podeCancelarAtendimento(sessao);
    setPodeCancelar(result);
    
    if (!result.pode && result.motivo.includes('minutos')) {
      const match = result.motivo.match(/(\d+)/);
      if (match) {
        setTempoRestante(parseInt(match[1]));
      }
    }
  }, [sessao]);

  useEffect(() => {
    verificarPodeCancelar();
    
    const interval = setInterval(() => {
      verificarPodeCancelar();
    }, 30000);

    return () => clearInterval(interval);
  }, [verificarPodeCancelar]);

  // Registrar atendente na sessão
  useEffect(() => {
    const registrarAtendente = async () => {
      if (atendenteIdAtual && !sessao.aguardandoAtendente) {
        const success = await authService.registrarAberturaSessao(sessao.id, atendenteIdAtual);
        if (success) {
          console.log(`✅ Atendente ${atendenteAtual} registrado na sessão ${sessao.id}`);
        }
      }
    };
    
    registrarAtendente();
  }, [sessao.id, atendenteIdAtual, atendenteAtual]);

  // Desativar modo seleção ao trocar de conversa
  useEffect(() => {
    setModoSelecao(false);
    limparSelecao();
  }, [sessao.id]);

  // Função para enviar mensagem com nome do atendente
  const handleResponderMensagem = useCallback((msg: Message) => {
    if (!msg.messageId) return;
    const autor =
      msg.remetente === 'cliente'
        ? (sessao.nome || 'o cliente')
        : msg.remetente === 'pepper'
          ? 'a Peper'
          : (msg.atendente || 'a equipe');
    // Anexo não tem texto: a barra mostra "Anexo" em vez de vir vazia.
    const preview = (msg.conteudo || '').trim().slice(0, 120);
    setRespondendoA({ messageId: msg.messageId, preview, autor });
  }, [sessao.nome]);

  const handleSendMessage = useCallback(async (texto: string) => {
    if (!texto.trim()) return;
    
    try {
      if (atendenteIdAtual) {
        await authService.registrarResposta(sessao.id, atendenteIdAtual);
      }
      
      let mensagemFinal = texto;
      
      if (atendenteAtual) {
        mensagemFinal = `*${atendenteAtual} - Atendimento*\n${texto}`;
        console.log(`📝 Mensagem com identificação: ${mensagemFinal}`);
      }
      
      // O nome e o perfil vão SEPARADOS do texto, como dado da mensagem.
      // Quem lê isso é o painel; o cliente recebe só o conteúdo.
      await sendMessageBase(
        mensagemFinal,
        atendenteAtual || undefined,
        perfilAtendente,
        respondendoA
          ? { messageId: respondendoA.messageId, preview: respondendoA.preview }
          : undefined,
        atendenteIdAtual || undefined,
      );
      // Só limpa depois do envio dar certo: se falhar, a citação continua
      // na tela e o atendente tenta de novo sem remontar nada.
      setRespondendoA(null);
      
    } catch (error) {
      console.error('Erro ao enviar mensagem:', error);
      // O backend passou a devolver 502 com o motivo real quando o
      // WhatsApp recusa o envio (fora da janela de 24h, número sem
      // WhatsApp, canal errado). Mostrar "Erro ao enviar mensagem" seco
      // obriga a atendente a chamar alguém para descobrir o porquê.
      // O 409 da janela de 24h traz um objeto, não uma string: o campo
      // `detail` vem como { erro, mensagem, saida }. Jogar isso num
      // template de string imprime "[object Object]" na cara da
      // atendente, que é pior que não avisar nada.
      const bruto = (error as {
        response?: { data?: { detail?: string | { mensagem?: string; saida?: string } } };
      })?.response?.data?.detail;
      const detalhe =
        typeof bruto === 'string'
          ? bruto
          : [bruto?.mensagem, bruto?.saida].filter(Boolean).join(' ');
      showToast(detalhe ? `Não enviou: ${detalhe}` : 'Erro ao enviar mensagem', 'error');
    }
  }, [sessao.id, atendenteIdAtual, atendenteAtual, sendMessageBase, showToast, respondendoA]);

  const formatPhone = useCallback((phone: string) => {
    if (!phone) return "";
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11) {
      return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 7)}-${cleaned.slice(7)}`;
    }
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 6)}-${cleaned.slice(6)}`;
    }
    return phone;
  }, []);

  const getStatusText = useCallback(() => {
    if (sessao.aguardandoAtendente) return "Aguardando atendente...";
    if (sessao.status === "online") return "Online";
    if (sessao.status === "digitando") return "Digitando...";
    return "Offline";
  }, [sessao]);

  const handleCancelarAtendimento = useCallback(async () => {
    if (!podeCancelar.pode) {
      showToast(podeCancelar.motivo, "warning");
      return;
    }
    
    setIsCanceling(true);
    try {
      const success = await sessoesService.cancelarAtendimento(sessao.id);
      
      if (success) {
        showToast("Atendimento cancelado com sucesso!", "success");
        if (onSessaoUpdated) {
          onSessaoUpdated();
        }
      } else {
        showToast("Erro ao cancelar atendimento", "error");
      }
    } catch {
      showToast("Erro ao cancelar atendimento", "error");
    } finally {
      setIsCanceling(false);
    }
  }, [sessao.id, podeCancelar, showToast, onSessaoUpdated]);

  // Devolve a conversa para a Peper. Só aparece quando a sessão está em
  // atendimento humano - fora disso o botão não faz sentido nenhum.
  // Envia um arquivo e recarrega a conversa, para a mensagem aparecer no
  // histórico com a miniatura que o backend guardou.
  const handleAnexar = useCallback(
    async (arquivo: File, legenda: string) => {
      await sessoesService.anexarArquivo(
        sessao.id,
        arquivo,
        legenda,
        atendenteAtual || atendenteNome || 'Atendente',
        perfilAtendente,
      );
      // Mesmo caminho que o envio de texto usa para atualizar a tela: o
      // hook de mensagens recarrega e a miniatura aparece no histórico.
      await recarregarMensagens();
    },
    [sessao.id, atendenteAtual, atendenteNome, perfilAtendente, recarregarMensagens],
  );

  const handleDevolverAoBot = useCallback(async () => {
    setIsDevolvendo(true);
    try {
      const ok = await sessoesService.devolverAoBot(sessao.id);
      if (ok) {
        showToast("Conversa devolvida para a Peper", "success");
        onSessaoUpdated?.();
      } else {
        showToast("Não foi possível devolver: a conversa não está em atendimento humano", "warning");
      }
    } catch {
      showToast("Erro ao devolver a conversa para a Peper", "error");
    } finally {
      setIsDevolvendo(false);
    }
  }, [sessao.id, showToast, onSessaoUpdated]);

  // Encerra de vez - diferente de "Cancelar" (que devolve pro bot). Usado
  // quando o atendente não vai mais falar com a pessoa nesse momento.
  const handleFinalizarAtendimento = useCallback(async () => {
    setIsFinalizing(true);
    try {
      const success = await sessoesService.finalizarAtendimento(sessao.id);
      if (success) {
        showToast("Conversa finalizada", "success");
        onBack();
        if (onSessaoUpdated) onSessaoUpdated();
      } else {
        showToast("Erro ao finalizar conversa", "error");
      }
    } catch {
      showToast("Erro ao finalizar conversa", "error");
    } finally {
      setIsFinalizing(false);
    }
  }, [sessao.id, showToast, onBack, onSessaoUpdated]);

  const tempoUltimaInteracao = useMemo(() => {
    const ultima = new Date(sessao.ultimaInteracao);
    const agora = new Date();
    return Math.floor((agora.getTime() - ultima.getTime()) / (1000 * 60));
  }, [sessao]);

  // Alternar modo de seleção
  const toggleModoSelecao = useCallback(() => {
    setModoSelecao(prev => {
      if (prev) {
        limparSelecao();
      }
      return !prev;
    });
  }, [limparSelecao]);

  // Renderizar mensagens com ou sem checkbox
  const messageList = useMemo(() => {
    // A conversa mostrada é a do CONTATO, não a de uma sessão só. Quando
    // o atendimento muda, entra uma linha discreta — sem ela as mensagens
    // de ontem e as de hoje viram um bloco único e o atendente não
    // percebe onde uma coisa acabou e outra começou.
    let sessaoAnterior: string | undefined;

    return messages.flatMap((msg, i) => {
      const trocou =
        i > 0 && msg.sessaoOrigem && msg.sessaoOrigem !== sessaoAnterior;
      if (msg.sessaoOrigem) sessaoAnterior = msg.sessaoOrigem;

      const bolha = (
        <MensagemItem
          key={msg.id}
          mensagem={msg}
          sessaoId={sessao.id}
          showCheckbox={modoSelecao}
          onResponder={handleResponderMensagem}
        />
      );

      if (!trocou) return [bolha];

      return [
        <div
          key={`sep-${msg.id}`}
          className="flex items-center gap-3 my-4 select-none"
        >
          <div className="flex-1 h-px bg-border" />
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground/70">
            novo atendimento
          </span>
          <div className="flex-1 h-px bg-border" />
        </div>,
        bolha,
      ];
    });
  }, [messages, sessao.id, modoSelecao]);

  // Função para pluralizar
  const pluralizar = (count: number, singular: string, plural: string) => {
    return count === 1 ? singular : plural;
  };

  if (isLoading && messages.length === 0) {
    return (
      <div className="flex h-full items-center justify-center bg-background/35">
        <div className="text-center text-muted-foreground">
          <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin opacity-50" />
          <p className="text-sm font-light">Carregando mensagens...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-full flex-col bg-background/35">
      {/* Header */}
      {/* CABEÇALHO EM DUAS LINHAS FIXAS (04/12/2026)
          Antes era `flex-wrap` com três linhas de texto e até nove
          controles soltos. No celular ele quebrava em três faixas e comia
          a tela de conversa — e a atendente lia "Atendente: Fulano" numa
          linha só pra isso.
          Agora: avatar + nome em cima, tudo o que é contexto (status,
          telefone, quem atende) numa segunda linha de 12px, e as ações
          raras recolhidas no menu. Altura previsível, sem salto. */}
      <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 h-16 glass shrink-0 rounded-none border-x-0 border-t-0 z-10">
        <Button
          variant="ghost"
          size="icon"
          onClick={onBack}
          className="md:hidden hover:bg-surface-muted rounded-full text-accent-foreground"
        >
          <ArrowLeft className="w-5 h-5" />
        </Button>
        
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-primary to-brincadeira flex items-center justify-center shrink-0 overflow-hidden">
          {sessao.isGroup ? (
            <Users className="w-5 h-5 text-white" />
          ) : sessao.nome ? (
            <span className="text-lg font-semibold text-white">
              {sessao.nome.charAt(0).toUpperCase()}
            </span>
          ) : (
            <User className="w-5 h-5 text-white" />
          )}
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 overflow-hidden whitespace-nowrap">
            {onAbrirContato ? (
              <button
                type="button"
                onClick={onAbrirContato}
                title="Ver contato"
                // No largo a coluna do contato ja esta na tela, entao o
                // clique aqui nao tem o que abrir - vira texto comum.
                className="foco-anel truncate rounded-sm text-left font-semibold text-[15px] text-foreground hover:underline xl:pointer-events-none xl:no-underline"
              >
                {sessao.nome}
              </button>
            ) : (
              <span className="font-semibold text-[15px] text-foreground truncate">
                {sessao.nome}
              </span>
            )}
            {sessao.isGroup && (
              <span className="shrink-0 text-[10px] font-medium text-brincadeira-ink bg-brincadeira/12 px-1.5 py-0.5 rounded-full">
                Grupo
              </span>
            )}
            {sessao.iniciadaPorAtendente && (
              <span className="shrink-0 text-[10px] font-medium text-accent-foreground bg-accent/12 px-1.5 py-0.5 rounded-full">
                Iniciado pelo atendente
              </span>
            )}
          </div>
          {/* SEGUNDA LINHA — tudo o que é contexto, junto e em 12px.
              O telefone sai no celular: ocupa metade da linha e ninguém
              disca a partir dele com o dedo. Quem precisa abre o contato. */}
          {/* `whitespace-nowrap` não é detalhe: sem ele o flex quebra
              "Em atendimento" no meio e o cabeçalho ganha uma terceira
              linha de volta — exatamente o que estávamos resolvendo.
              No celular sobra só o status: o telefone ninguém disca daqui,
              e o nome de quem atende já aparece em cada bolha da conversa,
              então repetir no topo era gastar a linha inteira para dizer
              duas vezes a mesma coisa. */}
          <div className="flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-[12px] text-muted-foreground">
            {/* Quando a pagina manda o estado do atendimento, ele vem
                PRIMEIRO e o "Offline" sai de cena ate o largo: entre
                saber que ninguem assumiu e saber que o cliente nao esta
                com o WhatsApp aberto, so o primeiro muda o que fazer. */}
            {estadoAtendimento}
            {estadoAtendimento && <span className="hidden lg:inline">•</span>}
            <span className={cn(
              "w-1.5 h-1.5 shrink-0 rounded-full",
              estadoAtendimento && "hidden lg:block",
              sessao.status === "online" ? "bg-atendendo" : "bg-muted-foreground"
            )} />
            <span className={cn("truncate", estadoAtendimento && "hidden lg:inline")}>{getStatusText()}</span>
            <span className="hidden sm:inline">•</span>
            <span className="hidden sm:inline">{formatPhone(sessao.telefone)}</span>
            {atendenteAtual && (
              <>
                <span className="hidden sm:inline">•</span>
                <span className="hidden sm:flex items-center gap-1 truncate text-accent-foreground">
                  <UserIcon className="w-3 h-3 shrink-0" />
                  {atendenteAtual}
                </span>
              </>
            )}
          </div>
        </div>

        {/* AÇÕES — duas à vista, o resto no menu.
            Eram nove controles soltos disputando a mesma linha, e um
            deles (a lupa) não tinha onClick nenhum: botão morto, igual
            ao microfone da barra de digitar. O critério para ficar à
            vista é uso diário; o que é raro ou perigoso desceu para o
            menu, onde precisa de um toque a mais de propósito. */}
        <div className="flex items-center gap-1 shrink-0">

          {/* O que o cliente está esperando vem antes de qualquer botão:
              é a única informação do cabeçalho que muda a ordem da fila. */}
          {sessao.aguardandoAtendente ? (
            <span className="flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">
              <AlertCircle className="w-3 h-3" />
              <span className="hidden sm:inline">Aguardando</span>
            </span>
          ) : tempoUltimaInteracao > 0 ? (
            <span className="hidden sm:flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] text-muted-foreground">
              <Clock className="w-3 h-3" />
              {tempoUltimaInteracao}m
            </span>
          ) : null}

          {/* Pegar / Deixar / Chamar atendente. Vem da pagina. */}
          {acoesAtendimento}

          {/* Encaminhar: só existe quando há mensagem selecionada. */}
          {modoSelecao && mensagensSelecionadas.length > 0 && (
            <EncaminharPopover sessaoOrigemId={sessao.id}>
              <Button
                variant="ghost"
                size="icon"
                title="Encaminhar selecionadas"
                className="rounded-full text-accent-foreground hover:bg-surface-muted"
              >
                <Share2 className="w-5 h-5" />
              </Button>
            </EncaminharPopover>
          )}

          {/* Transferir de setor ganhou ícone próprio: estava atrás de um
              "⋯", que não diz nada sobre transferir. Com a Peper
              classificando a área sozinha, esta é a correção manual
              dela — vai ser usada todo dia. */}
          {!sessao.isGroup && (
            <TransferirSetorPopover
              sessaoId={sessao.id}
              setorAtual={sessao.setorResponsavel}
              onTransferido={() => onSessaoUpdated?.()}
            >
              <Button
                variant="ghost"
                size="icon"
                title="Transferir para outro setor"
                className="rounded-full text-accent-foreground hover:bg-surface-muted"
              >
                <ArrowRightLeft className="w-5 h-5" />
              </Button>
            </TransferirSetorPopover>
          )}

          {/* Finalizar fica à vista no desktop: é o fim normal de toda
              conversa e esconder isso foi exatamente o que te fez
              perguntar "cadê o botão de finalizar". */}
          {!sessao.isGroup && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleFinalizarAtendimento}
              disabled={isFinalizing}
              className="hidden sm:flex h-8 rounded-full px-3 text-[13px] font-medium text-muted-foreground transition-all hover:bg-destructive/10 hover:text-destructive"
              title="Encerra esta conversa. O cliente pode reabrir escrevendo de novo."
            >
              {isFinalizing ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Finalizar'}
            </Button>
          )}

          <Popover open={menuAberto} onOpenChange={setMenuAberto}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                title="Mais ações"
                className="rounded-full text-accent-foreground hover:bg-surface-muted"
              >
                <MoreVertical className="w-5 h-5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-60 p-1.5">
              <button
                type="button"
                onClick={() => { setMenuAberto(false); toggleModoSelecao(); }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[14px] text-foreground hover:bg-surface-muted"
              >
                {modoSelecao
                  ? <CheckSquare className="h-[18px] w-[18px] text-accent-foreground" />
                  : <Square className="h-[18px] w-[18px] text-muted-foreground" />}
                {modoSelecao ? 'Sair da seleção' : 'Selecionar mensagens'}
              </button>

              {sessao.statusOriginal === 'humano' && !sessao.isGroup && (
                <button
                  type="button"
                  onClick={() => { setMenuAberto(false); handleDevolverAoBot(); }}
                  disabled={isDevolvendo}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[14px] text-foreground hover:bg-surface-muted disabled:opacity-50"
                >
                  {isDevolvendo
                    ? <Loader2 className="h-[18px] w-[18px] animate-spin" />
                    : <Bot className="h-[18px] w-[18px] text-muted-foreground" />}
                  Devolver para a Peper
                </button>
              )}

              {/* Cancelar só vale dentro dos 30 min de posse; fora disso
                  o próprio botão explica quanto falta, em vez de sumir. */}
              {!sessao.isGroup && !sessao.aguardandoAtendente && (
                <button
                  type="button"
                  onClick={() => { if (podeCancelar.pode) { setMenuAberto(false); handleCancelarAtendimento(); } }}
                  disabled={isCanceling || !podeCancelar.pode}
                  title={podeCancelar.motivo}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[14px] text-destructive hover:bg-destructive/10 disabled:cursor-not-allowed disabled:text-muted-foreground disabled:hover:bg-transparent"
                >
                  {isCanceling
                    ? <Loader2 className="h-[18px] w-[18px] animate-spin" />
                    : <XCircle className="h-[18px] w-[18px]" />}
                  {podeCancelar.pode
                    ? 'Cancelar atendimento'
                    : `Cancelar (em ${Math.ceil(tempoRestante)} min)`}
                </button>
              )}

              {/* Nao lida / Tirar da Entrada / Spam: em tela estreita
                  estes nao cabem na fileira, e aqui cada um tem nome. */}
              <div onClick={() => setMenuAberto(false)}>{itensMenuAtendimento}</div>

              {/* No celular Finalizar mora aqui: é irreversível para o
                  cliente e não pode ficar ao alcance de um polegar
                  distraído no meio da conversa. */}
              {!sessao.isGroup && (
                <button
                  type="button"
                  onClick={() => { setMenuAberto(false); handleFinalizarAtendimento(); }}
                  disabled={isFinalizing}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[14px] text-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50 sm:hidden"
                >
                  {isFinalizing
                    ? <Loader2 className="h-[18px] w-[18px] animate-spin" />
                    : <XCircle className="h-[18px] w-[18px] text-muted-foreground" />}
                  Finalizar conversa
                </button>
              )}
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Indicador de modo seleção */}
      {modoSelecao && (
        <div className="bg-primary/5 border-b border-accent/20 px-4 py-2 flex items-center justify-between">
          <span className="text-sm text-accent-foreground">
            {mensagensSelecionadas.length} mensagen{mensagensSelecionadas.length !== 1 ? 's' : ''} selecionada{mensagensSelecionadas.length !== 1 ? 's' : ''}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={limparSelecao}
              className="text-muted-foreground hover:text-destructive"
            >
              Limpar seleção
            </Button>
            {mensagensSelecionadas.length > 0 && (
              <EncaminharPopover sessaoOrigemId={sessao.id}>
                <Button size="sm" className="bg-primary text-primary-foreground hover:opacity-90 gap-2">
                  <Share2 className="w-4 h-4" />
                  Encaminhar ({mensagensSelecionadas.length})
                </Button>
              </EncaminharPopover>
            )}
          </div>
        </div>
      )}

      {/* Mensagens */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="fundo-conversa flex-1 overflow-y-auto scrollbar-custom px-4 py-3"
      >
        <div className="space-y-1 max-w-4xl mx-auto">
          {messageList}
          <div ref={bottomRef} style={{ height: '1px' }} />
        </div>
      </div>

      {/* Botão "Novas mensagens" */}
      {hasNewMessages && newMessagesCount > 0 && (
        <button
          onClick={() => scrollToBottom(true)}
          className="absolute bottom-24 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm font-medium shadow-pop hover:opacity-90 transition-all duration-200 flex items-center gap-2 animate-fade-in z-10"
        >
          <ArrowDown className="w-4 h-4" />
          <span>{newMessagesCount} nova{newMessagesCount > 1 ? 's' : ''} mensagen{newMessagesCount > 1 ? 's' : ''}</span>
        </button>
      )}

      {/* Input */}
      <MessageInput
        onSend={handleSendMessage}
        onAnexar={handleAnexar}
        janela={sessao.janela}
        clienteNome={sessao.nome}
        clienteTelefone={sessao.telefone}
        atendenteNome={atendenteNome}
        respondendoA={respondendoA}
        onCancelarResposta={() => setRespondendoA(null)}
      />
    </div>
  );
}