import axios, { AxiosInstance, AxiosError } from "axios";
import { handleError } from "./interceptors";
import { API_WHATSAPP, API_PAINEL } from "./hosts";

// 27/11/2026 — os endereços vêm de `hosts.ts`, e só de lá.
//
// Este arquivo tinha os seus próprios fallbacks, diferentes dos de
// hosts.ts: `http://localhost:3000` para o painel e o IP cru do servidor
// para o WhatsApp. Enquanto o .env existia, ninguém via a diferença — as
// variáveis VITE_ venciam os dois lados.
//
// No dia em que o .env sumiu do servidor (apagado por um pull, porque
// estava versionado), o build caiu no fallback: o painel publicado
// passou a chamar `localhost:3000`, ou seja, a máquina de QUEM ABRE a
// página. Ninguém mais conseguiu entrar, e a tela de login não dizia o
// porquê.
//
// Dois fallbacks para o mesmo endereço é um deles estar errado e você
// não saber qual. Agora é um só.
const WHATSAPP_API_URL = API_WHATSAPP;
const PAINEL_API_URL = API_PAINEL;

console.log(`🌐 WhatsApp API: ${WHATSAPP_API_URL}`);
console.log(`🌐 Painel API: ${PAINEL_API_URL}`);

// Cliente para API do WhatsApp
class WhatsAppApiClient {
  private static instance: WhatsAppApiClient;
  private client: AxiosInstance;

  private constructor() {
    this.client = axios.create({
      baseURL: WHATSAPP_API_URL,
      timeout: 30000,
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
    });

    this.setupInterceptors();
  }

  public static getInstance(): WhatsAppApiClient {
    if (!WhatsAppApiClient.instance) {
      WhatsAppApiClient.instance = new WhatsAppApiClient();
    }
    return WhatsAppApiClient.instance;
  }

  private setupInterceptors() {
    this.client.interceptors.request.use(
      (config) => {
        console.log(`📡 [WhatsApp] ${config.method?.toUpperCase()} ${config.baseURL}${config.url}`);
        // FormData NÃO pode sair como application/json.
        //
        // 03/12/2026: a instância define Content-Type: application/json
        // como padrão. Quando o header vem da instância, o axios não o
        // substitui sozinho num envio de FormData — e sem o boundary do
        // multipart o FastAPI não encontra o campo do arquivo e responde
        // 422. Foi exatamente o que o primeiro anexo levou.
        //
        // Apagar o header aqui faz o navegador escrever o
        // "multipart/form-data; boundary=..." correto.
        if (config.data instanceof FormData) {
          delete config.headers['Content-Type'];
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    this.client.interceptors.response.use(
      (response) => {
        console.log(`✅ [WhatsApp] ${response.status} ${response.config.url}`);
        return response;
      },
      (error: AxiosError) => {
        // 4xx (ex: 404 de "recurso não encontrado", 400 de validação) é
        // resposta esperada que quem chamou já sabe tratar - não é falha
        // do sistema. Logar como error() aqui inundava o console (e por
        // consequência o Pablo via isso como "erro" constante) mesmo
        // quando tudo funcionava normalmente. Só 5xx/falha de rede (sem
        // response) indica problema real no backend/conexão.
        const status = error.response?.status;
        if (status && status >= 400 && status < 500) {
          console.warn(`⚠️ [WhatsApp] ${status}:`, error.message);
        } else {
          console.error(`❌ [WhatsApp] Erro:`, error.message);
        }
        return Promise.reject(handleError(error));
      }
    );
  }

  public getClient(): AxiosInstance {
    return this.client;
  }
}

// Cliente para API do Painel (Autenticação)
class PainelApiClient {
  private static instance: PainelApiClient;
  private client: AxiosInstance;

  private constructor() {
    this.client = axios.create({
      baseURL: PAINEL_API_URL,
      timeout: 30000,
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
    });

    this.setupInterceptors();
  }

  public static getInstance(): PainelApiClient {
    if (!PainelApiClient.instance) {
      PainelApiClient.instance = new PainelApiClient();
    }
    return PainelApiClient.instance;
  }

  private setupInterceptors() {
    this.client.interceptors.request.use(
      (config) => {
        console.log(`📡 [Painel] ${config.method?.toUpperCase()} ${config.baseURL}${config.url}`);
        
        const token = localStorage.getItem("token");
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        // FormData NÃO pode sair como application/json.
        //
        // 03/12/2026: a instância define Content-Type: application/json
        // como padrão. Quando o header vem da instância, o axios não o
        // substitui sozinho num envio de FormData — e sem o boundary do
        // multipart o FastAPI não encontra o campo do arquivo e responde
        // 422. Foi exatamente o que o primeiro anexo levou.
        //
        // Apagar o header aqui faz o navegador escrever o
        // "multipart/form-data; boundary=..." correto.
        if (config.data instanceof FormData) {
          delete config.headers['Content-Type'];
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    this.client.interceptors.response.use(
      (response) => {
        console.log(`✅ [Painel] ${response.status} ${response.config.url}`);
        return response;
      },
      (error: AxiosError) => {
        // Mesmo raciocínio do client do WhatsApp: 4xx esperado (ex: rota
        // /auth/atendente/sessao/:id devolve 404 de propósito quando a
        // sessão simplesmente não tem atendente ainda, e isso acontecia a
        // cada poll de cada sessão da lista) não é erro de sistema.
        const status = error.response?.status;
        if (status && status >= 400 && status < 500) {
          console.warn(`⚠️ [Painel] ${status}:`, error.message);
        } else {
          console.error(`❌ [Painel] Erro:`, error.message);
        }
        return Promise.reject(handleError(error));
      }
    );
  }

  public getClient(): AxiosInstance {
    return this.client;
  }
}

// Exportar os clients
export const whatsappApi = WhatsAppApiClient.getInstance().getClient();
export const painelApi = PainelApiClient.getInstance().getClient();

// Manter compatibilidade com código existente
export const api = whatsappApi;