# Pedalou - como gerar o APK de teste

Você não precisa instalar nada no computador. O GitHub compila o APK para você, de graça.

## Passo a passo

1. Crie uma conta em github.com (se ainda não tiver).
2. Clique em "New repository". Nome: `pedalou`. Deixe como Private. Clique em "Create repository".
3. Na página do repositório, clique em "uploading an existing file".
4. Extraia o zip e arraste TODO o conteúdo da pasta `pedalou-app` para a página (inclusive as pastas `www` e `.github`). Clique em "Commit changes".
   - Se a pasta `.github` não subir: clique em "Add file > Create new file", escreva o nome `.github/workflows/build-apk.yml`, cole o conteúdo do arquivo `build-apk.yml` e faça o commit.
5. Abra a aba "Actions". Aparece "Gerar APK" rodando (leva uns 5 a 8 minutos). Se não começar, clique em "Gerar APK" e depois em "Run workflow".
6. Quando ficar verde, clique na execução e, em "Artifacts", baixe `Pedalou-APK`. Dentro do zip está o `app-debug.apk`.

## Como as pessoas instalam

1. Mande o arquivo `app-debug.apk` pelo WhatsApp, Drive ou Telegram.
2. No celular Android: abrir o arquivo e permitir "instalar apps de fontes desconhecidas" quando o Android pedir.
3. Abrir o Pedalou e permitir a localização.

Observações:
- O app precisa de internet (mapa, rotas e fontes carregam online).
- Este APK é de teste. Para iPhone é preciso outro caminho (TestFlight, conta Apple paga).
- Para atualizar o app: troque o `www/index.html` no GitHub e o APK é gerado de novo.

## O que já funciona

- Mapa real (OpenStreetMap) com zoom, arrastar e alertas.
- Rotas reais de bicicleta com três opções: mais segura, equilibrada e mais rápida (serviço Valhalla, sem chave).
- Busca de endereços (Nominatim) e botão para abrir a rota no Google Maps ou Waze.
- Transições suaves entre telas.

## Banco de dados online

Alertas, comunidade, login e cadastro de oficinas e lojas (com foto) usam o Supabase. Siga o arquivo `SUPABASE-PASSO-A-PASSO.md`. Enquanto `www/config.js` estiver vazio, o app funciona em modo local.
