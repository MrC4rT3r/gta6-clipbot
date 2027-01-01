# Revisão da app no TikTok — guião do vídeo e textos

## Guião do vídeo (cerca de 2 minutos, sem falar)

Grava o ecrã do PC (Windows: **Win + G → Gravar**; Mac: **Cmd + Shift + 5**), com o browser em ecrã inteiro
e a **barra de endereço visível** o tempo todo.

1. Abre `https://vicecitymoments.gtaclipscityclips.workers.dev/` e espera 2–3 segundos no ecrã inicial
   (mostra o título, o texto e os scopes).
2. Carrega em **Continue with TikTok**.
3. No ecrã do TikTok, entra com a tua conta (a que está na sandbox) e carrega em **Authorize / Autorizar**.
   Deixa ver os dois scopes pedidos.
4. De volta ao site: deixa ver o **Step 2** com a tua foto e o teu nome (2 segundos).
5. **Step 3:** escolhe um vídeo do teu PC; deixa a pré-visualização tocar 2–3 segundos.
6. **Step 4:** escreve uma legenda, ex.: `Kai Cenat can't believe this 😳 Credit: twitch.tv/kaicenat #GTA6`
7. **Step 5:** abre a lista e escolhe a privacidade (na sandbox: *Only me*).
8. **Step 6:** marca **Comment**.
9. **Step 7:** marca **Disclose video content**, mostra as duas opções, e volta a desmarcar.
10. Mostra o texto do consentimento e carrega em **Post to TikTok**.
11. Espera pela mensagem **✅ Posted!**.
12. Abre o TikTok (app ou site) e mostra o vídeo publicado no teu perfil (privado, na sandbox).
13. Pára a gravação.

Guarda como MP4 (máx. 50 MB). Se ficar maior, grava numa resolução mais baixa.

## Textos do formulário (em inglês, copiar e colar)

**App name:** `ViceCityMoments`
**Category:** Entertainment
**Description (máx. 120):**
```
Personal tool that uploads my own edited GTA 6 highlight clips to my TikTok account, crediting original streamers.
```
**Platforms:** Web → **Website URL:** `https://vicecitymoments.gtaclipscityclips.workers.dev/`
**Terms of Service URL:** `https://vicecitymoments.gtaclipscityclips.workers.dev/terms`
**Privacy Policy URL:** `https://vicecitymoments.gtaclipscityclips.workers.dev/privacy`

**Explain how each product and scope works:**
```
ViceCityMoments is a web app used by the channel owner to publish their own edited GTA 6 highlight videos (vertical, captioned, crediting the original streamer) to their own TikTok account.

Login Kit (user.info.basic): the user taps "Continue with TikTok" and authorizes the app. We call the creator info endpoint to show the connected account's avatar, nickname and username, so the user always sees which account will post. We do not store any profile data.

Content Posting API – Direct Post (video.publish): on the upload page the user selects a video and sees a preview, writes the caption, must manually choose the privacy level (options come from creator_info, no default is preselected), chooses whether to allow comments, duets and stitches (unchecked by default, disabled when the creator has them off), and can disclose commercial content (Your brand / Branded content, with the matching labels; branded content cannot be private). The consent text with TikTok's Music Usage Confirmation (and Branded Content Policy when applicable) is shown next to the Post button. After posting, the app polls the publish status and tells the user that processing may take a few minutes.

Tokens are kept only in a signed, HttpOnly, Secure session cookie in the user's own browser (no database) and can be revoked at any time from TikTok settings.

video.upload is included by default with the Content Posting API; this app does not use it (it only uses Direct Post with video.publish).
```

**Demo video:** o vídeo que gravaste.
