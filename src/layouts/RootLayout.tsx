import { Outlet } from "react-router-dom";
import { useState, useEffect } from "react";
import { Sidebar } from "./components/Sidebar";
import { Header } from "./components/Header";
import { cn } from "../utils/cn";

/**
 * Estrutura do painel.
 *
 * `ambiente` pinta o fundo com manchas suaves da paleta. Ele não é
 * decoração solta: o vidro da sidebar e do header só se lê como vidro se
 * houver alguma coisa atrás para desfocar. Sobre fundo chapado, vidro
 * vira um cinza sem graça.
 *
 * A largura da sidebar vive em UMA variável CSS (`--w-sidebar`), lida
 * pelo próprio Sidebar e pelo recuo do conteúdo. Antes o valor estava
 * repetido em classe Tailwind nos dois lugares e desencontrava na
 * animação de recolher.
 */
export function RootLayout() {
  const [recolhida, setRecolhida] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // ============================================
  // MENU LARGO E LUXO DE TELA GRANDE (18/12/2026)
  //
  // A sidebar sempre soube recolher; o que faltava era ela saber QUANDO.
  // Aberta custa 248px, e nos 1366px do notebook da loja isso sai da
  // conversa, que e onde o trabalho acontece. Acima de 1400px sobra
  // largura e o menu com nome escrito vale o espaco.
  //
  // Escolha salva ganha da regra: quem recolheu ou abriu de proposito
  // nao quer o painel desfazendo isso no proximo F5.
  // ============================================
  useEffect(() => {
    const medir = () => {
      const largura = window.innerWidth;
      const mobile = largura < 768;
      setIsMobile(mobile);
      if (mobile) {
        setRecolhida(true);
        return;
      }
      let salvo: string | null = null;
      try {
        salvo = localStorage.getItem("yup:sidebar-recolhida");
      } catch {
        /* modo privado - segue pela largura */
      }
      if (salvo === null) setRecolhida(largura < 1400);
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  // Preferência de sidebar recolhida sobrevive ao F5 — o atendente que
  // trabalha em tela pequena não quer reabrir o menu toda manhã.
  useEffect(() => {
    if (isMobile) return;
    try {
      const salvo = localStorage.getItem("yup:sidebar-recolhida");
      if (salvo !== null) setRecolhida(salvo === "1");
    } catch {
      /* modo privado — segue com o padrão */
    }
  }, [isMobile]);

  const alternar = () => {
    setRecolhida((v) => {
      const novo = !v;
      try {
        if (!isMobile) localStorage.setItem("yup:sidebar-recolhida", novo ? "1" : "0");
      } catch {
        /* ignora */
      }
      return novo;
    });
  };

  return (
    <div
      className="ambiente flex h-screen overflow-hidden bg-background text-foreground"
      style={
        {
          "--w-sidebar": recolhida ? "76px" : "248px",
        } as React.CSSProperties
      }
    >
      <Sidebar collapsed={recolhida} onToggle={alternar} />

      <div className={cn("flex min-w-0 flex-1 flex-col transition-[margin] duration-300")}>
        <Header />
        <main className="min-h-0 flex-1 overflow-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
