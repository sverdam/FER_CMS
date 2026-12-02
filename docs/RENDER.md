# Despliegue de FER CMS en Render

Guía para dejar el Strapi 5 de FER en Render, con HTTPS y Postgres. El servicio web se llama **fer-api** y la base **fer-db**, en la región **Oregon**.

## Servicio web (fer-api)

- Región: Oregon (la misma que fer-db, para usar la URL interna).
- Build command: `npm install && npm run build`
- Start command: `npm run start`
- Health check path: `/_health` (Strapi responde 204 cuando ya arrancó)
- Node: el repo trae `.node-version` con `24` (compatible con `engines` de Strapi 5).

## Variables de entorno de fer-api

| Variable | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `DATABASE_CLIENT` | `postgres` |
| `DATABASE_URL` | Internal Database URL de **fer-db** (no la External). Render la muestra en la ficha de la base. |
| `DATABASE_SSL` | `false` (la URL interna va por la red privada; no hace falta SSL) |
| `PUBLIC_URL` | `https://fer-api.onrender.com` |
| `APP_KEYS` | secreto (varias llaves separadas por coma; ver abajo) |
| `API_TOKEN_SALT` | secreto |
| `ADMIN_JWT_SECRET` | secreto |
| `TRANSFER_TOKEN_SALT` | secreto |
| `JWT_SECRET` | secreto |
| `ENCRYPTION_KEY` | secreto |

No subas estas claves a Git. En Render se cargan en el Dashboard del servicio (Environment). Si las regeneras después del primer deploy, se invalidan las sesiones del panel y los tokens.

## Cómo generar los secretos

En una terminal, con Node:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Ejecuta el comando una vez por cada secreto (`API_TOKEN_SALT`, `ADMIN_JWT_SECRET`, `TRANSFER_TOKEN_SALT`, `JWT_SECRET`, `ENCRYPTION_KEY`).

Para `APP_KEYS` genera **cuatro** valores y pégalos separados por coma, sin espacios, por ejemplo:

```text
clave1,clave2,clave3,clave4
```

## Después del primer deploy

1. Abre `https://fer-api.onrender.com/admin` y crea la cuenta de administrador.
2. En el panel, activa los permisos públicos `find` y `findOne` de Post, Event, Audience, Level y Media (Users & Permissions → Roles → Public). Sin eso la app iOS recibe 403.
3. Crea y publica las audiencias y niveles con estos slugs exactos: `aspirantes`, `becados`, `otros` y `prepa`, `uni`, `posgrado`.
