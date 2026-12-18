# estetiz

CRM pra clínica de estética: funil de leads, agenda por profissional e sala, ficha da cliente com anamnese e fotos, orçamentos, pacotes, caixa e relatórios.
Tem um link de agendamento online: a cliente escolhe o serviço e o horário sem precisar de login, e o pedido cai pra recepção aceitar ou recusar.
Funciona no computador e no celular, e continua funcionando sem internet. O que foi feito sobe sozinho quando a conexão volta.

## Do que você precisa

Três contas, todas grátis:

- **GitHub** (github.com): onde fica a sua cópia do código.
- **Supabase** (supabase.com): o banco de dados e o login.
- **Vercel** (vercel.com): onde o sistema fica no ar. Entre com a sua conta do GitHub que fica mais fácil.

Não precisa instalar nada no computador. O sistema é feito só de HTML, CSS e JavaScript, sem etapa de build.

## Passo a passo

### 1. Crie a sua cópia do repositório

1. Nesta página do GitHub, clique no botão verde **Use this template** e depois em **Create a new repository**.
2. Dê um nome (por exemplo `estetiz`), marque **Private** e clique em **Create repository**.

Pronto, agora o código é seu. É dessa cópia que o Vercel vai puxar.

### 2. Crie o banco no Supabase

1. Entre no Supabase e clique em **New project**. Escolha um nome, crie uma senha pro banco (guarde ela) e a região **South America (São Paulo)**.
2. Espere uns dois minutos até o projeto ficar pronto.
3. No menu da esquerda, abra **SQL Editor**.
4. Aqui no GitHub, abra o arquivo `supabase/setup.sql`, clique no ícone de copiar e cole tudo no SQL Editor.
5. Clique em **Run**. Tem que aparecer "Success". Se aparecer um aviso perguntando se quer mesmo rodar, confirme.

Esse arquivo cria tudo de uma vez: tabelas, regras de segurança, o agendamento online, a pasta das fotos e a atualização em tempo real entre aparelhos.

### 3. Configure o login no Supabase

1. Vá em **Authentication** e depois em **URL Configuration**.
2. Em **Site URL**, coloque o endereço do seu sistema no Vercel, tipo `https://estetiz-voce.vercel.app`.
3. Em **Redirect URLs**, clique em **Add URL** e coloque o mesmo endereço com `/**` no final, tipo `https://estetiz-voce.vercel.app/**`.
4. Ainda em **Authentication**, abra **Sign In / Providers** e desligue **Allow new users to sign up**. Assim ninguém cria conta sozinho: quem entra é só quem você cadastrar.

Ainda não tem o endereço do Vercel? Sem problema. Faça o passo 4 e depois volte aqui pra preencher os itens 2 e 3.

### 4. Coloque no ar pelo Vercel

1. No Vercel, clique em **Add New** e depois em **Project**.
2. Escolha o repositório que você criou no passo 1 e clique em **Import**.
3. Em **Framework Preset**, deixe **Other**. Não precisa mexer em Build Command nem em Output Directory.
4. Abra **Environment Variables** e cadastre estas duas (os valores estão no Supabase, em **Project Settings**):

| Nome | Onde pegar no Supabase |
| --- | --- |
| `SUPABASE_URL` | Data API, campo **Project URL** |
| `SUPABASE_ANON_KEY` | API Keys, chave **Publishable** (ou a **anon public** na aba Legacy) |

5. Clique em **Deploy** e espere terminar. No fim ele mostra o endereço do seu sistema.

Use sempre a chave pública (Publishable ou anon). A chave secreta nunca entra aqui, e se você colar ela por engano o sistema recusa e avisa na tela de entrar.

### 5. Crie o seu usuário e teste

1. No Supabase, vá em **Authentication**, depois **Users**, clique em **Add user** e em **Create new user**.
2. Coloque o seu e-mail e uma senha, deixe marcado **Auto Confirm User** e crie.
3. Abra o endereço do seu sistema e entre com esse e-mail e senha.

