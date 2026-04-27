# Render Local Image Deploy (No Render Build)

Objetivo: evitar compilación en Render en cada ajuste.

## Resultado final

- Build y empaquetado en local con Docker.
- Push de imagen a registry (GHCR u otro).
- Render solo hace pull de imagen y arranca.

## Requisitos

- Docker con `buildx` habilitado.
- Registry de imágenes (ejemplo: GHCR).
- `RENDER_API_KEY` disponible en shell.
- Servicios en Render configurados en runtime por imagen (Docker image).
- Si el registry es privado, un `registryCredential` en Render.

## Archivos agregados

- `docker/render-service.Dockerfile`
- `scripts/render-image-migration-audit.mjs`
- `scripts/render-image-deploy-local.mjs`

## 1) Auditoría de migración

Ejecuta:

```bash
pnpm run render:image:audit
```

Interpretación:

- `READY`: ya está en runtime por imagen.
- `MIGRATION`: todavía está en runtime source/node y debe migrarse una sola vez.

## 2) Migración única por servicio (una sola vez)

Para cada servicio en estado `MIGRATION`, cambiar en Render a servicio por imagen (Docker image).

Después de esta migración única, no vuelves a compilar en Render por cada deploy.

Puedes listar credenciales de registry disponibles con:

```bash
pnpm run render:registry:list
```

## 3) Deploy diario local (build + push + deploy)

Ejemplo con GHCR:

```bash
export RENDER_API_KEY=...
export RENDER_IMAGE_REGISTRY=ghcr.io/tu-org
export RENDER_IMAGE_REPO_PREFIX=collexionis

pnpm run render:image:deploy -- --services auth,profile,inventory --registry ghcr.io/tu-org --tag $(git rev-parse --short=12 HEAD)
```

Si usas registry privado, agrega el credential id:

```bash
pnpm run render:image:deploy -- --services auth,profile --registry ghcr.io/tu-org --registry-credential-id regcred_xxx --tag $(git rev-parse --short=12 HEAD)
```

## 4) Modos útiles

Dry run:

```bash
pnpm run render:image:deploy -- --services auth --registry ghcr.io/tu-org --dry-run
```

Solo build local (sin push):

```bash
pnpm run render:image:deploy -- --services auth --registry ghcr.io/tu-org --no-push --no-deploy
```

Build+push sin disparar deploy:

```bash
pnpm run render:image:deploy -- --services auth --registry ghcr.io/tu-org --no-deploy
```

## Nota importante

Si un servicio sigue en runtime `node/source`, el script aborta con mensaje de migración requerida. Eso es esperado: garantiza que no vuelvas al flujo costoso de build en Render.
