import React, { memo, useState, useRef, useEffect } from 'react';
import { Message } from '../../../types/chat.types';
import { format } from 'date-fns';
import { cn } from '../../../utils/cn';
import {
  Image as ImageIcon,
  Video,
  Music,
  FileText,
  Download,
  Printer,
  Share2,
  Bot,
  User,
  Check,
  AlertCircle,
  CheckSquare,
  Square,
  CornerUpLeft,
  Circle,
  UserCheck,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { EncaminharPopover } from "./EncaminharPopover";
import { useMessageSelection } from '../../../contexts/MessageSelectionContext';

interface MensagemItemProps {
  mensagem: Message;
  sessaoId: string;
  showCheckbox?: boolean;
  // Clique no "Responder": o pai guarda a mensagem e a barra de citação
  // aparece em cima do campo de digitação.
  onResponder?: (mensagem: Message) => void;
}

// Quem escreveu a mensagem citada, no nome que a equipe usa.
// Sem autor conhecido o rótulo é neutro: a citação veio de uma mensagem
// antiga, gravada antes de guardarmos o identificador do WhatsApp.
function nomeDoCitado(autor?: 'cliente' | 'pepper' | 'atendente'): string {
  if (autor === 'cliente') return 'Cliente';
  if (autor === 'pepper') return 'Peper';
  if (autor === 'atendente') return 'Equipe Yup';
  return 'Em resposta a';
}

const MensagemItemComponent = memo(({ mensagem, sessaoId, showCheckbox = false, onResponder }: MensagemItemProps) => {
  const [imageError, setImageError] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  
  const { mensagensSelecionadas, toggleMensagem, adicionarMensagem } = useMessageSelection();
  
  const isCliente = mensagem.remetente === "cliente";
  const isPepper = mensagem.remetente === "pepper";
  const isAtendente = mensagem.remetente === "atendente";
  const isFromMe = isAtendente || isPepper;

  const isSelected = mensagensSelecionadas.some(m => m.id === mensagem.id);

  // De onde vem a imagem do balão.
  //
  // 03/12/2026: anexo enviado pelo painel não tem `metadata.url`. O
  // original vai para a Meta e sai do nosso disco de propósito — não
  // existe URL para apontar. O que guardamos é a MINIATURA, embutida na
  // própria mensagem. Sem olhar para ela, o balão caía no fallback e
  // mostrava "Imagem indisponível" logo depois de o envio dar certo.
  const fonteImagem = mensagem.metadata?.url || mensagem.miniatura;
  // Miniatura é data URI: abrir em aba nova funciona, baixar não faz
  // sentido. Só oferecemos o clique quando há arquivo de verdade.
  const temArquivoOriginal = Boolean(mensagem.metadata?.url);

  // ============================================
  // BAIXAR COM O NOME E A EXTENSAO CERTOS (17/12/2026)
  //
  // O backend passou a devolver o tipo real do arquivo e a aceitar
  // `?nome=` para dizer como ele deve chegar no disco. Sem esse
  // parametro um .docx desce como .zip e a foto desce sem extensao -
  // era exatamente o que o Pablo estava vendo.
  //
  // A miniatura (data URI) continua de fora: ela nao tem arquivo no
  // servidor, entao nao ha o que nomear nem o que imprimir.
  // ============================================
  const nomeArquivo: string = mensagem.metadata?.nomeArquivo || "";
  const urlOriginal: string = mensagem.metadata?.url || "";
  const urlComNome = urlOriginal
    ? urlOriginal +
      (urlOriginal.includes("?") ? "&" : "?") +
      "nome=" +
      encodeURIComponent(nomeArquivo || "arquivo")
    : "";

  const abrirArquivo = () => {
    if (urlComNome) window.open(urlComNome, "_blank");
  };

  // Imprimir sem baixar antes: abre uma janela so com o arquivo e chama
  // o dialogo de impressao quando ele termina de carregar. Imagem vai
  // em <img> para caber na folha; PDF vai em <iframe>, que usa o leitor
  // do proprio navegador.
  //
  // Se o bloqueador de pop-up barrar, abre na aba mesmo: melhor o
  // atendente dar Ctrl+P na mao do que o botao nao fazer nada.
  const imprimirArquivo = (ehImagem: boolean) => {
    if (!urlComNome) return;
    const janela = window.open("", "_blank", "width=900,height=700");
    if (!janela) {
      window.open(urlComNome, "_blank");
      return;
    }
    const alvo = JSON.stringify(urlComNome);
    const corpo = ehImagem
      ? '<img src=' + alvo + ' onload="window.focus();window.print();" style="max-width:100%" />'
      : '<iframe src=' + alvo + ' style="border:0;width:100%;height:100%" ' +
        'onload="var f=this;setTimeout(function(){try{f.contentWindow.focus();f.contentWindow.print();}catch(e){window.print();}},600)"></iframe>';
    janela.document.write(
      '<!doctype html><html><head><meta charset="utf-8"><title>' +
        (nomeArquivo || "Imprimir").replace(/[<>&"]/g, "") +
        '</title><style>html,body{margin:0;height:100%}@media print{@page{margin:10mm}}</style>' +
        '</head><body>' + corpo + '</body></html>'
    );
    janela.document.close();
  };

  const getAvatar = () => {
    if (isCliente) return <User className="w-4 h-4 text-foreground" />;
    if (isPepper) return <Bot className="w-4 h-4 text-afeto" />;
    if (isAtendente) return <User className="w-4 h-4 text-afeto" />;
    return null;
  };

  const getAvatarBg = () => {
    if (isCliente) return "bg-secondary";
    if (isPepper) return "bg-brincadeira";
    if (isAtendente) return "bg-folha";
    return "bg-secondary";
  };

  const handleMediaError = (e: any) => {
    e.preventDefault?.();
    setMediaError(true);
    return false;
  };

  const handleMediaLoad = () => {
    setIsLoaded(true);
  };

  const handleToggleSelect = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleMensagem(mensagem);
  };

  const renderContent = () => {
    if (mediaError && mensagem.tipo !== 'texto' && mensagem.tipo !== 'botao') {
      return (
        <div className="flex items-center gap-3 p-3 border border-yellow-200 bg-yellow-50 dark:bg-yellow-950/20 rounded-lg max-w-[300px]">
          <AlertCircle className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />
          <div className="flex-1 min-w-0">
            <div className="text-sm text-yellow-700 dark:text-yellow-400">
              Mídia indisponível
            </div>
            {mensagem.metadata?.nomeArquivo && (
              <div className="text-xs text-yellow-600 dark:text-yellow-500">
                {mensagem.metadata.nomeArquivo}
              </div>
            )}
          </div>
          {mensagem.metadata?.url && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={abrirArquivo}
            >
              <Download className="w-4 h-4" />
            </Button>
          )}
        </div>
      );
    }

    switch (mensagem.tipo) {
      case "texto":
        return (
          <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">
            {mensagem.conteudo}
          </div>
        );
      case "imagem":
        return (
          <div className="space-y-1">
            {fonteImagem && !imageError ? (
              <img
                ref={imgRef}
                src={fonteImagem}
                alt={mensagem.metadata?.legenda || "Imagem"}
                className={cn(
                  "max-w-[300px] max-h-[400px] rounded-lg transition-opacity object-cover",
                  temArquivoOriginal && "cursor-pointer hover:opacity-95",
                  !isLoaded && "min-h-[100px] bg-gray-100 dark:bg-gray-800"
                )}
                onClick={
                  temArquivoOriginal
                    ? abrirArquivo
                    : undefined
                }
                onError={handleMediaError}
                onLoad={handleMediaLoad}
                loading="lazy"
              />
            ) : (
              <div className="flex items-center gap-3 p-3 border rounded-lg bg-surface-muted/60 max-w-[300px]">
                <ImageIcon className="w-6 h-6 text-muted-foreground" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate text-foreground">
                    {mensagem.metadata?.nomeArquivo || "Imagem indisponível"}
                  </div>
                </div>
                {mensagem.metadata?.url && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={abrirArquivo}
                  >
                    <Download className="w-4 h-4" />
                  </Button>
                )}
              </div>
            )}
            {temArquivoOriginal && !imageError && (
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Baixar imagem"
                  onClick={abrirArquivo}
                >
                  <Download className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Imprimir"
                  onClick={() => imprimirArquivo(true)}
                >
                  <Printer className="w-3.5 h-3.5" />
                </Button>
              </div>
            )}
            {mensagem.metadata?.legenda && (
              <div className="text-sm text-muted-foreground mt-1">
                {mensagem.metadata.legenda}
              </div>
            )}
          </div>
        );
      case "video":
        return (
          <div className="max-w-[300px]">
            {mensagem.metadata?.url ? (
              <video
                ref={videoRef}
                src={urlComNome}
                controls
                className={cn(
                  "rounded-lg w-full",
                  !isLoaded && "min-h-[150px] bg-gray-100 dark:bg-gray-800"
                )}
                controlsList="nodownload"
                onError={handleMediaError}
                onLoadedMetadata={handleMediaLoad}
                preload="metadata"
                playsInline
              >
                <p>Seu navegador não suporta vídeos.</p>
              </video>
            ) : (
              <div className="flex items-center gap-3 p-3 border rounded-lg bg-surface-muted/60">
                <Video className="w-6 h-6 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Vídeo indisponível</span>
              </div>
            )}
            {mensagem.metadata?.legenda && (
              <div className="text-sm text-muted-foreground mt-1">
                {mensagem.metadata.legenda}
              </div>
            )}
          </div>
        );
      case "audio":
        return (
          <div className="max-w-[300px]">
            {mensagem.metadata?.url ? (
              <audio
                ref={audioRef}
                src={urlComNome}
                controls
                className="w-full"
                onError={handleMediaError}
                onLoadedMetadata={handleMediaLoad}
                preload="metadata"
              >
                <p>Seu navegador não suporta áudio.</p>
              </audio>
            ) : (
              <div className="flex items-center gap-3 p-3 border rounded-lg bg-surface-muted/60">
                <Music className="w-6 h-6 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Áudio indisponível</span>
              </div>
            )}
            {temArquivoOriginal && (
              <div className="flex items-center gap-1 mt-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Baixar áudio"
                  onClick={abrirArquivo}
                >
                  <Download className="w-3.5 h-3.5" />
                </Button>
              </div>
            )}
          </div>
        );
      case "documento":
        return (
          <div 
            className="flex items-center gap-3 p-3 border rounded-lg bg-surface-muted/60 hover:bg-surface-muted/80 transition-colors cursor-pointer max-w-[300px]"
            onClick={abrirArquivo}
          >
            {/* 18/12/2026: icone e botoes encolheram. Em 360px de tela
                os dois botoes de 32px mais o icone de 32px nao deixavam
                largura para o nome, que saia como "Com..." - o balao
                dizia que havia um arquivo e escondia qual. */}
            <FileText className="w-6 h-6 shrink-0 text-muted-foreground" />
            <div className="flex-1 min-w-0">
              <div className="font-medium text-sm text-foreground break-words [overflow-wrap:anywhere] line-clamp-2">
                {mensagem.metadata?.nomeArquivo || "Documento"}
              </div>
              {mensagem.metadata?.tamanho && (
                <div className="text-xs text-muted-foreground">
                  {(mensagem.metadata.tamanho / 1024).toFixed(0)} KB
                </div>
              )}
            </div>
            {mensagem.metadata?.url && (
              <span className="flex shrink-0 items-center">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Baixar"
                  onClick={(e) => {
                    e.stopPropagation();
                    abrirArquivo();
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Imprimir"
                  onClick={(e) => {
                    e.stopPropagation();
                    imprimirArquivo(false);
                  }}
                >
                  <Printer className="w-3.5 h-3.5" />
                </Button>
              </span>
            )}
          </div>
        );
      case "botao":
        return (
          <div className="space-y-2">
            <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">
              {mensagem.conteudo}
            </div>
            {mensagem.metadata?.botoes && mensagem.metadata.botoes.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {mensagem.metadata.botoes.map((botao: any, index: number) => (
                  <Button
                    key={botao.id || index}
                    variant="outline"
                    size="sm"
                    className="text-sm border-brincadeira text-brincadeira-ink hover:bg-brincadeira/10"
                  >
                    {botao.texto || botao.label || "Botão"}
                  </Button>
                ))}
              </div>
            )}
          </div>
        );
      default:
        return (
          <div className="whitespace-pre-wrap break-words text-sm">
            {mensagem.conteudo}
          </div>
        );
    }
  };

  const formatTime = (dateStr: string) => {
    try {
      return format(new Date(dateStr), "HH:mm");
    } catch {
      return "00:00";
    }
  };

  return (
    <div
      className={cn(
        "flex gap-2 animate-fade-in group relative",
        isFromMe ? "justify-end" : "justify-start",
        isSelected && "bg-primary/5 rounded-lg -mx-2 px-2"
      )}
    >
      {/* Checkbox de seleção */}
      {showCheckbox && (
        <div className="flex items-center justify-center shrink-0 w-8">
          <button
            onClick={handleToggleSelect}
            className="text-muted-foreground hover:text-accent-foreground transition-colors"
          >
            {isSelected ? (
              <CheckSquare className="w-5 h-5 text-accent-foreground" />
            ) : (
              <Square className="w-5 h-5" />
            )}
          </button>
        </div>
      )}

      {!isFromMe && !showCheckbox && (
        <div className={cn("w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 overflow-hidden", getAvatarBg())}>
          {getAvatar()}
        </div>
      )}

      <div className={cn(
        "relative max-w-[65%]",
        isFromMe ? "mr-0" : "ml-0"
      )}>
        {/* Nome de quem escreveu dentro de um grupo - a sessão é o grupo
            inteiro, então sem isso não dá pra saber quem mandou cada
            mensagem */}
        {mensagem.remetenteNome && isCliente && (
          <div className="text-[11px] font-semibold text-accent-foreground mb-0.5 px-1 truncate">
            {mensagem.remetenteNome}
          </div>
        )}

        <div className={cn(
          "rounded-lg px-3.5 py-2 shadow-sm",
          // CONTRASTE (04/12/2026) — texto Noite Serena, não Toque de Afeto.
          // Medido: creme sobre o verde Folha dá 1.99:1, quando o mínimo
          // legível é 4.5:1. Na prática a frase sumia dentro da bolha, e
          // em tela de celular no sol era ilegível. Noite Serena sobre o
          // mesmo verde dá 6.52:1, e sobre o rosa da Peper dá 4.73:1 —
          // passa nos dois temas, sem sair da paleta da marca.
          isFromMe
            ? "bg-folha dark:bg-brincadeira text-noite"
            : "bg-secondary dark:bg-surface-muted text-foreground",
          isPepper && "bg-brincadeira dark:bg-brincadeira text-noite"
        )}>
          {/* Resposta a um Status/story ou a uma mensagem anterior */}
          {/* CITAÇÃO — no formato do WhatsApp (04/12/2026)
              Barra grossa à esquerda, nome de quem escreveu em cima e o
              trecho embaixo. O nome é o que faltava: ler "a gente entrega
              quinta" sem saber se quem prometeu foi a Peper ou um colega
              muda o que o atendente responde em seguida. */}
          {(mensagem.isStatusReply || mensagem.referencePreview || mensagem.referenceMessageId) && (
            <div className={cn(
              "mb-1.5 overflow-hidden rounded-md border-l-[3px] px-2 py-1 text-xs",
              isFromMe
                ? "border-white/60 bg-black/10"
                : "border-brincadeira bg-black/5 dark:bg-surface/10"
            )}>
              {mensagem.isStatusReply ? (
                <span className="flex items-center gap-1.5 italic opacity-80">
                  <Circle className="w-3 h-3 shrink-0" />
                  Resposta a um Status
                </span>
              ) : (
                <>
                  <div className={cn(
                    "mb-0.5 flex items-center gap-1 text-[11px] font-semibold",
                    isFromMe ? "opacity-90" : "text-brincadeira"
                  )}>
                    <CornerUpLeft className="h-3 w-3 shrink-0" />
                    {nomeDoCitado(mensagem.referenceAutor)}
                  </div>
                  <span className={cn(
                    "line-clamp-2 block",
                    mensagem.referencePreview ? "opacity-80" : "italic opacity-60"
                  )}>
                    {mensagem.referencePreview || 'Mensagem anterior'}
                  </span>
                </>
              )}
            </div>
          )}
          {renderContent()}

          {/* QUEM RESPONDEU — só no painel, nunca no WhatsApp do cliente.
              Numa conversa que passa por três pessoas no mesmo dia, sem
              isto é impossível saber quem prometeu o quê. A Peper se
              identifica sozinha; para ela o rótulo seria redundante. */}
          {isAtendente && mensagem.atendente && (
            <div
              className={cn(
                "text-[10px] mt-1 flex items-center gap-1",
                isFromMe ? "text-noite/70 justify-end" : "text-muted-foreground/70"
              )}
            >
              <UserCheck className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {mensagem.atendente}
                {mensagem.atendentePerfil ? ` · ${mensagem.atendentePerfil}` : ''}
              </span>
            </div>
          )}

          <div className="flex items-center justify-end gap-1 mt-1">
            <span className={cn(
              "text-[10px]",
              isFromMe ? "text-noite/70" : "text-muted-foreground/70"
            )}>
              {formatTime(mensagem.dataHora)}
            </span>
            
            {isFromMe && (
              <span className="text-[10px]">
                <Check className={cn(
                  "w-3 h-3",
                  isFromMe ? "text-noite" : "text-folha-ink"
                )} />
              </span>
            )}
          </div>
        </div>

        {/* Ações do balão - apenas se não estiver em modo de seleção */}
        {!showCheckbox && (
          <div className="absolute -top-2 -right-8 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            {/* RESPONDER (04/12/2026)
                Só aparece se a mensagem tiver wamid. Sem ele a Meta
                recusa a mensagem INTEIRA (131009) em vez de ignorar a
                citação — então é melhor não oferecer o botão do que
                deixar o atendente levar um erro na cara. Mensagem antiga
                ou vinda do canal velho não tem wamid. */}
            {onResponder && mensagem.messageId && (
              <Button
                variant="ghost"
                size="icon"
                title="Responder esta mensagem"
                className="h-7 w-7 rounded-full bg-surface dark:bg-surface-muted shadow-md hover:bg-secondary dark:hover:bg-secondary border border-border"
                onClick={() => onResponder(mensagem)}
              >
                <CornerUpLeft className="w-3.5 h-3.5 text-muted-foreground" />
              </Button>
            )}
            <EncaminharPopover
              mensagem={mensagem}
              sessaoOrigemId={sessaoId}
            >
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 rounded-full bg-surface dark:bg-surface-muted shadow-md hover:bg-secondary dark:hover:bg-secondary border border-border border-border"
                onClick={() => {}}
              >
                <Share2 className="w-3.5 h-3.5 text-muted-foreground" />
              </Button>
            </EncaminharPopover>
          </div>
        )}
      </div>

      {isFromMe && !showCheckbox && (
        <div className={cn("w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 overflow-hidden", getAvatarBg())}>
          {getAvatar()}
        </div>
      )}
    </div>
  );
});

MensagemItemComponent.displayName = 'MensagemItem';

export const MensagemItem = MensagemItemComponent;