# My-Cell-Frontend

Front-end web de My Cell construido con React, TypeScript y Vite.

## Arquitectura

- `src/app`: rutas, providers y layouts por rol.
- `src/features`: modulos funcionales independientes y limiten API publica por `index.ts`.
- `src/shared`: componentes, constantes, contexto de autenticacion, servicios HTTP y utilidades.
- `src/features/<modulo>/types.ts`: contratos visibles para ese modulo.

## Ejecutar

```powershell
npm install
npm run dev
```

## Variables

Copiar `.env.example` a `.env.local` y configurar `VITE_API_URL`.
El acceso demo viene habilitado por defecto y no requiere que la API esté disponible. Usa la contraseña `demo1234` con cualquiera de estos documentos:

| Perfil | Número de documento |
|---|---:|
| Dueño Principal | `52123456` |
| Dueño secundario | `1020304050` |
| Encargado | `1032456789` |

Para conectar con FastAPI, define `VITE_DEMO_AUTH=false` en `.env.local`. No publiques el modo demo en un entorno real.

La recuperación de contraseña demo genera un código aleatorio de 6 dígitos por solicitud, válido durante 10 minutos, y acepta los correos demo de cada cuenta. No se envía correo; el código se muestra en pantalla y la contraseña cambiada se conserva solo en memoria hasta recargar la aplicación. La nueva contraseña debe tener entre 8 y 15 caracteres, con mayúscula, minúscula y número. La recuperación de API se integra mediante `POST /auth/password-recovery/request`, `/verify-code` y `/reset`; ajustar estas rutas al contrato definitivo de FastAPI cuando esté disponible.

La navegación autenticada filtra los módulos según el rol y `enabledModules` de la sesión; las rutas directas se vuelven a comprobar en la interfaz y la API sigue siendo autoridad. El tema claro/oscuro se guarda en `localStorage` con la clave `my-cell-theme`. Los inicios no muestran cifras hasta conectar el servicio de resumen.

Los errores API se presentan mediante notificaciones globales: `403` indica que la acción no está permitida, `401` cierra la sesión y vuelve al login, y los errores `5xx` muestran un mensaje para intentar de nuevo. El formulario de acceso valida campos requeridos y solo acepta dígitos en el número de documento. Los errores inesperados de renderizado muestran una opción para recargar la aplicación.

## Scripts

- `npm run dev`: servidor de desarrollo
- `npm run build`: compilacion de produccion
- `npm run lint`: validacion ESLint
- `npm run preview`: previsualizacion local

--------------------
---------------------

# Ejecutar mycell-web (Vite + React)

```powershell
cd "<ruta>\mycell-web"
npm install
copy .env.example .env
npm run dev
```

Abre `http://localhost:5173/`. Para detener: `Ctrl + C`.

## Verla en el celular

```bash
npm run dev -- --host
```

Abre la dirección **Network** (ej. `http://192.168.1.25:5173/`) en el navegador del celular. Deben estar en la misma red Wi-Fi.

## Otros comandos

| Comando | Uso |
|---|---|
| `npm run build` | Genera la carpeta `dist` |
| `npm run preview` | Prueba el build en local |
| `npm run lint` | Revisa el código |

## Errores comunes

- **`Found another Vite dev process`**: ya hay un servidor activo. Abre `http://localhost:5173/` o detén el proceso específico en PowerShell con `Stop-Process -Id <PID>` (reemplaza `<PID>` por el número indicado).
- **`Missing script: "start"`**: usa `npm run dev`.
- **Cambié `.env`**: reinicia con `Ctrl + C` y `npm run dev`.