/**
 * Cadastra as respostas rápidas padrão da Central Yup.
 *
 *   cd /automacao-yup/painel_yup && node scripts/seed-respostas.js
 *
 * IDEMPOTENTE: pula o atalho que já existir (a coleção tem índice único
 * em `atalho`). Rodar de novo só acrescenta o que faltar — nunca sobrescreve
 * um texto que a equipe tenha ajustado na tela.
 *
 * Tom: o da marca — leve, acolhedor, direto. Sem asterisco e sem negrito,
 * decisão do Pablo em 03/12/2026 ("estou achando grosseiro"). O WhatsApp
 * renderiza o asterisco como negrito e fica pesado na tela do cliente.
 *
 * Variáveis que o painel troca sozinho no momento do envio:
 *   {primeiro_nome} {nome} {telefone} {atendente} {saudacao}
 */

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

/**
 * Lê o .env na unha, sem `dotenv`.
 *
 * O servidor não tem esse pacote instalado — o painel roda pelo PM2, que
 * injeta as variáveis por fora. Exigir uma dependência nova para rodar um
 * script de uma vez só é o tipo de coisa que trava o deploy às 19h, e o
 * formato do arquivo são seis linhas de `CHAVE=valor`: não compensa.
 */
function lerEnv(arquivo) {
  const fora = {};
  let bruto;
  try {
    bruto = fs.readFileSync(arquivo, 'utf8');
  } catch {
    return fora;
  }
  for (const linha of bruto.split(/\r?\n/)) {
    const limpa = linha.trim();
    if (!limpa || limpa.startsWith('#')) continue;
    const corte = limpa.indexOf('=');
    if (corte < 1) continue;
    const chave = limpa.slice(0, corte).trim();
    let valor = limpa.slice(corte + 1).trim();
    // Aspas são do formato do arquivo, não do valor.
    if (
      (valor.startsWith('"') && valor.endsWith('"')) ||
      (valor.startsWith("'") && valor.endsWith("'"))
    ) {
      valor = valor.slice(1, -1);
    }
    fora[chave] = valor;
  }
  return fora;
}

const env = { ...lerEnv(path.join(__dirname, '..', '.env')), ...process.env };
const URI = env.VITE_MONGODB_URI || env.MONGODB_URI;
const DB = env.MONGODB_DB || 'painel_yup';