Toda conta criada ganha a própria clínica. No primeiro acesso ela vem cheia de clientes inventadas, pra você ver tudo funcionando. Pra testar:

- Abra a **Agenda**, crie um horário e veja ele aparecer no **Início**.
- Abra a ficha de uma cliente e envie uma foto.
- Entre com a mesma conta em outro aparelho e veja o que você mudou aparecer lá em cerca de um segundo.

Quando quiser usar de verdade, vá em **Configurações** e clique em **Começar do zero**. Isso apaga as clientes inventadas e mantém equipe, serviços e mensagens prontas.

**Agendamento online.** Em **Configurações > Agendamento online**, preencha o WhatsApp da clínica, os dias e horários de atendimento, libere pelo menos um serviço no link (com quem faz), escolha o endereço e ligue. O link fica assim: `https://seu-endereco.vercel.app/a/nome-da-clinica`. Ele só liga depois do "Começar do zero".

## Problemas comuns

**"O sistema ainda não está ligado ao banco".**
Faltou cadastrar `SUPABASE_URL` ou `SUPABASE_ANON_KEY` no Vercel, ou você cadastrou e não fez um deploy novo. O Vercel só lê as variáveis no deploy: vá em **Deployments**, clique nos três pontinhos do último e em **Redeploy**.

**"A chave em SUPABASE_ANON_KEY é a secreta".**
Você colou a chave errada. Troque pela **Publishable** (ou **anon public**) e faça o Redeploy.

**"E-mail ou senha não conferem", mas a senha está certa.**
O usuário provavelmente foi criado sem **Auto Confirm User**. No Supabase, em **Authentication > Users**, apague esse usuário e crie de novo com a opção marcada.

**"Esta conta não está ligada a nenhuma clínica".**
Acontece se o usuário foi criado antes de rodar o `setup.sql`. Rode o `setup.sql` de novo no SQL Editor: ele cria a clínica de quem ainda não tem e não apaga nada.

**Quero que mais de uma pessoa entre na mesma clínica.**
Crie o usuário da pessoa normalmente (passo 5) e rode isto no SQL Editor, trocando os dois e-mails. Todo mundo da clínica vê e mexe em tudo.

```sql
do $$
declare
  dona uuid := (select id from auth.users where email = 'dona@exemplo.com');
  nova uuid := (select id from auth.users where email = 'recepcao@exemplo.com');
  clinica uuid := (select clinica_id from public.est_membros where user_id = dona limit 1);
begin
  -- apaga a clínica vazia que a conta nova ganhou e coloca ela na clínica da dona
  delete from public.est_clinicas c
    where c.id in (select m.clinica_id from public.est_membros m where m.user_id = nova)
      and not exists (select 1 from public.est_membros o where o.clinica_id = c.id and o.user_id <> nova);
  insert into public.est_membros (clinica_id, user_id, papel) values (clinica, nova, 'equipe')
  on conflict do nothing;
end $$;
```

**Esqueci a senha.**
Ainda não tem tela de recuperar senha. Rode isto no SQL Editor, trocando o e-mail e a senha nova:

```sql
update auth.users
set encrypted_password = extensions.crypt('SenhaNova123', extensions.gen_salt('bf'))
where email = 'voce@exemplo.com';
```

**A foto não sobe.**
Confira se o `setup.sql` rodou até o fim. Ele cria a pasta `estetiz-fotos` no Storage. As fotos são reduzidas antes de subir e têm limite de 2 MB.

**O sistema ficou fora do ar depois de uns dias sem usar.**
No plano grátis o Supabase pausa o projeto depois de uma semana parado. Entre no painel, abra o projeto e clique em **Restore**.

## Licença

Uso pessoal para membros da Dinastia. Leia o arquivo `LICENSE`.
