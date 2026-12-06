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

## Scripts

- `npm run dev`: servidor de desarrollo
- `npm run build`: compilacion de produccion
- `npm run lint`: validacion ESLint
- `npm run preview`: previsualizacion local