const RESPOSTAS = [
  // ---------------------------------------------------------- Saudação
  {
    atalho: 'ola',
    titulo: 'Abertura do atendimento',
    categoria: 'Saudação',
    texto:
      '{saudacao}, {primeiro_nome}! Aqui é a {atendente}, da Papelaria Yup. ' +
      'Em que posso te ajudar hoje?',
  },
  {
    atalho: 'um-minuto',
    titulo: 'Pedir um instante',
    categoria: 'Saudação',
    texto:
      'Me dá um minutinho que eu já verifico isso para você, {primeiro_nome}.',
  },
  {
    atalho: 'voltei',
    titulo: 'Voltar depois da consulta',
    categoria: 'Saudação',
    texto: 'Voltei, {primeiro_nome}! Obrigada por esperar.',
  },
  {
    atalho: 'ainda-ai',
    titulo: 'Cliente sumiu no meio',
    categoria: 'Saudação',
    texto:
      'Oi, {primeiro_nome}! Ainda está por aí? Qualquer coisa é só me chamar ' +
      'que eu sigo daqui.',
  },

  // -------------------------------------------------------------- Loja
  {
    atalho: 'horario',
    titulo: 'Horário de atendimento',
    categoria: 'Loja',
    texto:
      'A gente atende de segunda a sexta, das 9h às 18h30, e no sábado das 9h às 13h. ' +
      'Domingo a loja fecha.',
  },
  {
    atalho: 'endereco',
    titulo: 'Endereço da loja',
    categoria: 'Loja',
    texto:
      'Estamos na Av. Salime Nacif, 222, Baixada — Manhuaçu/MG. ' +
      'Vai ser um prazer te receber por aqui!',
  },
  {
    atalho: 'pagamento',
    titulo: 'Formas de pagamento',
    categoria: 'Loja',
    texto:
      'Aceitamos dinheiro, Pix e cartão de débito e crédito. ' +
      'Qual fica melhor para você?',
  },
  {
    atalho: 'site',
    titulo: 'Site da loja',
    categoria: 'Loja',
    texto:
      'Você também encontra a gente no site: https://yupaper.com.br/ — ' +
      'dá uma olhada quando puder!',
  },

  // --------------------------------------------------------- Comercial
  {
    atalho: 'orcamento',
    titulo: 'Vou montar o orçamento',
    categoria: 'Comercial',
    texto:
      'Perfeito, {primeiro_nome}! Vou montar seu orçamento e já te mando aqui ' +
      'com os valores e a forma de entrega.',
  },
  {
    atalho: 'lista',
    titulo: 'Lista escolar',
    categoria: 'Comercial',
    texto:
      'Pode me mandar a lista por foto ou arquivo, {primeiro_nome}. ' +
      'A gente separa tudo, confere item por item e te manda o orçamento fechado.',
  },
  {
    atalho: 'sem-estoque',
    titulo: 'Produto em falta',
    categoria: 'Comercial',
    texto:
      'Esse item está em falta no momento, {primeiro_nome}. ' +
      'Posso ver uma opção parecida para você ou te avisar assim que chegar — o que prefere?',
  },
  {
    atalho: 'encomenda',
    titulo: 'Fazer encomenda',
    categoria: 'Comercial',
    texto:
      'Esse a gente consegue trazer por encomenda. ' +
      'Confirmo o prazo com o fornecedor e já te retorno com a previsão.',
  },
  {
    atalho: 'atacado',
    titulo: 'Compra em quantidade',
    categoria: 'Comercial',
    texto:
      'Para compra em quantidade a gente tem condição especial. ' +
      'Me diz quais itens e quantas unidades que eu monto a proposta para você.',
  },

  // --------------------------------------------------------- Financeiro
  {
    atalho: 'nota',
    titulo: 'Nota fiscal',
    categoria: 'Financeiro',
    texto:
      'Claro! Para emitir a nota preciso do CPF ou CNPJ e do endereço completo. ' +
      'Pode me mandar por aqui.',
  },
  {
    atalho: 'cnpj',
    titulo: 'Venda para empresa',
    categoria: 'Financeiro',
    texto:
      'Atendemos empresa com nota, sim. Me manda o CNPJ e a razão social que eu ' +
      'já encaminho para o financeiro combinar o pagamento com você.',
  },
  {
    atalho: 'comprovante',
    titulo: 'Pedir comprovante',
    categoria: 'Financeiro',
    texto:
      'Pode me enviar o comprovante por aqui, {primeiro_nome}? ' +
      'Assim que confirmar eu já libero a separação do seu pedido.',
  },
  {
    atalho: 'pago',
    titulo: 'Pagamento confirmado',
    categoria: 'Financeiro',
    texto:
      'Pagamento confirmado, {primeiro_nome}! Já estou separando seu pedido ' +
      'e te aviso assim que estiver pronto.',
  },

  // -------------------------------------------------------- Entrega
  {
    atalho: 'frete',
    titulo: 'Tabela de frete em Manhuaçu',
    categoria: 'Entrega',
    texto:
      'Entregamos em Manhuaçu com pedido a partir de R$ 30,00. ' +
      'Até R$ 69,99 o frete é R$ 12,99; de R$ 70,00 a R$ 149,99 fica R$ 6,49; ' +
      'e acima de R$ 150,00 a entrega é por nossa conta.',
  },
  {
    atalho: 'entrega-fora',
    titulo: 'Entrega em outra cidade',
    categoria: 'Entrega',
    texto:
      'Para fora de Manhuaçu a gente envia por transportadora parceira. ' +
      'Me passa seu CEP que eu calculo o frete e o prazo para você.',
  },
  {
    atalho: 'pronto',
    titulo: 'Pedido pronto para retirada',
    categoria: 'Entrega',
    texto:
      'Seu pedido já está separado e esperando por você, {primeiro_nome}! ' +
      'Pode retirar de segunda a sexta até as 18h30, ou sábado até as 13h.',
  },
  {
    atalho: 'saiu',
    titulo: 'Pedido saiu para entrega',
    categoria: 'Entrega',
    texto:
      'Seu pedido saiu para entrega, {primeiro_nome}! ' +
      'Qualquer coisa com o entregador é só me chamar por aqui.',
  },

  // -------------------------------------------------------- Serviços
  {
    atalho: 'arquivo',
    titulo: 'Pedir o arquivo para impressão',
    categoria: 'Serviços',
    texto:
      'Pode me mandar o arquivo por aqui, de preferência em PDF. ' +
      'Me diz também se é colorido ou preto e branco, e quantas cópias.',
  },
  {
    atalho: 'servico-pronto',
    titulo: 'Serviço finalizado',
    categoria: 'Serviços',
    texto:
      'Ficou pronto, {primeiro_nome}! Pode passar aqui para retirar quando quiser.',
  },

  // -------------------------------------------------------- Ouvidoria
  {
    atalho: 'desculpa',
    titulo: 'Reconhecer o problema',
    categoria: 'Ouvidoria',
    texto:
      'Sinto muito pelo transtorno, {primeiro_nome}. Isso não é o que a gente ' +
      'quer que você viva aqui com a Yup. Vou acompanhar isso pessoalmente até resolver.',
  },
  {
    atalho: 'troca',
    titulo: 'Abrir uma troca',
    categoria: 'Ouvidoria',
    texto:
      'Vamos resolver, {primeiro_nome}. Me manda uma foto do produto e, se tiver, ' +
      'o comprovante da compra. Com isso em mãos eu já encaminho a troca para você.',
  },

  // ------------------------------------------------------ Encerramento
  {
    atalho: 'mais-alguma',
    titulo: 'Antes de encerrar',
    categoria: 'Encerramento',
    texto: 'Posso te ajudar em mais alguma coisa, {primeiro_nome}?',
  },
  {
    atalho: 'ate-logo',
    titulo: 'Encerrar o atendimento',
    categoria: 'Encerramento',
    texto:
      'Obrigada pela visita, {primeiro_nome}! Leva um abraço pra família e volta sempre.',
  },
];

async function main() {
  if (!URI) {
    console.error('Sem string de conexão no .env (VITE_MONGODB_URI).');
    process.exit(1);
  }

  const cliente = new MongoClient(URI);
  await cliente.connect();
  const col = cliente.db(DB).collection('respostas_rapidas');
  await col.createIndex({ atalho: 1 }, { unique: true });

  let criadas = 0;
  let repetidas = 0;

  for (const r of RESPOSTAS) {
    const existe = await col.findOne({ atalho: r.atalho });
    if (existe) {
      repetidas += 1;
      console.log(`  = já existia  /${r.atalho}`);
      continue;
    }
    const agora = new Date().toISOString();
    await col.insertOne({
      ...r,
      ativo: true,
      criadoPor: 'Padronização',
      criadoEm: agora,
      atualizadoEm: agora,
    });
    criadas += 1;
    console.log(`  + criada      /${r.atalho.padEnd(16)} ${r.categoria}`);
  }

  console.log(
    `\n${criadas} criadas, ${repetidas} já existiam, ` +
    `${await col.countDocuments({})} no total na Central.`
  );
  await cliente.close();
}

main().catch((e) => {
  console.error('Falhou:', e.message);
  process.exit(1);
});
