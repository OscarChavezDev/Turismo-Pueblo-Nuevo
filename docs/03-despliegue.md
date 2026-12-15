# Despliegue de demostración (gratis)

| | |
|---|---|
| Fecha | 14 de diciembre de 2026 |
| Uso | Solo para mostrar la guía. No es la publicación final |
| Página (front) | Vercel, plan gratuito |
| Servidor (back) | Render, plan gratuito |

## Cómo encaja

```
 Visitante ──► https://<proyecto>.vercel.app
                 ├─ página, mapa, fotos   (Vercel)
                 └─ /api/…  ──reenvío──►  https://turismo-pueblo-nuevo-api.onrender.com  (Render)
```

Vercel reenvía `/api/…` a Render. Para el navegador todo viene del mismo sitio, así que la sesión del administrador funciona sin abrir permisos entre dominios.

Cada `git push` a `main` vuelve a publicar los dos.

## Paso 1: servidor en Render

1. Entra en https://render.com con tu cuenta de GitHub.
2. **New → Blueprint**, elige el repositorio `Turismo-Pueblo-Nuevo`. Render lee `render.yaml`.
3. Te pedirá dos valores; escríbelos tú, no los compartas:
   - `ADMIN_USUARIO`: nombre de la cuenta del administrador.
   - `ADMIN_CLAVE`: su contraseña, de al menos 10 caracteres.
4. **Apply** y espera a que termine (unos minutos).
5. Abre `https://turismo-pueblo-nuevo-api.onrender.com/api/estado`: debe mostrar el estado de los cinco lugares.
   Si Render le dio otra dirección al servicio, cámbiala en `web/vercel.json` (primera regla de `rewrites`) y haz `git push`.

## Paso 2: página en Vercel

1. Entra en https://vercel.com con tu cuenta de GitHub.
2. **Add New → Project**, importa `Turismo-Pueblo-Nuevo`.
3. En **Root Directory** elige `web`. Vercel detecta Vite y usa `web/vercel.json`.
4. **Deploy**.
5. Abre `https://<proyecto>.vercel.app` y luego `https://<proyecto>.vercel.app/api/estado`: si ves el estado, el reenvío a Render funciona.

## Paso 3: mantener despierto el servidor

Render gratis apaga el servidor tras 15 minutos sin visitas. Para evitarlo, un servicio gratuito lo visita cada 10 minutos en `/api/salud`, una dirección mínima que no toca la base de datos.

**Con cron-job.org** (gratis):
1. Crea una cuenta en https://cron-job.org.
2. **Create cronjob**:
   - URL: `https://turismo-pueblo-nuevo-api.onrender.com/api/salud`
   - Schedule: cada 10 minutos (*Every 10 minutes*).
3. Guarda. En el historial del trabajo debe aparecer «200 OK».

**Alternativa: UptimeRobot** (gratis, https://uptimerobot.com): monitor de tipo HTTP(s) con la misma dirección e intervalo de 5 o 10 minutos. Además avisa por correo si el servidor se cae.

**A tener en cuenta:**
- Render gratis da 750 horas al mes por cuenta; un servicio encendido todo el mes usa unas 744. Alcanza para este servidor, pero no para un segundo servicio gratis siempre encendido.
- Despierto, el servidor ya no se reinicia por falta de uso, así que los avisos y confirmaciones duran más. Igual se borran cuando Render vuelve a publicar (cada `git push`) o reinicia por mantenimiento.

## Límites de los planes gratis

- **Render se duerme** tras 15 minutos sin visitas, salvo que hagas el paso 3. Si se durmió, la primera visita tarda alrededor de un minuto en despertarlo; mientras tanto, la guía se ve igual y solo tarda el estado de los lugares.
- **Render borra su disco** al reiniciar o volver a publicar: se pierden los avisos y confirmaciones. Los lugares vuelven a «apto» y la cuenta del administrador se vuelve a crear con `ADMIN_USUARIO` y `ADMIN_CLAVE`.
- **Vercel gratis (Hobby)** es para uso personal y no comercial. Sirve para mostrar; para la publicación oficial de la municipalidad conviene otro alojamiento.

## Para la publicación final

Un solo servidor con disco permanente y HTTPS (servidor virtual o de la municipalidad) que sirva página y API juntas, con dominio municipal y copia diaria de `servidor/datos/guia.db`. Ver `LEEME.md`, sección «Servidor».
