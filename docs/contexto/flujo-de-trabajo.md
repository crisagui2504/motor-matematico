# Flujo de trabajo

## Preparación (una vez)
```bash
cd server && npm install
cd ../client && npm install
```
Requisito: Node.js instalado (probado con Node 24 / npm 11).

## Desarrollo diario
- **Backend** (con recarga): `cd server && npm run dev` (usa `node --watch`, puerto 3000).
- **Frontend** (con HMR): `cd client && npm start` (puerto 4200; el proxy reenvía `/api` → 3000).
- Trabajar en http://localhost:4200.

## Añadir una operación matemática nueva (patrón backend)
1. Escribir la función en el módulo que corresponda (`server/src/modules/<dominio>/index.js`) con firma `(engines, body)`.
2. Usar `engines.num` / `engines.sym` / `engines.discrete`; entrada por `num.decimal(string)`.
3. Devolver **`mathResult({ tipo, entrada, ... })`**.
4. Validar entrada lanzando `Error` con `err.status = 400`; imposibilidad matemática → `422`.
5. Registrar la ruta en `server/src/app.js` con `app.post('/api/...', ejecutar(fn))`.
6. Añadir test(s) en `server/test/` con referencia de 50 dígitos y `esperarCerca`.

## Exponerlo en el frontend
1. Página en `client/src/app/paginas/` (standalone + signals).
2. Llamar `ApiService.calcular('<dominio>/<accion>', body)` — la precisión se inyecta sola.
3. Renderizar con `<app-resultado-panel [resultado]="...">`; entrada de fórmulas con `<app-entrada-math>`.
4. Registrar la ruta lazy en `app.routes.ts` y el enlace en `app.ts`.

## Checklist de "terminado"
- [ ] `cd server && npm test` en verde (70/70 y los nuevos).
- [ ] Ningún `Number()` sobre valores matemáticos; salida como string.
- [ ] Método iterativo (si aplica) con doble criterio de paro + `advertencias`.
- [ ] Caso patológico cubierto en `puntos-criticos.test.js` si toca punto crítico curricular.
- [ ] Ruta registrada en `app.js` y (si tiene UI) en `app.routes.ts` + `app.ts`.
- [ ] Frontend compila: `cd client && npm run build`.

## Build / "deploy" actual (modo un clic)
1. `cd client && npm run build` → genera `client/dist/client/browser`.
2. Doble clic en **`Iniciar Motor Matematico.bat`** (o el acceso directo del Escritorio): levanta `node src/index.js`, que sirve el frontend compilado y abre http://localhost:3000.
3. Para apagar: cerrar la ventana minimizada del servidor.
- **Importante:** el `.bat` sirve el build; tras cambiar frontend hay que recompilar. Si el servidor ya corría, reiniciarlo para servir la versión nueva.

## Variables de entorno
- `PORT` (por defecto 3000), `MAX_PRECISION` (por defecto 200).

## Deploy a producción real
[PENDIENTE: no hay pipeline, contenedor ni hosting configurados. El `.bat` es solo para uso local en Windows.]
