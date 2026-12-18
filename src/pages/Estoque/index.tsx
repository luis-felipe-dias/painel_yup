import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { estoqueService } from '../../services/estoque.service';
import { metricasService } from '../../services/metricas.service';
import { ProdutoEstoque, FiltrosReposicao, EpocaEstoque } from '../../types/estoque.types';
import { useToast } from '../../hooks/useToast';
import { useDebounce } from '../../hooks/useDebounce';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { TableWrapper } from '../../components/ui/TableWrapper';
import { CardList, CardItem, CardRow } from '../../components/ui/CardList';
import {
  Search,
  RefreshCw,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Package,
  TrendingUp,
  Building2,
  Warehouse,
  Home,
  RefreshCw as RefreshIcon,
  ArrowUpDown,
  FolderTree,
  Lock,
  Store,
  Eye,
  ChevronRight
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { FiltroMenu, FiltroToggle } from '../../components/ui/FiltroChip';
import { FotoProduto } from "../../components/FotoProduto";

const getEpocaSelecionada = (): EpocaEstoque => {
  return (localStorage.getItem('epoca_estoque') as EpocaEstoque) || 'dia_a_dia';
};

type OrdemTipo = 'alfabetica_asc' | 'alfabetica_desc' | 'preco_asc' | 'preco_desc';
type ClasseFiltro = 'todos' | 'critico' | 'precisa_repor' | 'estoque_ok';
type DepositoFiltro = 'todos' | 'controle_geral' | 'deposito_loja' | 'casa_velha';

/**
 * A ÁRVORE DE CATEGORIAS DO OLIST, LIDA DE UM CAMPO DE TEXTO.
 *
 * O Olist guarda categoria em árvore e devolve o caminho numa string só,
 * separado por ">>" — "PAPELARIA >> CADERNOS >> BROCHURÃO". Nem todo
 * cadastro tem caminho completo: produto categorizado direto na raiz vem
 * só "PAPELARIA", e espelho antigo pode ter gravado apenas o nome da
 * folha.
 *
 * Esta função não tenta adivinhar: devolve os níveis na ordem em que
 * vieram. Sem caminho, a lista tem um item só. Quem decide até onde ir é
 * quem chama — ver MAX_NIVEIS_CATEGORIA.
 *
 * Aceita ">>" e ">" porque os dois aparecem conforme a versão da API, e
 * uma tela de reposição não pode depender disso.
 */
function partesCategoria(categoria?: string | null): string[] {
  const bruto = (categoria || '').trim();
  if (!bruto) return [];
  return bruto
    .split(/\s*>>\s*|\s*>\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Quantos seletores no máximo.
 *
 * A árvore real tem até quatro níveis ("PAPELARIA >> ESCOLAR >> Cadernos
 * e Fichários >> Caderno Brochura"), mas quatro caixas lado a lado comem
 * a barra inteira e ninguém desce tão fundo para repor estoque.
 *
 * Com três o filtro continua pegando TUDO que está abaixo, porque ele
 * compara o começo do caminho: escolher "Cadernos e Fichários" traz
 * Brochura, Cadernetas e o resto junto. Nada fica inalcançável — só não
 * se gasta uma caixa para separar o que não precisa ser separado.
 */
const MAX_NIVEIS_CATEGORIA = 3;

/** Valor do seletor para "produto sem categoria nenhuma". */
const SEM_CATEGORIA = '__sem_categoria__';

const ProdutoRow = React.memo(({ 
  produto, 
  isExpanded, 
  isSincronizando,
  epocaSelecionada,
  onToggleExpand,
  onSincronizar,
  onAmpliarFoto
}: any) => {
  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('pt-BR', { 
      style: 'currency', 
      currency: 'BRL' 
    }).format(price);
  };

  const jaSincronizado = produto.sincronizado && produto.tiny?.id;
  const getRowBgColor = () => {
    if (produto.prioridade === 'CRITICO') {
      return 'bg-red-100/90 dark:bg-red-900/40 hover:bg-red-200/90 dark:hover:bg-red-800/50 border-l-4 border-red-600';
    }
    if (produto.prioridade === 'PRECISA_REPOR') {
      return 'bg-yellow-100/90 dark:bg-yellow-900/40 hover:bg-yellow-200/90 dark:hover:bg-yellow-800/50 border-l-4 border-yellow-600';
    }
    return 'bg-green-50/80 dark:bg-green-950/30 hover:bg-green-100/80 dark:hover:bg-green-900/40 border-l-4 border-green-500';
  };

  return (
    <>
      <tr 
        className={cn(
          "cursor-pointer transition-colors text-sm",
          getRowBgColor()
        )}
        onClick={() => onToggleExpand(produto.codigo)}
      >
        <td className="px-2 md:px-4 py-2 md:py-3 font-mono text-foreground">
          {produto.codigo}
        </td>
        <td className="px-2 md:px-4 py-2 md:py-3 text-foreground">
          <div className="flex items-center gap-2.5">
            {/* 18/12/2026: a miniatura era 40px e nessa altura nao se
                distingue um caderno de outro - que e exatamente o que
                se precisa ver numa lista de reposicao. Em 64px da para
                reconhecer o produto sem abrir nada, e a linha nao cresce:
                os tres depositos empilhados ao lado ja pedem mais que
                isso de altura.

                O clique amplia. O `stopPropagation` e obrigatorio: o
                clique na linha expande o produto, e sem isso ver a foto
                abriria a linha junto. */}
            <span onClick={(e) => e.stopPropagation()} className="shrink-0">
              <FotoProduto
                url={produto.foto}
                descricao={produto.descricao}
                className="h-16 w-16"
                onAmpliar={onAmpliarFoto}
              />
            </span>
            <div className="line-clamp-2 max-w-[120px] md:max-w-xs" title={produto.descricao}>
              {produto.descricao}
            </div>
          </div>
        </td>
        <td className="px-2 md:px-4 py-2 md:py-3 text-muted-foreground font-mono text-xs">
          {produto.gtin || '-'}
        </td>
        <td className="px-2 md:px-4 py-2 md:py-3 text-center">
          <div className="flex flex-col items-center gap-0.5 text-xs md:text-sm">
            <span className="flex items-center gap-1 text-foreground">
              <Building2 className="w-3 h-3 text-primary" />
              {produto.estoque['Controle Geral'] || 0}
            </span>
            <span className="flex items-center gap-1 text-foreground">
              <Warehouse className="w-3 h-3 text-folha-ink" />
              {produto.estoque['Deposito Loja'] || 0}
            </span>
            <span className="flex items-center gap-1 text-foreground">
              <Home className="w-3 h-3 text-brincadeira-ink" />
              {produto.estoque['Casa Velha'] || 0}
            </span>
            {(produto.totalReservado || 0) > 0 && (
              <span
                className="flex items-center gap-1 text-[10px] text-muted-foreground"
                title="Reservado (pedido em aberto no Tiny) - não conta como disponível"
              >
                <Lock className="w-2.5 h-2.5" />
                {produto.totalReservado} reservado{produto.totalReservado === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </td>
        <td className="px-2 md:px-4 py-2 md:py-3 text-center text-sm font-semibold text-foreground">
          {produto.estoqueMinimoCalculado || 0}
        </td>
        <td className="px-2 md:px-4 py-2 md:py-3 text-center text-sm font-semibold">
          <span className={cn(
            produto.necessidadeRepor > 0 ? "text-chama-ink" : "text-folha-ink"
          )}>
            {produto.necessidadeRepor || 0}
          </span>
        </td>
        <td className="px-2 md:px-4 py-2 md:py-3 text-center">
          <div className="flex items-center justify-center gap-1 flex-wrap">
            {produto.prioridade === 'CRITICO' && (
              <span className="text-[8px] md:text-[10px] bg-red-600/20 text-red-700 dark:text-red-300 px-1 md:px-2 py-0.5 rounded-full font-bold border border-red-600/30">
                ⚠️ CRÍTICO
              </span>
            )}
            {produto.prioridade === 'PRECISA_REPOR' && (
              <span className="text-[8px] md:text-[10px] bg-yellow-600/20 text-yellow-700 dark:text-yellow-300 px-1 md:px-2 py-0.5 rounded-full font-bold border border-yellow-600/30">
                🔸 Precisa Repor
              </span>
            )}
            {produto.prioridade === 'NAO_PRECISA' && (
              <span className="text-[8px] md:text-[10px] bg-green-600/20 text-green-700 dark:text-green-300 px-1 md:px-2 py-0.5 rounded-full font-bold border border-green-600/30">
                ✅ Ok
              </span>
            )}
            {jaSincronizado ? (
              <CheckCircle className="w-3 h-3 md:w-4 md:h-4 text-folha-ink" />
            ) : (
              <XCircle className="w-3 h-3 md:w-4 md:h-4 text-chama" />
            )}
          </div>
        </td>
        <td className="px-2 md:px-4 py-2 md:py-3 text-center">
          <div className="flex items-center justify-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onSincronizar(produto.codigo);
              }}
              disabled={isSincronizando === produto.codigo}
              className={cn(
                "h-6 md:h-7 px-1.5 md:px-2 text-[9px] md:text-[11px] transition-all",
                jaSincronizado
                  ? "text-folha-ink hover:bg-folha/15"
                  : "text-chama hover:bg-chama/15"
              )}
            >
              {isSincronizando === produto.codigo ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshIcon className="w-3 h-3" />
              )}
            </Button>
            
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(produto.codigo);
              }}
              className="h-6 md:h-7 w-6 md:w-7 p-0"
            >
              {isExpanded ? (
                <ChevronUp className="w-3 h-3 md:w-4 md:h-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="w-3 h-3 md:w-4 md:h-4 text-muted-foreground" />
              )}
            </Button>
          </div>
        </td>
      </tr>
      {isExpanded && (
        <tr>
          <td colSpan={8} className="px-2 md:px-4 py-3 bg-surface-muted/60/30">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4 text-xs md:text-sm">
              <div>
                <span className="text-muted-foreground">Preço:</span>
                <span className="ml-2 font-medium text-foreground">
                  {formatPrice(produto.preco)}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Unidade:</span>
                <span className="ml-2 font-medium text-foreground">
                  {produto.unidade}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Criado:</span>
                <span className="ml-2 text-foreground">
                  {new Date(produto.criado_em).toLocaleDateString('pt-BR')}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Atualizado:</span>
                <span className="ml-2 text-foreground">
                  {new Date(produto.ultima_atualizacao).toLocaleDateString('pt-BR')}
                </span>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
});

export default function Estoque() {
  const { usuario } = useAuth();
  const { showToast } = useToast();
  
  const [produtos, setProdutos] = useState<ProdutoEstoque[]>([]);
  const [produtosFiltrados, setProdutosFiltrados] = useState<ProdutoEstoque[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSincronizando, setIsSincronizando] = useState<string | null>(null);
  const [filtros, setFiltros] = useState<FiltrosReposicao>({});
  const [epocaSelecionada, setEpocaSelecionada] = useState<EpocaEstoque>(getEpocaSelecionada);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [ordenacao, setOrdenacao] = useState<OrdemTipo>('alfabetica_asc');
  const [classeFiltro, setClasseFiltro] = useState<ClasseFiltro>('todos');
  const [depositoFiltro, setDepositoFiltro] = useState<DepositoFiltro>('todos');
  // ============================================
  // FILTRO POR CATEGORIA, EM CASCATA (18/12/2026, pedido do Pablo)
  //
  // Sao 12.730 produtos numa lista so. Buscar por nome acha UM item; para
  // trabalhar uma frente inteira - "o que esta critico em papelaria" -
  // nao havia caminho nenhum.
  //
  // No Olist a categoria e ARVORE e o backend ja grava o caminho inteiro
  // num campo de texto, separado por ">>". Conferido na API em 18/12:
  //
  //   37355 -> "BRINQUEDOS >> BONECAS >> Bonecas"
  //   37743 -> "PAPELARIA >> ESCOLAR >> Cadernos e Financios >> Cadernetas e Mini"
  //
  // Ou seja: quatro niveis, nao dois. Por isso o filtro e uma cascata e
  // nao um par de caixas - cada seletor mostra o que existe DENTRO do que
  // ja foi escolhido, e o filtro compara o comeco do caminho, entao parar
  // no nivel 2 traz tudo o que esta abaixo.
  //
  // `partesCategoria` aceita ">>" e ">" e aguenta cadastro sem caminho
  // nenhum (so o nome da folha): nesse caso ele vira o unico nivel. A
  // tela nao quebra se um produto vier fora do padrao.
  // ============================================
  // O caminho escolhido, um item por nível: ["PAPELARIA", "ESCOLAR"].
  // Vazio = todas as categorias.
  const [caminhoFiltro, setCaminhoFiltro] = useState<string[]>([]);
  // Foto aberta em tamanho grande. Null = nenhuma.
  const [fotoAmpliada, setFotoAmpliada] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(20);
  const [ultimaAtualizacaoLive, setUltimaAtualizacaoLive] = useState<Date | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
      setVisibleCount(window.innerWidth < 768 ? 10 : 50);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const isAdmin = usuario?.tipo === 'admin';
  const debouncedBusca = useDebounce(filtros.busca || '', 300);

  useEffect(() => {
    const handleStorageChange = () => {
      setEpocaSelecionada(getEpocaSelecionada());
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const carregarProdutos = useCallback(async (forceRefresh: boolean = false) => {
    if (forceRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    
    try {
      const data = await estoqueService.buscarProdutosReposicao(forceRefresh, epocaSelecionada);
      setProdutos(data);
      setVisibleCount(isMobile ? 10 : 50);
    } catch (error) {
      showToast('Erro ao carregar produtos', 'error');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [epocaSelecionada, showToast, isMobile]);

  // Atualização em tempo real: o backend recebe o webhook do Tiny + roda os
  // jobs automáticos e a gente só escuta o que mudou - sem F5, sem resetar
  // filtro/scroll/linha expandida (só troca os produtos que mudaram).
  useEffect(() => {
    const cancelar = estoqueService.assinarAtualizacoes((produtosAtualizados) => {
      setProdutos(produtosAtualizados);
      setUltimaAtualizacaoLive(new Date());
    });
    return cancelar;
  }, []);

  // Manda um retrato do dia pra página de Métricas poder mostrar se a
  // reposição está melhorando (menos crítico/precisa repor) ou piorando ao
  // longo do tempo. Sempre a partir de "produtos" (lista completa, sem os
  // filtros de busca/classe/depósito da tela) e no máximo 1x por dia - o
  // backend também deduplica por data, isso aqui só evita chamada à toa.
  useEffect(() => {
    if (produtos.length === 0) return;
    const hojeChave = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem('estoque_snapshot_enviado') === hojeChave) return;

    const criticos = produtos.filter(p => p.prioridade === 'CRITICO').length;
    const precisaRepor = produtos.filter(p => p.prioridade === 'PRECISA_REPOR').length;
    const estoqueOk = produtos.filter(p => p.prioridade === 'NAO_PRECISA').length;

    metricasService
      .enviarSnapshotEstoque({ criticos, precisaRepor, estoqueOk, total: produtos.length })
      .then(() => localStorage.setItem('estoque_snapshot_enviado', hojeChave));
  }, [produtos]);

  useEffect(() => {
    let filtrados = estoqueService.filtrarProdutos(produtos, filtros);
    
    if (classeFiltro !== 'todos') {
      filtrados = filtrados.filter(p => {
        if (classeFiltro === 'critico') return p.prioridade === 'CRITICO';
        if (classeFiltro === 'precisa_repor') return p.prioridade === 'PRECISA_REPOR';
        if (classeFiltro === 'estoque_ok') return p.prioridade === 'NAO_PRECISA';
        return true;
      });
    }

    if (caminhoFiltro.length > 0) {
      filtrados = filtrados.filter(p => {
        const partes = partesCategoria(p.categoria);
        if (caminhoFiltro[0] === SEM_CATEGORIA) return partes.length === 0;
        // Compara o COMEÇO do caminho: escolher "Cadernos e Fichários"
        // traz tudo o que está abaixo dele, em qualquer profundidade.
        for (let k = 0; k < caminhoFiltro.length; k++) {
          if (partes[k] !== caminhoFiltro[k]) return false;
        }
        return true;
      });
    }

    if (depositoFiltro !== 'todos') {
      filtrados = filtrados.filter(p => {
        if (depositoFiltro === 'controle_geral') return (p.estoque['Controle Geral'] || 0) > 0;
        if (depositoFiltro === 'deposito_loja') return (p.estoque['Deposito Loja'] || 0) > 0;
        if (depositoFiltro === 'casa_velha') return (p.estoque['Casa Velha'] || 0) > 0;
        return true;
      });
    }
    
    filtrados = ordenarProdutos(filtrados);
    setProdutosFiltrados(filtrados);
    setVisibleCount(isMobile ? 10 : 50);
  }, [filtros, produtos, ordenacao, classeFiltro, depositoFiltro, caminhoFiltro, isMobile]);

  useEffect(() => {
    carregarProdutos();
  }, [epocaSelecionada]);

  // Esc fecha a foto ampliada. Só escuta enquanto há foto aberta.
  useEffect(() => {
    if (!fotoAmpliada) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFotoAmpliada(null);
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [fotoAmpliada]);

  useEffect(() => {
    if (!loadMoreRef.current) return;
    
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && visibleCount < produtosFiltrados.length) {
          setVisibleCount(prev => Math.min(prev + (isMobile ? 10 : 30), produtosFiltrados.length));
        }
      },
      { threshold: 0.1, rootMargin: '100px' }
    );
    
    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [produtosFiltrados.length, visibleCount, isMobile]);

  const ordenarProdutos = useCallback((lista: ProdutoEstoque[]): ProdutoEstoque[] => {
    const sorted = [...lista];
    const prioridadeOrder = { 'CRITICO': 0, 'PRECISA_REPOR': 1, 'NAO_PRECISA': 2 };
    sorted.sort((a, b) => {
      const priorA = prioridadeOrder[a.prioridade || 'NAO_PRECISA'] ?? 2;
      const priorB = prioridadeOrder[b.prioridade || 'NAO_PRECISA'] ?? 2;
      if (priorA !== priorB) return priorA - priorB;
      return 0;
    });
    
    switch (ordenacao) {
      case 'alfabetica_asc':
        sorted.sort((a, b) => {
          const priorA = prioridadeOrder[a.prioridade || 'NAO_PRECISA'] ?? 2;
          const priorB = prioridadeOrder[b.prioridade || 'NAO_PRECISA'] ?? 2;
          if (priorA !== priorB) return 0;
          return a.descricao.localeCompare(b.descricao);
        });
        break;
      case 'alfabetica_desc':
        sorted.sort((a, b) => {
          const priorA = prioridadeOrder[a.prioridade || 'NAO_PRECISA'] ?? 2;
          const priorB = prioridadeOrder[b.prioridade || 'NAO_PRECISA'] ?? 2;
          if (priorA !== priorB) return 0;
          return b.descricao.localeCompare(a.descricao);
        });
        break;
      case 'preco_asc':
        sorted.sort((a, b) => {
          const priorA = prioridadeOrder[a.prioridade || 'NAO_PRECISA'] ?? 2;
          const priorB = prioridadeOrder[b.prioridade || 'NAO_PRECISA'] ?? 2;
          if (priorA !== priorB) return 0;
          return (a.preco || 0) - (b.preco || 0);
        });
        break;
      case 'preco_desc':
        sorted.sort((a, b) => {
          const priorA = prioridadeOrder[a.prioridade || 'NAO_PRECISA'] ?? 2;
          const priorB = prioridadeOrder[b.prioridade || 'NAO_PRECISA'] ?? 2;
          if (priorA !== priorB) return 0;
          return (b.preco || 0) - (a.preco || 0);
        });
        break;
      default: break;
    }
    return sorted;
  }, [ordenacao]);

  const handleSincronizar = async (codigo: string) => {
    setIsSincronizando(codigo);
    try {
      const result = await estoqueService.sincronizarProduto(codigo);
      if (result.success) {
        showToast(`Produto ${codigo} sincronizado!`, 'success');
        await carregarProdutos(true);
      } else {
        showToast(`Erro ao sincronizar ${codigo}`, 'error');
      }
    } catch (error) {
      showToast(`Erro ao sincronizar ${codigo}`, 'error');
    } finally {
      setIsSincronizando(null);
    }
  };

  const toggleExpand = (codigo: string) => {
    setExpandedRows(prev => {
      const newSet = new Set(prev);
      if (newSet.has(codigo)) newSet.delete(codigo);
      else newSet.add(codigo);
      return newSet;
    });
  };

  // Contagens sobre a lista COMPLETA, nao sobre a ja filtrada: o numero
  // ao lado de cada nome tem que dizer quantos existem, senao ele muda
  // conforme a propria escolha e vira numero sem sentido.
  // Um seletor por nível já escolhido, mais o próximo. Cada lista sai do
  // que EXISTE embaixo do que já foi escolhido - categoria nova no Olist
  // aparece sozinha, categoria sem produto nenhum não ocupa espaço.
  //
  // A contagem é de quantos produtos existem naquele galho, e não do que
  // sobrou dos outros filtros da tela: número que muda conforme a própria
  // escolha é número que não se pode usar para decidir nada.
  const niveisCategoria = useMemo(() => {
    const niveis: { valor: string; nome: string; total: number }[][] = [];

    for (let i = 0; i <= caminhoFiltro.length && i < MAX_NIVEIS_CATEGORIA; i++) {
      const prefixo = caminhoFiltro.slice(0, i);
      const conta = new Map<string, number>();
      let sem = 0;

      for (const p of produtos) {
        const partes = partesCategoria(p.categoria);
        if (partes.length === 0) { if (i === 0) sem += 1; continue; }
        let bate = true;
        for (let k = 0; k < prefixo.length; k++) {
          if (partes[k] !== prefixo[k]) { bate = false; break; }
        }
        if (!bate) continue;
        const nome = partes[i];
        if (!nome) continue;
        conta.set(nome, (conta.get(nome) || 0) + 1);
      }

      const lista = Array.from(conta.entries())
        .sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
        .map(([nome, total]) => ({ valor: nome, nome, total }));

      // "Sem categoria" só no primeiro seletor, e com a contagem à vista:
      // se esse número estiver grande o problema não é o filtro, é o
      // cadastro, e isso tem que aparecer em vez de ficar escondido.
      if (i === 0 && sem > 0) {
        lista.push({ valor: SEM_CATEGORIA, nome: 'Sem categoria', total: sem });
      }
      if (lista.length === 0) break;
      niveis.push(lista);
    }

    return niveis;
  }, [produtos, caminhoFiltro]);

  // Trocar um nível descarta os de baixo: "ESCOLAR" não existe dentro de
  // BRINQUEDOS, e manter a escolha antiga deixaria a lista vazia sem
  // motivo aparente - o atendente acharia que não tem produto.
  const escolherNivel = useCallback((indice: number, valor: string) => {
    setCaminhoFiltro((atual) =>
      valor === 'todas' ? atual.slice(0, indice) : [...atual.slice(0, indice), valor]
    );
  }, []);

  const visibleProdutos = useMemo(() => produtosFiltrados.slice(0, visibleCount), [produtosFiltrados, visibleCount]);

  const stats = useMemo(() => {
    const criticos = produtosFiltrados.filter(p => p.prioridade === 'CRITICO').length;
    const precisaRepor = produtosFiltrados.filter(p => p.prioridade === 'PRECISA_REPOR').length;
    const estoqueOk = produtosFiltrados.filter(p => p.prioridade === 'NAO_PRECISA').length;
    return { total: produtosFiltrados.length, criticos, precisaRepor, estoqueOk };
  }, [produtosFiltrados]);

  const renderMobileCard = (produto: ProdutoEstoque) => {
    const getPriority = () => {
      if (produto.prioridade === 'CRITICO') return 'critico';
      if (produto.prioridade === 'PRECISA_REPOR') return 'precisa_repor';
      return 'ok';
    };

    return (
      <CardItem key={produto.codigo} priority={getPriority()}>
        <div className="flex items-start justify-between gap-2.5">
          {/* No celular nao havia foto NENHUMA - so codigo e descricao.
              Num caderno "A5 capa protetora flor" a foto e o que diz se
              e o certo, e quem esta no deposito com o telefone na mao e
              justamente quem menos pode abrir o Olist para conferir. */}
          <span onClick={(e) => e.stopPropagation()} className="shrink-0">
            <FotoProduto
              url={produto.foto}
              descricao={produto.descricao}
              className="h-14 w-14"
              onAmpliar={setFotoAmpliada}
            />
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold text-foreground">
                #{produto.codigo}
              </span>
              {produto.prioridade === 'CRITICO' && (
                <span className="text-[10px] bg-red-600/20 text-red-700 px-1.5 py-0.5 rounded-full font-bold">⚠️</span>
              )}
            </div>
            <div className="text-sm text-foreground line-clamp-2 mt-0.5">
              {produto.descricao}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5 font-mono">
              GTIN: {produto.gtin || 'N/A'}
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleSincronizar(produto.codigo)}
            disabled={isSincronizando === produto.codigo}
            className="h-8 w-8 p-0 ml-2 shrink-0"
          >
            {isSincronizando === produto.codigo ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshIcon className="w-4 h-4 text-chama" />
            )}
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-1 mt-2 text-sm">
          <div className="flex items-center gap-1">
            <Building2 className="w-3 h-3 text-primary" />
            <span className="text-foreground">{produto.estoque['Controle Geral'] || 0}</span>
          </div>
          <div className="flex items-center gap-1">
            <Warehouse className="w-3 h-3 text-folha-ink" />
            <span className="text-foreground">{produto.estoque['Deposito Loja'] || 0}</span>
          </div>
          <div className="flex items-center gap-1">
            <Home className="w-3 h-3 text-brincadeira-ink" />
            <span className="text-foreground">{produto.estoque['Casa Velha'] || 0}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground">Necessidade:</span>
            <span className={cn(
              "font-semibold",
              produto.necessidadeRepor > 0 ? "text-chama-ink" : "text-folha-ink"
            )}>
              {produto.necessidadeRepor || 0}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between mt-2 pt-2 border-t border-border/60/50">
          <span className="text-xs text-muted-foreground flex items-center gap-2">
            Mínimo: {produto.estoqueMinimoCalculado || 0}
            {(produto.totalReservado || 0) > 0 && (
              <span className="flex items-center gap-0.5" title="Reservado - não conta como disponível">
                <Lock className="w-2.5 h-2.5" />
                {produto.totalReservado} res.
              </span>
            )}
          </span>
          <button
            onClick={() => toggleExpand(produto.codigo)}
            className="text-xs text-primary flex items-center gap-1"
          >
            {expandedRows.has(produto.codigo) ? 'Ver menos' : 'Ver mais'}
            <ChevronDown className={cn(
              "w-3 h-3 transition-transform",
              expandedRows.has(produto.codigo) && "rotate-180"
            )} />
          </button>
        </div>

        {expandedRows.has(produto.codigo) && (
          <div className="mt-2 pt-2 border-t border-border/60/50 space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">GTIN:</span>
              <span className="font-mono">{produto.gtin || 'N/A'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Preço:</span>
              <span className="font-medium">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(produto.preco)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Unidade:</span>
              <span>{produto.unidade}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Criado:</span>
              <span>{new Date(produto.criado_em).toLocaleDateString('pt-BR')}</span>
            </div>
            {produto.tiny?.id && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tiny ID:</span>
                <span>{produto.tiny.id}</span>
              </div>
            )}
          </div>
        )}
      </CardItem>
    );
  };

  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center bg-surface-muted">
        <div className="text-center">
          <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Carregando produtos...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-surface-muted p-2 md:p-4">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2 md:gap-4 mb-2 md:mb-3">
          <div>
            <h1 className="text-lg md:text-2xl font-bold text-foreground">
              Reposição de Estoque
            </h1>
            <p className="text-xs md:text-sm text-muted-foreground">
              {stats.total} produtos exibidos
            </p>
          </div>
          
          <div className="flex items-center gap-1 md:gap-2 flex-wrap">
            <span
              className="text-[10px] md:text-xs text-folha-ink bg-folha/15 px-2 md:px-3 py-1 rounded-full flex items-center gap-1"
              title="A lista se atualiza sozinha quando o estoque muda no Tiny - não precisa dar F5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-folha animate-pulse" />
              {ultimaAtualizacaoLive
                ? `Ao vivo · ${ultimaAtualizacaoLive.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                : 'Ao vivo'}
            </span>

            <span className="text-[10px] md:text-xs text-muted-foreground bg-surface-muted px-2 md:px-3 py-1 rounded-full">
              {epocaSelecionada === 'dia_a_dia' ? '📅 Dia a Dia' : '📚 Volta às Aulas'}
            </span>

            <Button
              variant="outline"
              size="sm"
              onClick={() => carregarProdutos(true)}
              disabled={isRefreshing}
              className="gap-1 text-xs md:text-sm"
            >
              <RefreshCw className={cn("w-3 h-3 md:w-4 md:h-4", isRefreshing && "animate-spin")} />
            </Button>
          </div>
        </div>

        {/* OS NUMEROS VIRARAM O FILTRO (18/12/2026)

            Estes quatro cartoes custavam uma faixa inteira da tela para
            informar e mais nada - quem via "271 criticos" tinha que ir
            procurar outro botao, do outro lado, para ver quais eram.
            Agora o numero E o caminho: clica em CRITICO e a lista fica
            so com eles; clica de novo e volta. Mesmo espaco, mesma
            informacao, e o passo seguinte deixou de existir.

            O antigo botao "Todos" de situacao saiu junto: fazia a mesma
            coisa ciclando por clique, e ter dois botoes "Todos" lado a
            lado (situacao e deposito) confundia mais do que ajudava. */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 md:gap-2 mb-2 md:mb-3">
          {([
            { chave: 'todos', rotulo: 'Total', valor: stats.total, cor: 'text-foreground', dica: 'Mostra todos os produtos' },
            { chave: 'critico', rotulo: '🔴 CRÍTICO', valor: stats.criticos, cor: 'text-chama-ink', dica: 'Sem saldo no Controle Geral, mas com estoque em depósito' },
            { chave: 'precisa_repor', rotulo: '🟡 Precisa', valor: stats.precisaRepor, cor: 'text-chama-ink', dica: 'Abaixo do estoque mínimo' },
            { chave: 'estoque_ok', rotulo: '🟢 Ok', valor: stats.estoqueOk, cor: 'text-folha-ink', dica: 'Dentro do estoque mínimo' },
          ] as const).map((c) => (
            <button
              key={c.chave}
              type="button"
              title={c.dica}
              onClick={() => setClasseFiltro(classeFiltro === c.chave ? 'todos' : c.chave)}
              className={cn(
                "foco-anel rounded-lg md:rounded-xl border p-1.5 md:p-2 text-left transition-all",
                classeFiltro === c.chave
                  ? "border-primary bg-primary/10 ring-1 ring-primary"
                  : "border-border bg-card/80 hover:border-primary/40"
              )}
            >
              <p className="text-[10px] md:text-xs font-medium text-muted-foreground">{c.rotulo}</p>
              <p className={cn("text-base md:text-lg font-bold tnum", c.cor)}>{c.valor}</p>
            </button>
          ))}
        </div>

        {/* A BARRA DE FILTROS, TODA COM O MESMO DESENHO (18/12/2026)

            Aqui conviviam tres desenhos: pilulas que CICLAVAM a cada
            clique (sem mostrar as opcoes antes de escolher), pilulas de
            liga/desliga, e um <select> nativo - que abria BRANCO no tema
            escuro, porque a lista de um select e desenhada pelo sistema
            e nao aceita a cor da pagina.

            Agora e um tipo de controle so, em FiltroChip: pilula que
            abre um menu do proprio painel. Tudo na mesma linha, que
            encolhe e quebra sozinha quando precisa. */}
        <div className="bg-card/80 rounded-lg md:rounded-xl p-2 border border-border mb-2 md:mb-3">
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <div className="relative md:w-64 md:shrink-0">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome, código ou GTIN..."
                className="pl-7 h-8 text-xs md:text-sm"
                value={filtros.busca || ''}
                onChange={(e) => setFiltros(prev => ({ ...prev, busca: e.target.value }))}
              />
            </div>

            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {/* Categoria, em cascata: um menu por nivel ja escolhido,
                  mais o proximo. */}
              {niveisCategoria.map((opcoes, i) => (
                <FiltroMenu
                  key={i}
                  rotulo="Categoria"
                  rotuloNeutro={i === 0 ? 'Categoria: todas' : `Tudo em ${caminhoFiltro[i - 1]}`}
                  title={
                    i === 0
                      ? 'Árvore pai, como no cadastro do Olist'
                      : `Dentro de ${caminhoFiltro.slice(0, i).join(' › ')}`
                  }
                  icone={i === 0 ? <FolderTree className="h-3 w-3 shrink-0" /> : undefined}
                  valor={caminhoFiltro[i] || 'todas'}
                  opcoes={opcoes}
                  onEscolher={(v) => escolherNivel(i, v)}
                />
              ))}

              {caminhoFiltro.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCaminhoFiltro([])}
                  title="Limpar o filtro de categoria"
                  className="foco-anel rounded-full px-2 py-1 text-[11px] text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                >
                  limpar
                </button>
              )}

              <span className="hidden h-5 w-px bg-border md:block" aria-hidden />

              <FiltroMenu
                rotulo="Depósito"
                rotuloNeutro="Depósito: todos"
                valorNeutro="todos"
                title="Mostra só produtos com saldo no depósito escolhido"
                icone={<Package className="h-3 w-3 shrink-0" />}
                valor={depositoFiltro}
                opcoes={[
                  { valor: 'controle_geral', nome: 'Controle Geral', icone: <Building2 className="h-3.5 w-3.5 shrink-0" /> },
                  { valor: 'deposito_loja', nome: 'Depósito Loja', icone: <Store className="h-3.5 w-3.5 shrink-0" /> },
                  { valor: 'casa_velha', nome: 'Casa Velha', icone: <Home className="h-3.5 w-3.5 shrink-0" /> },
                ]}
                onEscolher={(v) => setDepositoFiltro(v as DepositoFiltro)}
              />

              <FiltroMenu
                rotulo="Ordem"
                rotuloNeutro="Ordem: A→Z"
                valorNeutro="alfabetica_asc"
                title="Dentro de cada situação, os críticos vêm sempre primeiro"
                icone={<ArrowUpDown className="h-3 w-3 shrink-0" />}
                valor={ordenacao}
                opcoes={[
                  { valor: 'alfabetica_desc', nome: 'Z→A' },
                  { valor: 'preco_asc', nome: 'Menor preço' },
                  { valor: 'preco_desc', nome: 'Maior preço' },
                ]}
                onEscolher={(v) => setOrdenacao(v as OrdemTipo)}
              />

              <FiltroToggle
                rotulo="Precisa repor"
                title="Só o que está abaixo do mínimo"
                ativo={Boolean(filtros.apenasRepor)}
                onAlternar={() => setFiltros(prev => ({ ...prev, apenasRepor: !prev.apenasRepor }))}
              />
              <FiltroToggle
                rotulo="Não sincronizado"
                title="Produtos que ainda não casaram com o cadastro do Olist"
                ativo={Boolean(filtros.apenasNaoSincronizados)}
                onAlternar={() => setFiltros(prev => ({ ...prev, apenasNaoSincronizados: !prev.apenasNaoSincronizados }))}
              />
            </div>
          </div>
        </div>

        <div className="hidden md:block bg-card/80 rounded-xl border border-border overflow-hidden">
          <TableWrapper>
            <table className="w-full">
              <thead className="bg-surface-muted border-b border-border sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">Código</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">Descrição</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">GTIN</th>
                  <th className="px-3 py-2 text-center text-xs font-medium text-muted-foreground">Estoques</th>
                  <th className="px-3 py-2 text-center text-xs font-medium text-muted-foreground">Mínimo</th>
                  <th className="px-3 py-2 text-center text-xs font-medium text-muted-foreground">Necessidade</th>
                  <th className="px-3 py-2 text-center text-xs font-medium text-muted-foreground">Status</th>
                  <th className="px-3 py-2 text-center text-xs font-medium text-muted-foreground">Ações</th>
                </tr>
              </thead>
              <tbody>
                {visibleProdutos.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">Nenhum produto encontrado</td></tr>
                ) : (
                  visibleProdutos.map((produto) => (
                    <ProdutoRow
                      key={produto.codigo}
                      produto={produto}
                      isExpanded={expandedRows.has(produto.codigo)}
                      isSincronizando={isSincronizando}
                      epocaSelecionada={epocaSelecionada}
                      onToggleExpand={toggleExpand}
                      onSincronizar={handleSincronizar}
                      onAmpliarFoto={setFotoAmpliada}
                    />
                  ))
                )}
              </tbody>
            </table>
          </TableWrapper>
          
          {visibleCount < produtosFiltrados.length && (
            <div ref={loadMoreRef} className="py-3 text-center text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 mx-auto animate-spin" />
              <span className="block mt-1">Carregando mais...</span>
            </div>
          )}
          
          <div className="px-4 py-2 border-t border-border text-xs text-muted-foreground text-center">
            {visibleProdutos.length} de {produtosFiltrados.length} produtos
          </div>
        </div>

        <div className="md:hidden">
          <CardList>
            {visibleProdutos.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">Nenhum produto encontrado</div>
            ) : (
              visibleProdutos.map((produto) => renderMobileCard(produto))
            )}
          </CardList>
          
          {visibleCount < produtosFiltrados.length && (
            <div ref={loadMoreRef} className="py-3 text-center text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 mx-auto animate-spin" />
              <span className="block mt-1">Carregando mais...</span>
            </div>
          )}
          
          <div className="mt-2 text-xs text-muted-foreground text-center">
            {visibleProdutos.length} de {produtosFiltrados.length} produtos
          </div>
        </div>
      </div>

      {/* A FOTO EM TAMANHO DE GENTE (18/12/2026)

          Miniatura de lista serve para RECONHECER o produto; quando a
          dúvida é entre dois parecidos, precisa ver de perto. Em vez de
          mandar abrir o Olist numa aba nova, abre aqui.

          Fecha no clique fora e no Esc — um visualizador que só fecha
          num X minúsculo é um visualizador que o atendente aprende a não
          abrir. */}
      {fotoAmpliada && (
        <div
          role="dialog"
          aria-label="Foto do produto"
          onClick={() => setFotoAmpliada(null)}
          className="fixed inset-0 z-50 grid place-items-center bg-noite/70 p-4 backdrop-blur-sm"
        >
          <img
            src={fotoAmpliada}
            alt="Foto do produto"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[90vw] rounded-lg bg-white object-contain shadow-2xl"
          />
          <button
            type="button"
            onClick={() => setFotoAmpliada(null)}
            aria-label="Fechar"
            className="foco-anel absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-surface/90 text-foreground"
          >
            <XCircle className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
