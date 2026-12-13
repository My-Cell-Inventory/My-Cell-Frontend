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

La recuperación demo muestra un código de prueba de 6 dígitos, válido por 10 minutos para las cuentas demo; no se envía correo. La nueva contraseña debe tener entre 8 y 15 caracteres e incluir mayúscula, minúscula y número. El cambio se conserva en memoria hasta recargar la aplicación. En modo API se usan `POST /auth/recover` (`{ email }`), `POST /auth/verify-code` (`{ email, codigo }`) y `POST /auth/reset-password` (`{ email, codigo, nueva_contrasena }`). La respuesta de solicitud es genérica y no revela si el correo está registrado.

La navegación autenticada filtra los módulos según el rol y `enabledModules` de la sesión; las rutas directas se vuelven a comprobar en la interfaz y la API sigue siendo autoridad. Al cargar sesión API y volver a una pestaña visible se consulta `GET /auth/me`, que responde `{ usuario: { id_usuario, numero_documento, nombres, apellidos, rol, tipo_dueno, modulos } }`; el perfil actualizado se persiste y refresca los permisos. El botón de extender sesión llama a `POST /auth/refresh`, espera `{ access_token, expira_en? }` o `{ access_token, expires_at? }` y solo entonces reinicia el tiempo de inactividad. El acceso demo no hace estas llamadas. El tema claro/oscuro se guarda en `localStorage` con la clave `my-cell-theme`. Los inicios no muestran cifras hasta conectar el servicio de resumen.

Los errores API se presentan mediante notificaciones globales: un `403` en una carga `GET` protegida muestra la pantalla de acceso denegado; un `403` en mutaciones sigue como toast, `401` cierra la sesión y vuelve al login. Los errores `5xx` y de conexión ofrecen un reintento para solicitudes `GET` idempotentes, no para mutaciones. El formulario de acceso valida campos requeridos y solo acepta dígitos en el número de documento. Los errores inesperados de renderizado muestran una opción para recargar la aplicación.

### Equivalencias de nombres de HU

Las rutas de la documentación de historias son nombres funcionales; el código conserva los nombres ya usados por la aplicación. Por ejemplo, `features/auth/screens/LoginScreen.tsx` corresponde a `src/features/identity/screens/LoginScreen.tsx`; el hook `useLogin` está implementado como `useLoginScreen`; y `shared/api/httpClient.ts` corresponde a `src/shared/services/http.ts`. `ProtectedRoute` está en `src/shared/routing/ProtectedRoute.tsx` y `useSessionTimeout` en `src/shared/auth/hooks/useSessionTimeout.ts`.

La eliminación de productos usa `DELETE /productos/{id}`. El catálogo solicita confirmación, muestra un spinner mientras responde, y solo elimina el producto si no tiene movimientos; un `409` ofrece desactivarlo y los errores `5xx` permiten reintentar.

La entrada manual de mercancía obtiene proveedores con `GET /proveedores` (`[{ id_proveedor, nombre, activo }]` o `{ proveedores: [...] }`) y categorías con `GET /categorias`. El campo de proveedor permite seleccionar un nombre sugerido o escribir uno nuevo; los proveedores nuevos se crean con `POST /proveedores` usando `{ nombre }` antes de registrar la carga. Cada línea acepta el nombre de un producto nuevo o existente, cantidad, costo y categoría; los nombres coincidentes ignoran mayúsculas, tildes y espacios repetidos. Los productos nuevos se crean como pendientes mediante `POST /productos` (`precio_venta: null`, stock mínimo `2`, garantía `30` días) y luego se registra la carga con `POST /cargas` usando `{ id_proveedor, numero_documento, fecha_documento, id_local, lineas: [{ id_producto, cantidad, costo_unitario }] }`. El registro también admite CSV: `GET /cargas/plantilla` entrega la plantilla descargable; sus columnas son `proveedor,numero_documento,fecha_documento,descripcion,cantidad,costo_unitario,categoria`. Cada archivo representa una carga y repite proveedor, documento y fecha en todas sus filas; esos datos se precargan en los campos editables del formulario. La categoría se puede omitir si el producto ya existe, y el número de documento puede omitirse con advertencia de posible duplicado. En modo real, al validar se envía `file` e `id_local` como `multipart/form-data` a `POST /cargas/preview`; se interpretan `productos_nuevos`, `productos_existentes`, `errores` y `total` para presentar la vista previa. Las respuestas `400` y `413` muestran los errores de formato y tamaño; los errores `5xx` ofrecen reintentar. En modo demo, la validación se simula localmente. `GET /cargas` carga el historial persistente; inventario e historial filtran por el local seleccionado y el inventario permite buscar productos por nombre o categoría para consultar stock, costo, precio, margen y garantía. En modo demo, las cargas, proveedores y productos nuevos se guardan en `localStorage`, y el costo promedio y las existencias por local se actualizan tras la entrada.

La pantalla `Usuarios y permisos` está disponible para el Dueño Principal y para Dueños secundarios que reciban el módulo RF-1. Solo el Dueño Principal asigna módulos a Dueños secundarios; los Encargados no acceden a la gestión de usuarios ni a la bitácora. El registro demo conserva usuarios y eventos en `localStorage`. El formulario acepta Encargados y Dueños secundarios, requiere aceptar el aviso de mayoría de edad y asigna local a los Encargados.

Al usar `VITE_DEMO_AUTH=false`, la interfaz espera `GET /usuarios` (`{ usuarios: [] }`), `GET /usuarios/{id}`, `POST /usuarios` (respuesta `201` con `id_usuario`), `PUT /usuarios/{id}` (respuesta `200`), `PATCH /usuarios/{id}/estado` y `GET /usuarios/bitacora` (`{ registros: [] }`). Para registrar, el cuerpo incluye `nombres`, `apellidos`, `numero_documento`, `email`, `rol`, `acepta_aviso` y, según el perfil, `tipo_dueno`, `modulos` o `local_asignado`. El backend debe validar los permisos y registrar las acciones en la bitácora.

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