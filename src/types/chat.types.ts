export interface Message {
  id: string;
  sessaoId: string;
  tipo: 'texto' | 'imagem' | 'video' | 'audio' | 'documento' | 'botao';
  conteudo: string;
  remetente: 'cliente' | 'pepper' | 'atendente';
  dataHora: string;
  metadata?: {
    nomeArquivo?: string;
    tamanho?: number;
    url?: string;
    legenda?: string;
    mimeType?: string;
    botoes?: Array<{ id: string; texto: string; acao: string }>;
  };
  respondida?: boolean;
  senderOriginal?: string;
  // Quem da equipe mandou esta mensagem, e com que perfil. Só aparece no
  // painel: o cliente recebe a mensagem e nada mais.
  atendente?: string;
  atendentePerfil?: string;
  // De qual atendimento esta mensagem veio. A conversa na tela é do
  // CONTATO inteiro; isto marca onde um atendimento terminou e o
  // seguinte começou.
  sessaoOrigem?: string;
  // Miniatura do anexo enviado pelo painel. O original foi para a Meta e
  // não ficou no servidor, então é isto que o histórico mostra.
  miniatura?: string;
  index?: number; // Índice da mensagem na lista
  // Nome/telefone de quem escreveu DENTRO de um grupo (o "contato" da
  // sessão é o grupo inteiro; isso identifica a pessoa que falou)
  remetenteNome?: string;
  remetenteTelefone?: string;
  // Resposta a um Status/story do WhatsApp, ou a uma mensagem específica
  isStatusReply?: boolean;
  referencePreview?: string;
  // wamid da mensagem no WhatsApp. É o que mandamos de volta ao backend
  // quando o atendente clica em "Responder" — sem ele não dá para citar.
  // Mensagem antiga (antes de 04/12/2026) não tem: o botão some nela.
  messageId?: string;
  // Id da mensagem citada. Pode existir SEM o preview: acontece quando o
  // cliente responde a uma mensagem anterior a 04/12/2026, que foi
  // gravada sem wamid e por isso não dá para localizar. Nesse caso a
  // barra aparece dizendo só que houve uma citação — melhor do que a
  // mensagem parecer solta.
  referenceMessageId?: string;
  // Quem escreveu a mensagem citada, para o rótulo da citação.
  referenceAutor?: 'cliente' | 'pepper' | 'atendente';
}