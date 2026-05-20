# Pioneer Onboarding → Google Play Testers Workflow

## Overview
Cuando un usuario se registra como **Pioneer**, el flujo es:
1. ✅ Usuario se registra en web/mobile → email verificación 
2. ✅ Usuario verifica email 
3. ✅ Recibe Welcome o WelcomePioneer con link oficial a Google Play
4. ✅ Su email fue pre-registrado como tester en Google Play (via CSV export)
5. ✅ Cuando hace clic en el link de Google Play, aparece la beta disponible
6. ✅ Descarga la app beta desde Play Store

---

## Email Templates

### Cambios Realizados

**Todos los 9 templates fueron reescritos para:**
- ✅ 100% compatible con Outlook, Gmail, y otros clientes
- ✅ HTML puro (tables) + estilos inline — sin CSS moderno
- ✅ Logo a la izquierda + Wordmark + Slogan pequeño a la derecha
- ✅ Footer con: `© 2026 Collexionis · Collexionis.com · legal note`
- ✅ Email de soporte: `support@collexionis.com`

**Templates por tipo:**
1. **Welcome.hbs** → Registro regular → CTA dashboard + Google Play link
2. **WelcomePioneer.hbs** → Pioneros → Dashboard + Google Play tester activation + **WhatsApp group link**
3. **Verification.hbs** → Código 6 dígitos + link de verificación
4. **PasswordReset.hbs** → Código reset + link
5. **Invitation.hbs** → Invitación a colaborar
6. **TeamWelcome.hbs** → Bienvenida a equipo
7. **ActorUpgrade.hbs** → Cambio de perfil
8. **Congratulations.hbs** → Logros
9. **TransactionCompleted.hbs** → Confirmación de transacción

---

## Flujo: Pioneer → Google Play

### 1️⃣ Usuario se registra
```bash
POST /individual/register
{
  "email": "juan@email.com",
  "password": "...",
  "name": "Juan",
  "type": "PIONEER"  # si es pioneer signup
}
```

### 2️⃣ Sistema envía verification email
```
Verification.hbs
├─ Código: 123456
├─ Link: https://app.collexionis.com/verify?token=...
└─ Footer: support@collexionis.com
```

### 3️⃣ Usuario verifica email
```bash
POST /individual/verify
{ "code": "123456" }
# user.emailVerified = true
```

### 4️⃣ Sistema envía Welcome/WelcomePioneer
- Si es **Pioneer**: `sendWelcomePioneerEmail()`
  ```
  WelcomePioneer.hbs
  ├─ CTA 1: Dashboard link
  ├─ CTA 2: Google Play tester activation link (si hasPlayActivationUrl)
  ├─ CTA 3: Google Play store link (si hasPlayStoreUrl)
  ├─ CTA 4: WhatsApp group link (Opción A: solo pioneros)
  └─ Footer: support@collexionis.com + legal
  ```

- Si es **Regular**: `sendWelcomeEmail()`
  ```
  Welcome.hbs
  ├─ CTA 1: Dashboard link
  ├─ CTA 2: Google Play store link
  └─ Footer: support@collexionis.com
  ```

### 5️⃣ Export Pioneers a Google Play Console
```bash
# Corre periódicamente (ej: cada 12h o post-onboarding batch)
node services/scripts/export-pioneer-testers.mjs [--output=pioneer-testers.csv]
```

**Output CSV:**
```
email, name, whatsappPhone, dateJoined
juan@email.com, Juan, +57XXXXXXXXX, 2026-05-19
maria@email.com, María, +57YYYYYYYYY, 2026-05-19
...
```

### 6️⃣ Admin adds testers to Google Play Console
```
Google Play Console
├─ App > Testing > Internal Testing (o Closed Testing)
├─ "Manage testers"
├─ Paste emails from CSV
├─ Save
└─ Google Play sends invite emails to each tester
```

### 7️⃣ User downloads beta app
- Tester recibe invite email de Google Play
- Hace clic en link de invite
- Ve la app en beta en su Play Store
- Descarga la app beta

---

## Configuration

