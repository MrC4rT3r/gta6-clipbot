# App do TikTok (ViceCityMoments Uploader)

Site pequeno, alojado de graça na **Cloudflare Workers**, que usa a API oficial do TikTok
(Login Kit + Content Posting API). Serve para:
1. gravar o vídeo de demonstração que o TikTok exige na revisão da app;
2. publicar vídeos no teu TikTok pelo site (com pré-visualização e consentimento);
3. depois de aprovado, tirar a chave (`/admin`) para o bot publicar.

Tudo se faz no browser, sem instalar nada.

---

## 1. Criar o site na Cloudflare (grátis)

1. Cria conta em https://dash.cloudflare.com/sign-up
2. No menu, **Workers & Pages → Create → Create Worker**.
3. Nome: `vicecitymoments` → **Deploy**.
4. Carrega em **Edit code**, apaga o código que lá está, cola o conteúdo de `worker.js` (deste repositório) e carrega em **Deploy**.
5. Fica com um endereço do tipo `https://vicecitymoments.O-TEU-NOME.workers.dev`. É este o endereço da app.

## 2. Chaves (no Worker: Settings → Variables and Secrets → Add)

| Nome | Tipo | Valor |
|---|---|---|
| `TIKTOK_CLIENT_KEY` | Secret | Client key da app do TikTok (ver nota da sandbox) |
| `TIKTOK_CLIENT_SECRET` | Secret | Client secret da app do TikTok |
| `SESSION_SECRET` | Secret | um texto aleatório comprido (ex.: 40 letras e números ao calhas) |
| `ADMIN_KEY` | Secret | outro texto aleatório comprido (protege a página `/admin`) |
| `TIKTOK_VERIFICATION` | Text | passo 3.1 |

Depois de acrescentar, carrega em **Deploy** para aplicar.

> **Sandbox:** antes da aprovação, o TikTok só deixa testar numa **sandbox**, que tem um Client key/secret **próprio**
> (diferente do da app em produção). Para gravar a demonstração usa o da sandbox; depois da aprovação troca pelos de produção.

## 3. Configurar a app no TikTok for Developers

1. **Verificar o domínio do site:** em *Web/Desktop URL* põe o endereço do Worker → *Verify URL properties* → **URL prefix** → o TikTok dá um ficheiro `tiktokXXXX.txt`.
   Na Cloudflare cria a variável `TIKTOK_VERIFICATION` com `NOME-DO-FICHEIRO=CONTEÚDO`, por exemplo:
   `tiktokR7o9ZZ92.txt=tiktok-developers-site-verification=R7o9ZZ92`. Deploy → volta ao TikTok → **Verify**.
2. **Login Kit → Redirect URI:** `https://vicecitymoments.O-TEU-NOME.workers.dev/callback`
3. **Content Posting API:** ativa **Direct Post**.
4. **Scopes:** `user.info.basic` e `video.publish` (só estes dois).
5. **Sandbox:** cria uma sandbox, acrescenta a tua conta do TikTok como **Target user**, e põe nela o mesmo Redirect URI.

## 4. Testar

Abre o endereço do Worker → **Continue with TikTok** → autoriza → escolhe um vídeo → privacidade →
**Post to TikTok**. Na sandbox só aparece a opção **Only me** (privado): é normal até a app ser aprovada.

## 5. Gravar e submeter

Segue `REVIEW.md` (guião do vídeo + textos do formulário).

## 6. Depois de aprovado

1. Troca na Cloudflare o Client key/secret pelos de **produção**.
2. Abre o site, faz login, e depois abre `https://…workers.dev/admin?key=O-TEU-ADMIN_KEY`.
3. Copia o token para o GitHub como secret `TIKTOK_REFRESH_TOKEN`, e cria também
   `TIKTOK_CLIENT_KEY` e `TIKTOK_CLIENT_SECRET` (os de produção).
4. No `config.yaml` do bot: `tiktok.enabled: true` e `tiktok.privacy: "PUBLIC_TO_EVERYONE"`.
