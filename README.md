# Tecnews Pack — Controle de Encomendas Multi-Condomínios (Web + App Android APK)

Sistema web/mobile instalável (PWA) + **Aplicativo Android nativo (`.apk` via Capacitor)** desenvolvido para a **Tecnews Portaria Virtual** gerenciar entregas de mercadorias (Mercado Livre, Shopee, Amazon, Correios, Jadlog, Loggi, etc.) em múltiplos condomínios com:

- **Leitor de Código de Barras & QR Code:** compatível com leitores USB/Bluetooth no computador da portaria/central e câmera do celular.
- **Leitura Inteligente da Etiqueta com Google Gemini IA:** extrai automaticamente destinatário, bloco, apartamento, rastreio e transportadora direto da foto da etiqueta e faz correspondência automática (*fuzzy match*) com a base de moradores do condomínio.
- **Notificação Automática via WhatsApp (Plugável + Simulador):** dispara aviso com PIN de 4 dígitos para retirada, lembretes de encomendas paradas (>48h) e comprovante de retirada. Suporta **Simulador Local** (pronto para testes sem custo), **Meta Cloud API (Oficial)**, **Evolution API** e **Z-API**.
- **Baixa Segura na Retirada:** validação por PIN, registro de quem retirou e **assinatura digital na tela**.
- **Base Pronta para Winker:** inclui 4 condomínios e 24 moradores fictícios para testes imediatos, importação em massa via CSV/Excel e adaptador desacoplado (`server/services/winkerAdapter.ts`) pronto para conectar na API do Winker assim que as credenciais forem liberadas.

---

## Como executar o servidor localmente

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Modo produção unificado (porta única `3001` — recomendado para testar no PC e no celular Android na mesma rede Wi-Fi):
   ```bash
   npm run build
   npm start
   ```
   Acesse `http://localhost:3001` no computador (ou `http://IP-DO-SEU-PC:3001` no celular).

3. Ou modo desenvolvimento (hot-reload):
   ```bash
   npm run dev
   ```

---

## Como gerar e instalar o aplicativo Android (.APK) manualmente

O projeto já está configurado com **Capacitor** (`capacitor.config.ts` e pasta `android/`) com permissão nativa de câmera, acesso a rede local HTTP/HTTPS e botão **Servidor** no topo do app para informar o endereço da central Tecnews.

### Opção A — Gerar o `.apk` na nuvem de graça (GitHub Actions — sem instalar Android Studio no PC)
1. Crie um repositório no GitHub (pode ser **privado**) e envie esta pasta (`c:\Tecnews-IA`).
2. No GitHub, abra a aba **Actions** → clique em **Build Android APK (Tecnews Pack)** → **Run workflow**.
3. Em cerca de 3 minutos, baixe o artefato **`tecnews-pack-android-apk`** (contém o arquivo `tecnews-pack-android.apk`).
4. Envie o `.apk` para o celular Android (por WhatsApp, Drive ou cabo USB), toque no arquivo e autorize **"Instalar apps desconhecidos"**.

### Opção B — Gerar o `.apk` localmente no Windows
1. Instale o **Android Studio** (que inclui JDK 21 + Android SDK) ou **JDK 21 + Android Command-Line Tools**.
2. Atualize os arquivos web dentro do projeto Android:
   ```bash
   npm run android:sync
   ```
3. Compile o `.apk` instalável:
   ```bash
   cd android
   .\gradlew.bat assembleDebug
   ```
4. O arquivo pronto estará em:
   `android/app/build/outputs/apk/debug/app-debug.apk`

### Primeiro acesso no celular Android
1. Abra o app **Tecnews Pack** instalado no celular.
2. Ele abrirá a janela **Servidor da Central Tecnews** (ou toque no ícone **Servidor** no topo).
3. Digite o endereço do servidor — por exemplo `http://192.168.1.50:3001` (na mesma rede Wi-Fi do PC rodando `npm start`) ou seu domínio na nuvem (`https://encomendas.tecnews.com.br`).
4. Clique em **Testar Conexão** e depois em **Salvar e Conectar**.

---

## Configurando a leitura de etiquetas por IA (Google Gemini)

1. Gere sua chave de API gratuita no [Google AI Studio](https://aistudio.google.com/).
2. Abra a aba **Configurações** no aplicativo, cole a chave em **Chave da API Google Gemini**, clique em **Testar Conexão Gemini** e salve (ou defina `GEMINI_API_KEY` no arquivo `.env`).

## Configurando WhatsApp real

Por padrão, o sistema inicia no modo **Simulador Local** — todas as mensagens enviadas aparecem instantaneamente na aba **WhatsApp** simulando o celular do morador. Quando definir o provedor (**Meta Cloud API**, **Evolution API** ou **Z-API**), basta selecionar na aba **Configurações**, informar as credenciais e salvar.
