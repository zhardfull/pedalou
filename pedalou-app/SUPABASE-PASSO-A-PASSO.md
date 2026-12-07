# Ligando o Pedalou ao banco de dados (Supabase)

Tempo: uns 10 minutos. Tudo no navegador, de graça.

## 1. Criar o projeto
1. Entre em supabase.com e clique em "Start your project". Entre com sua conta do GitHub.
2. Clique em "New project". Escolha um nome (`pedalou`), crie uma senha do banco (guarde) e em Region escolha "South America (São Paulo)".
3. Clique em "Create new project" e espere uns 2 minutos.

## 2. Criar as tabelas
1. No menu da esquerda, abra "SQL Editor" e clique em "New query".
2. Abra o arquivo `supabase.sql` deste projeto, copie TUDO e cole lá.
3. Clique em "Run". Deve aparecer "Success. No rows returned".

## 3. Facilitar o login nos testes
1. Menu "Authentication" > "Sign In / Providers" (ou "Providers") > "Email".
2. Desligue "Confirm email" e salve. Assim as pessoas entram logo após criar a conta.
   (Para a versão final, o ideal é ligar de novo.)

## 4. Pegar as chaves
1. Menu "Project Settings" (engrenagem) > "API".
2. Copie o "Project URL" e a chave "anon public".
3. NUNCA use nem publique a chave "service_role".

## 5. Colocar no app
1. No seu repositório do GitHub, abra `www/config.js` e clique no lápis (editar).
2. Cole o URL e a chave entre as aspas e clique em "Commit changes".
3. Aguarde a aba Actions gerar o APK de novo e baixe o novo `Pedalou-APK`.

## 6. Testar
- Crie uma conta no app, crie um alerta no mapa, publique na comunidade e cadastre uma oficina (Manutenção > Cadastrar oficina ou loja).
- Instale o mesmo APK em outro celular e entre com outra conta: os dados aparecem lá também.
- Para ver ou apagar dados: no Supabase, menu "Table Editor".

## Observações
- A chave "anon" pode ficar no app: quem protege os dados são as regras de segurança do arquivo `supabase.sql`.
- Curtidas da comunidade ainda ficam só no aparelho.
- Plano grátis do Supabase pausa o projeto após 7 dias sem uso; é só clicar em "Restore" no painel.
