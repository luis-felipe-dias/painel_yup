import { RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { ThemeProvider } from "../contexts/ThemeContext";
import { ToastProvider } from "../contexts/ToastContext";
import { AuthProvider } from "../contexts/AuthContext";
import { MessageSelectionProvider } from "../contexts/MessageSelectionContext";
import { mongoInitService } from "../services/mongoInit.service";
import { router } from "../routes";
import { useEffect } from "react";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      gcTime: 5 * 60 * 1000,
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  useEffect(() => {
    // 01/12/2026 — a chamada a `inicializarAdmin()` saiu daqui.
    //
    // Ela mandava a senha do administrador do navegador para o servidor,
    // numa rota que nem existe, e para isso carregava a senha dentro do
    // código do front-end — que é público. Criar administrador é trabalho
    // do servidor, com a senha vindo do `.env` dele.
    //
    // A checagem de conexão fica: serve para avisar no console quando o
    // banco está fora, o que poupa diagnóstico às cegas.
    mongoInitService.verificarConexao().then((conectado) => {
      if (!conectado) {
        console.warn('Banco do painel não respondeu. Verifique a conexão.');
      }
    });
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MessageSelectionProvider>
              <RouterProvider router={router} />
              <ReactQueryDevtools initialIsOpen={false} />
            </MessageSelectionProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;