### Email Service (.env)
```bash
# services/domains/email/.env.dev (o .env.production)

APP_URL=http://localhost:4000  # en dev
# o
APP_URL=https://app.collexionis.com  # en prod

SUPPORT_EMAIL=support@collexionis.com
EMAIL_BRAND_LOGO_URL=  # (deja vacío para usar default)
PLAY_ANDROID_PACKAGE_NAME=com.collexionis.app
PLAY_STORE_URL=https://play.google.com/store/apps/details?id=com.collexionis.app
PLAY_TESTER_ACTIVATION_URL=https://play.google.com/apps/testing/com.collexionis.app

# WhatsApp group (Opción A: solo en WelcomePioneer)
PIONEER_WHATSAPP_GROUP_URL=https://chat.whatsapp.com/KEwR6oCO8Wd0w5PLxqIPJe

# Pioneer benefits
PIONEER_MONTHLY_SCANNER_TOKENS=500
```

### Brand Assets
```
web/public/brand/
├─ logo-cx.png           # 48×48 metallic CX icon
├─ wordmark-tight.png    # 140px wide metallic lettermark
└─ wordmark-removebg.png # (no usado en emails)
```

Email service resolves:
- `{{brandLogoUrl}}` → `${APP_URL}/brand/logo-cx.png`
- `{{brandWordmarkUrl}}` → `${APP_URL}/brand/wordmark-tight.png`
- `{{supportEmail}}` → `support@collexionis.com`
- `{{whatsappGroupUrl}}` → `https://chat.whatsapp.com/KEwR6oCO8Wd0w5PLxqIPJe` (solo WelcomePioneer)

---

## Quick Commands

### Export pioneers to CSV
```bash
cd /home/loa/CollexionisAPP
node services/scripts/export-pioneer-testers.mjs --output=pioneer-testers.csv
# Output: pioneer-testers.csv (can be pasted into Google Play Console)
```

### View email previews locally
```bash
cd services/domains/email
node scripts/render-preview.mjs
# Abre: template-previews/index.html en el browser
```

### Rebuild email service
```bash
cd services/domains/email
pnpm build
```

---

## Timeline: MVP to Public Beta

| Phase | Days | Goal | Email Usage |
|-------|------|------|-------------|
| **Phase 1** | 0–3 | Pioneer funnel stable | Verification, WelcomePioneer |
| **Phase 2** | 3–8 | Play closed testing | Verification, WelcomePioneer, Export CSV |
| **Phase 3** | 8–15 | Core UX robustness | All templates, daily exports |
| **Phase 4** | 15–35 | Beta optimization | Transactional: Congratulations, ActorUpgrade, etc. |

---

## Troubleshooting

### Imágenes de brand no aparecen en emails
**Causa:** APP_URL incorrecta o assets no públicos
**Solución:**
1. Verifica `APP_URL` en env está correcta
2. Confirma `web/public/brand/{logo-cx,wordmark-tight}.png` existen
3. Si en prod: asegura que `https://app.collexionis.com/brand/*` es accesible

### Emails se ven mal en Outlook
**Causa:** CSS no soportado
**Solución:** Todos los templates son HTML5 + tables (100% Outlook compatible). Si sigue mal:
1. Verifica que estás usando templates regenerados (post-2026-05-19)
2. Abre preview local y compara

### WhatsApp link no aparece en email
**Causa:** `PIONEER_WHATSAPP_GROUP_URL` no configurada
**Solución:**
```bash
echo "PIONEER_WHATSAPP_GROUP_URL=https://chat.whatsapp.com/KEwR6oCO8Wd0w5PLxqIPJe" >> services/domains/email/.env.dev
```

### Google Play no reconoce tester
**Causa:** Email no está en lista de testers
**Solución:**
1. Corre export script: `node services/scripts/export-pioneer-testers.mjs`
2. Copia CSV emails
3. Ve a Google Play Console > Internal Testing > Manage testers
4. Pega emails (una por línea)
5. Guarda

---

## Next Steps (Post-MVP)

- [ ] Automatizar export script en CI/CD (cron job cada 12h)
- [ ] Webhooks para notificar a admin cuando se registra nuevo pionero
- [ ] Dashboard admin para ver pioneer list en tiempo real
- [ ] Analytics: track email open rates, play store link clicks
- [ ] A/B testing en copy del WelcomePioneer
- [ ] Localized templates (es, en, pt) — templates están i18n-ready
