# Cloudflare API Token — Setup para hardening de collexionis.com

El token actual en `.env` (`cfat_…`) es un **Account-Owned token** (formato nuevo, beta). La API v4 estándar lo rechaza para operaciones de zona. Necesitas un **API Token clásico** (40 caracteres hex, sin prefijo).

## Crear el token

1. Abre https://dash.cloudflare.com/profile/api-tokens
2. Click **Create Token** → **Get started** (Custom token)
3. Nombre: `collexionis-zone-admin`
4. **Permissions** (agrega 6 líneas):
   - Zone → Zone Settings → **Edit**
   - Zone → DNS → **Edit**
   - Zone → SSL and Certificates → **Edit**
   - Zone → Email Routing Addresses → **Edit**
   - Zone → Email Routing Rules → **Edit**
   - Zone → Zone → **Read**
5. **Zone Resources**: Include → Specific zone → `collexionis.com`
6. **TTL**: opcional (déjalo abierto o pon 1 año)
7. **Continue to summary** → **Create Token**
8. Copia el token (40 chars hex tipo `1a2b3c4d…`)

## Guardar en `.env`

Reemplaza la línea actual en [.env](.env) (línea 6):

```env
CLOUDFLARE_API_TOKEN=<el-token-de-40-chars>
```

(Mantén el `cfat_…` antiguo en otra variable si lo usas para algo más.)

## Verificar

```bash
node scripts/cf-audit.mjs
```

Si todo está bien, debe imprimir el estado de SSL/HSTS/DNS/Email Routing sin errores `Authentication error`.

Luego, para aplicar el hardening:

```bash
node scripts/cf-audit.mjs --apply
```
