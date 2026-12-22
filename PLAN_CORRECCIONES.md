# Plan de correcciones y evaluación de migración

## Propósito y alcance

Este documento convierte los riesgos observados en el análisis estático del proyecto en tareas pequeñas, priorizadas y verificables, y distingue el trabajo ya implementado del pendiente. La posible migración a Tauri continúa siendo una evaluación; no significa que la migración se haya realizado.

El backlog correctivo debe ejecutarse independientemente de cualquier decisión futura sobre Tauri. La posible migración es estratégica y no un requisito previo para cerrar los riesgos de seguridad actuales. Los archivos indicados son puntos de partida probables y deben confirmarse al implementar cada tarea.

### Prioridades y estado

- **P0 — Alta:** riesgos que podrían permitir crear una cuenta administrativa fuera del alta legítima o ejecutar operaciones sensibles sin autorización adecuada.
- **P1 — Media:** riesgos de integridad, privacidad o exactitud que requieren corrección planificada y pruebas de regresión.
- **P2 — Mantenibilidad:** mejoras que facilitan auditar, probar y mantener el sistema.
- **Estado de seguimiento:** C-01 a C-18 implementadas; C-16 conserva la evaluación de diseño y C-17 aplica la representación acordada. C-18 agrega un comando de regresión; el repositorio no tiene un workflow CI configurado. Las tareas posteriores permanecen pendientes salvo que se indique lo contrario. Los hallazgos iniciales se basan en revisión estática.

## Backlog correctivo

### P0 — Configuración inicial de una sola ejecución

#### C-01. Revalidar en el backend que el alta inicial siga habilitada

- **Hallazgo:** `setup:complete` crea la cuenta inicial con rol administrador, pero no basta con que otro handler informe si todavía se necesita configuración.
- **Componentes probables:** `src/backend/ipc.ts`, `src/backend/auth/session.ts` y el servicio o repositorio de usuarios.
- **Resultado esperado:** la operación de finalización consulta el estado real de usuarios desde el proceso principal y rechaza el alta si la instalación ya está configurada; no confía en un indicador enviado por la interfaz.
- **Dependencias:** identificar y reutilizar la fuente persistente de usuarios ya conectada al contenedor.
- **Aceptación:** una instalación vacía permite completar el alta inicial; una instalación con cualquier usuario rechaza la llamada y no crea ni modifica cuentas.

#### C-02. Hacer atómica la comprobación y creación de la cuenta inicial

- **Componentes probables:** `src/backend/ipc.ts`, servicio/repo de usuarios y transacción de persistencia.
- **Resultado esperado:** la comprobación de que no hay usuarios y la creación del administrador se protegen frente a llamadas simultáneas, mediante una transacción o mecanismo equivalente respaldado por la base de datos.
- **Dependencias:** C-01 y determinar las garantías transaccionales disponibles en SQLite/Prisma.
- **Aceptación:** dos solicitudes concurrentes no pueden crear dos cuentas iniciales ni dejar la instalación en un estado parcial; el comportamiento se cubre con una prueba de concurrencia o de integración repetible.

#### C-03. Eliminar cualquier reutilización de usuario sin autenticación válida

- **Componentes probables:** handler `setup:complete` en `src/backend/ipc.ts` y servicios de autenticación/usuarios.
- **Resultado esperado:** el flujo inicial no permite iniciar sesión o establecer una sesión reutilizando un usuario existente sin verificar sus credenciales.
- **Dependencias:** C-01; coordinar con la definición de sesión del proceso principal.
- **Aceptación:** llamadas de configuración posterior al primer usuario fallan sin crear sesión; las rutas legítimas de inicio de sesión siguen requiriendo la contraseña correcta.

#### C-04. Añadir pruebas del alta inicial y de sus casos negativos

- **Componentes probables:** pruebas de IPC/servicios en `src/backend/**/__tests__` o la ubicación de pruebas vigente.
- **Resultado esperado:** cubrir instalación vacía, alta ya completada, solicitudes repetidas y concurrencia.
- **Dependencias:** C-01 y C-02; implementar junto con la protección para que las pruebas reflejen el contrato final.
- **Aceptación:** las pruebas verifican que solo se crea un administrador y que los rechazos no alteran usuarios ni sesión.

### P0 — Autorización de operaciones IPC sensibles

#### C-05. Inventariar y clasificar los handlers IPC por dominio y riesgo

- **Componentes probables:** `src/backend/ipc.ts`, `src/backend/auth/authorize.ts` y consumidores del contrato `window.api`.
- **Resultado esperado:** una matriz de canales que indique si requieren sesión, rol/permisos, validación de entrada o una política explícita de acceso público.
- **Dependencias:** ninguna; realizar antes de aplicar cambios de permisos para evitar omisiones.
- **Aceptación:** cada handler sensible queda clasificado, incluyendo ventas, inventario/productos, caja, usuarios, respaldos y operaciones administrativas; toda excepción pública está justificada.

##### Inventario estático de canales (C-05)

Revisión de los registros literales en `src/backend/ipc.ts` (88 handlers) y `src/backend/index.ts` (5 handlers): 93 handlers activos en total. Esta matriz conserva la clasificación base de C-05: la columna de protección refleja lo observado antes de aplicar C-06 y no el estado actual. La política resultante de C-06 se resume después de la tabla. Los tipos TypeScript no cuentan como validación en tiempo de ejecución.

| Canales registrados | Clasificación recomendada | Protección observada antes de C-06 | Validación de entrada en el handler |
| --- | --- | --- | --- |
| `dialog:showConfirm`, `health:check` | Públicos por diseño: diálogo genérico local y comprobación mínima de disponibilidad. Limitar opciones/respuesta del diálogo. | Sin sesión/rol. | Sin esquema Zod; `dialog:showConfirm` recibe opciones sin validación runtime. |
| `auth:login`, `auth:logout`, `auth:checkSession`, `auth:getSecurityQuestion`, `auth:verifySecurityAnswer`, `auth:resetPassword` | Públicos por diseño para autenticación y recuperación; aplicar controles contra enumeración y abuso. `logout` solo limpia la sesión local y `checkSession` consulta esa sesión. | Sin requisito de sesión; la autenticación/recuperación se delega a `AuthService`. | Sin esquema Zod en IPC; los argumentos llegan a servicios sin validación de esquema en este límite. |
| `setup:status`, `setup:complete` | Públicos solo durante la configuración inicial; `complete` debe permanecer de una sola ejecución. | Sin guardia de sesión/rol; el alta usa la operación inicial atómica de C-01/C-02 y solo entonces establece sesión. | Sin esquema Zod en IPC; los tipos del payload son estáticos. |
| `window:focus`, `window:is-ready`, `dialog:showMessageBox`, `dialog:showOpenDialog`, `dialog:showSaveDialog` | Públicos como utilidades locales de interfaz; limitar las opciones permitidas de diálogos y validar el origen del emisor. | Sin sesión/rol ni validación del emisor visible en el handler. | Sin esquema/allowlist runtime para las opciones de diálogo; los canales de ventana no reciben datos. |
| `dashboard:getStats`, `dashboard:getWeeklySales`, `dashboard:getSalesByPayment`, `dashboard:getTopProducts`, `dashboard:getTopClients`, `dashboard:getSalesByHour`, `dashboard:getCashSummary`, `dashboard:getInventoryMetrics`, `dashboard:invalidateCache` | `ADMIN`: métricas comerciales/financieras, valoración del inventario e invalidación de caché. | Sin guardia en estos handlers. | Sin esquema runtime; argumentos opcionales solo tipados en TypeScript. |
| `dashboard:getLowStock` | Requiere sesión por ser una consulta operativa de existencias bajas. | Sin guardia en este handler. | Sin esquema runtime; argumento opcional solo tipado en TypeScript. |
| `settings:getAll`, `settings:getTax` | Lecturas requieren sesión para que caja/ventas consulten configuración fiscal, cambiaria y de ticket; el acceso a edición permanece `ADMIN`. | Antes de C-06, las lecturas también exigían `ADMIN` manualmente. | Lecturas sin payload; el resultado incluye configuración del negocio. |
| `settings:update`, `settings:updateTax` | Sesión y rol `ADMIN` para cambiar configuración del negocio e impuestos. | Antes de C-06 comprobaban `ADMIN` manualmente. | `settings:update` valida con `settingsSchema`; `settings:updateTax` no valida los argumentos en el handler. |
| `cash:getOpen` | Requiere sesión; limitar la información de caja a usuarios autenticados. | Sin guardia. | Sin esquema runtime; no recibe argumentos. |
| `cash:getAll`, `cash:getDetails`, `cash:getDailySummary`, `cash:open`, `cash:close` | Sesión y `ADMIN` para historial/administración de caja, conforme a la política existente. | Los tres canales de lectura comprueban `ADMIN` manualmente; `open` y `close` usan `requireRole('ADMIN')`. | Sin esquema runtime para fechas, identificadores e importes; `userId` opcional del renderer no debe ser identidad de auditoría (C-07). |
| `clients:getAll`, `clients:getById` | Requieren sesión por exponer datos de clientes. | Sin guardia. | Sin esquema runtime en los argumentos del handler. |
| `clients:create`, `clients:update` | Requieren sesión para la operación diaria de clientes. | Sin guardia. | `create` usa `clientSchema`; `update` no tiene esquema runtime en este límite. |
| `clients:delete` | Sesión y `ADMIN` por ser una eliminación irreversible. | Sin guardia. | El identificador no tiene esquema runtime en este límite. |
| `products:getAll`, `products:getById`, `products:getLowStock`, `products:getMovements` | Requieren sesión; los movimientos pueden contener información de auditoría de inventario. | Sin guardia. | Sin esquema runtime en los argumentos del handler. |
| `products:create`, `products:update`, `products:delete`, `products:addStock`, `products:removeStock` | Sesión y `ADMIN` para cambiar el catálogo o ajustar existencias. | Sin guardia. | `create` usa `productSchema`; las demás operaciones no tienen esquema runtime en este límite. |
| `discounts:getAll`, `discounts:getById`, `discounts:getApplicable` | Requieren sesión; las consultas aplicables deben conservar acceso de las ventas autorizadas. | Comprueban sesión manualmente, sin restricción de rol; `getApplicable` devuelve una lista vacía al capturar el error. | Sin esquema runtime en los argumentos de lectura. |
| `discounts:create`, `discounts:update`, `discounts:delete` | Sesión y `ADMIN`. | Protegidos por `requireRole('ADMIN')`. | `create` y `update` validan mediante `discountSchema`; `delete` no valida el identificador con esquema en IPC. |
| `sales:getAll`, `sales:getToday`, `sales:getLast`, `sales:getStats`, `sales:getDetails` | Requieren sesión para consultar historial operativo. | Sin guardia. | Sin esquema runtime en este límite. |
| `sales:register` | Requiere sesión; `ADMIN` y `VENDEDOR` pueden registrar ventas. | Sin guardia. | Valida `saleData` con `saleSchema` (sin incluir `items`); `itemsData` y `userId` no tienen esquema en este handler. |
| `sales:cancel` | Sesión y `ADMIN` para revertir ventas, caja y stock. | Sin guardia. | El identificador no tiene esquema runtime en este límite. |
| `categories:getAll`, `categories:getById` | Requieren sesión por ser datos maestros de inventario. | Sin guardia. | Sin esquema runtime en los argumentos del handler. |
| `categories:create`, `categories:update`, `categories:delete` | Sesión y `ADMIN`. | Protegidos por `requireRole('ADMIN')`. | `create` usa `categorySchema`; `update` parsea `categorySchema`; `delete` no tiene esquema runtime para el identificador. |
| `users:getAll`, `users:getById`, `users:create`, `users:update`, `users:delete`, `users:changePassword`, `auth:setSecurityQuestion` | Sesión y `ADMIN`; operaciones de gestión de cuentas. | Los siete canales comprueban `ADMIN` mediante `requireRole` (los dos de lectura lo invocan desde el handler). | `create` usa `userCreateSchema`; `update` usa su variante parcial; los demás no validan sus argumentos mediante esquema en IPC. |
| `movements:getAll` | Sesión y `ADMIN` por exponer el historial completo de movimientos. | Comprueba `ADMIN` manualmente. | No recibe argumentos; sin esquema runtime. |
| `suppliers:getAll`, `suppliers:getById` | Requieren sesión; los datos de proveedores/pedidos no deben quedar públicos. | Sin guardia. | Sin esquema runtime en los argumentos del handler. |
| `suppliers:create`, `suppliers:update`, `suppliers:delete` | Sesión y `ADMIN`. | Protegidos por `requireRole('ADMIN')`. | `create` usa `supplierSchema`; `update` su variante parcial; `delete` no tiene esquema runtime para el identificador. |
| `purchases:getAll`, `purchases:getById` | Sesión y `ADMIN` por exponer compras, costes y proveedores; la UI reserva el módulo a administradores. | Sin guardia. | Sin esquema runtime en los argumentos del handler. |
| `purchases:create`, `purchases:receive`, `purchases:cancel`, `purchases:updatePaymentStatus` | Sesión y `ADMIN` conforme a la política existente de compras. | Protegidos por `requireRole('ADMIN')`. | `create` usa `purchaseSchema`; `receive`, `cancel` y `updatePaymentStatus` no validan sus argumentos mediante esquema en IPC. |
| `backup:list` | Sesión y `ADMIN`: la lista puede revelar existencia/rutas de copias locales. | Sin guardia. | Sin esquema runtime; no recibe argumentos. |
| `backup:create`, `backup:restore`, `backup:delete` | Sesión y `ADMIN`. | Protegidos por `requireRole('ADMIN')`. | Sin esquema runtime en IPC; restauración/eliminación reciben una ruta sin esquema de entrada en este límite. |
| `reports:generate`, `reports:generateReceipt`, `reports:generateCashClose` | Sesión y `ADMIN` por contener datos de ventas/caja y escribir archivos. | Protegidos por `requireRole('ADMIN')`. | Sin esquema Zod; `generate` interpreta un objeto recibido y los otros canales reciben identificadores sin esquema en IPC. |

**Política aplicada en C-06:** los roles reales del sistema son `ADMIN` y `VENDEDOR` (no existe un rol `USER` en los esquemas ni en el formulario de gestión). `VENDEDOR` y `ADMIN` pueden consultar los datos operativos de productos, clientes, descuentos, ventas, información de caja abierta y configuración necesaria para ventas (impuestos, tasa de cambio y datos de ticket), y registrar ventas; `VENDEDOR` también conserva la creación/edición de clientes. Solo `ADMIN` puede cambiar el catálogo o el stock, eliminar clientes, anular ventas, consultar métricas financieras del dashboard (incluido el valor y la ganancia potencial del inventario), modificar caja/configuración, gestionar compras/proveedores/categorías/usuarios, ver movimientos completos, respaldos e informes. El listado de stock bajo requiere sesión. La UI oculta las acciones que la política reserva a `ADMIN`; la autorización se aplica en el proceso principal mediante guardias reutilizables, sin confiar en el control de rutas del renderer.

Las excepciones públicas continúan limitadas a autenticación/recuperación, consulta de sesión, estado y finalización de la configuración inicial, comprobación mínima de salud y utilidades locales de diálogo/ventana. La identidad de auditoría se cubre en C-07, separada de la autorización C-06.

**Superficie declarada sin handler:** `src/frontend/preload/index.ts` y `src/env.d.ts` exponen `modal:create`, `modal:close` y `modal:focus`, pero no se encontró registro `ipcMain.handle` ni consumidor renderer para esos canales. No se incluyen entre los 93 handlers activos; queda pendiente decidir si retirar la API declarada o implementar esos canales antes de que exista un consumidor.

#### C-06. Aplicar autenticación y autorización en los handlers sensibles

- **Componentes probables:** `src/backend/ipc.ts`, `src/backend/auth/authorize.ts` y políticas/roles existentes.
- **Resultado esperado:** el proceso principal comprueba sesión y permisos en cada operación sensible, independientemente de las rutas protegidas de React. La validación queda centralizada en helpers reutilizables y no se confía en restricciones de navegación del renderer.
- **Dependencias:** C-05; verificar roles y consumidores frontend antes de asignar permisos.
- **Aceptación:** llamadas sin sesión o con rol insuficiente se rechazan antes de invocar servicios o modificar datos; las operaciones permitidas continúan funcionando según rol.

**Implementación C-06:** aplicada en `src/backend/ipc.ts` con guardias para sesiones `ADMIN`/`VENDEDOR` y operaciones exclusivas `ADMIN`; se mantuvieron públicas solo las excepciones documentadas. La UI oculta acciones no autorizadas en `Dashboard`, `Products`, `Sales`, `SalesHistory` y `Clients`. Las pruebas IPC verifican accesos anónimos, lectura de configuración y venta por `VENDEDOR`, denegaciones administrativas y operaciones permitidas a `ADMIN`; la cobertura ampliada de auditoría corresponde a C-08.

#### C-07. Derivar la identidad de auditoría desde la sesión del proceso principal

- **Componentes probables:** `src/backend/ipc.ts`, `src/backend/auth/session.ts`, servicios que registran actor y repositorios de auditoría.
- **Resultado esperado:** los cambios auditables reciben el identificador de usuario asociado a la sesión mantenida por el proceso principal; cualquier `userId` proporcionado por la interfaz se ignora o rechaza como identidad de auditoría.
- **Dependencias:** C-06 y localizar todos los puntos que aceptan un actor desde el renderer.
- **Aceptación:** una solicitud con un `userId` manipulado no altera el actor registrado; operaciones sin sesión no producen cambios auditables.

**Implementación C-07:** los handlers de ventas, clientes, catálogo/stock, caja, categorías, usuarios, proveedores y compras inyectan el ID de la sesión principal como actor, ignorando cualquier ID extra recibido por IPC. Se retiraron los parámetros de actor del preload y de `src/env.d.ts`; los IDs objetivo, como la cuenta afectada por `users:changePassword`, permanecen separados. Las pruebas IPC dirigidas verifican la sustitución del actor por la sesión en operaciones representativas; la expansión de cobertura queda en C-08.

#### C-08. Probar los permisos IPC y la identidad auditada

- **Componentes probables:** pruebas de autorización y handlers para `src/backend/auth/authorize.ts`, `src/backend/auth/session.ts` y `src/backend/ipc.ts`.
- **Resultado esperado:** cubrir acceso sin sesión, rol permitido/denegado y suplantación del identificador de auditoría en las operaciones representativas de cada dominio.
- **Dependencias:** C-05, C-06 y C-07.
- **Aceptación:** los casos autorizados llegan al servicio; los no autorizados no lo invocan ni mutan datos; la auditoría registra al usuario de sesión.

**Implementación C-08:** ampliada la suite `src/backend/__tests__/ipc.setup.test.ts` con rechazos anónimos y de `VENDEDOR` antes de invocar servicios, además de casos permitidos para `ADMIN`. Las pruebas verifican la identidad de sesión frente a IDs falsificados en ventas, clientes, catálogo/stock, caja, categorías, usuarios, proveedores y compras.

### P0 — Integridad del cálculo de ventas

#### C-09. Calcular el precio unitario desde el producto persistido

- **Hallazgo:** `SaleService.registerSale` usa el `unit_price` recibido en la solicitud; la validación de que sea no negativo no demuestra que coincida con el precio configurado para el producto.
- **Componentes probables:** `src/backend/services/SaleService.ts`, `src/shared/schemas.ts` y `src/infrastructure/persistence/PrismaSaleRepository.ts`.
- **Resultado esperado:** el servicio obtiene el precio vigente desde el repositorio y construye el importe con datos confiables; el cliente no puede fijar el precio final enviando un valor distinto.
- **Dependencias:** revisar el contrato de venta y la política comercial para productos cuyo precio cambie entre la selección y el registro.
- **Aceptación:** un precio manipulado en el payload no reduce ni aumenta el importe guardado; los casos válidos usan el precio definido por el backend.

**Implementación C-09:** `SaleService.registerSale` utiliza `price_sale` del producto obtenido desde persistencia para construir las líneas y calcular los importes, sin confiar en el `unit_price` del payload. `src/backend/services/__tests__/SaleService.test.ts` cubre precio manipulado y producto inexistente; C-14 y las tareas posteriores permanecen pendientes.

#### C-10. Validar cliente, descuentos e impuestos antes de persistir

- **Componentes probables:** `src/backend/services/SaleService.ts`, `src/backend/services/SettingsService.ts`, `src/shared/schemas.ts`, los modelos/DTOs de descuentos, `Discounts.tsx` y repositorios de clientes, descuentos y configuración.
- **Resultado esperado:** el backend confirma la existencia del cliente y que cada descuento esté activo, vigente y sea aplicable al producto/venta; tasas y reglas fiscales se obtienen de fuentes persistidas y validadas, no de importes calculados por la interfaz.
- **Dependencias:** C-09 y documentar las reglas de negocio actuales para descuentos, impuestos y ventas sin cliente.
- **Aceptación:** descuentos inexistentes, inactivos, vencidos o no aplicables y referencias de cliente inválidas se rechazan antes de persistir; los mínimos de compra usan el total del carrito, y los importes fiscales corresponden a las reglas persistidas, incluido el tratamiento de impuestos incluidos.

**Implementación C-10:** `SaleService.registerSale` valida el cliente efectivo (incluido el cliente general), rechaza descuentos inexistentes/inactivos/vencidos/no elegibles, y calcula el mínimo de compra con los precios persistidos de todas las líneas. Los impuestos se recalculan con configuración fiscal validada; los precios con impuesto incluido se desglosan sin sumarlo otra vez. Se añadió `expires_at` nullable con fecha inclusiva hasta el final del día local, edición/visualización en `Discounts.tsx`, filtrado en `PrismaDiscountRepository` y una migración Prisma más una actualización idempotente para instalaciones existentes en `migrationRunner`; las bases nuevas lo obtienen de `schema.sql`. `SettingsService` y `PrismaSettingsRepository` validan configuración fiscal al guardar y leer. Las pruebas dirigidas cubren 26 casos; build y ESLint finalizan sin errores. La migración no se aplicó a la base local durante esta entrega; `tsc --noEmit` sigue fallando por errores globales previos en contratos IPC, modelos y APIs de Zod, sin errores atribuibles específicamente a la lógica nueva de C-10.

#### C-11. Recalcular y validar los totales completos en el backend

- **Componentes probables:** `src/backend/services/SaleService.ts`, `src/shared/schemas.ts` y modelos/repo de ventas.
- **Resultado esperado:** subtotal, descuentos, impuestos y total se derivan de las líneas validadas y de reglas persistidas; los totales enviados por el renderer se ignoran o se usan solo como dato de comparación no autoritativo.
- **Dependencias:** C-09 y C-10; coordinar con la decisión futura de representación monetaria exacta de C-16.
- **Aceptación:** el backend rechaza datos estructuralmente inválidos y persiste importes coherentes entre detalle, subtotal, descuentos, impuestos y total para combinaciones de venta representativas.

**Implementación C-11:** `saleSchema` valida importes opcionales recibidos desde IPC y rechaza precios de línea/tipos de cambio no finitos o negativos, pero estos totales declarados por el renderer no se usan como autoridad. `SaleService` valida los precios persistidos de venta y compra, recalcula y redondea subtotal, descuentos, impuestos y total, y rechaza cualquier resultado monetario no finito o negativo antes de persistir. Las pruebas cubren totales de renderer manipulados, descuento más impuesto, precios inválidos y coherencia de los importes; 40 pruebas dirigidas, build y `git diff --check` pasaron. ESLint no reportó errores (5 advertencias `no-explicit-any`); la consistencia transaccional de persistencia se verifica en C-12.

#### C-12. Asegurar la consistencia transaccional entre venta, caja y stock

- **Componentes probables:** `src/infrastructure/persistence/PrismaSaleRepository.ts` y pruebas de integración de venta/inventario.
- **Resultado esperado:** los cálculos validados se registran junto con el descuento de inventario y los movimientos/caja dentro de la transacción existente; un error en cualquier parte revierte el conjunto.
- **Dependencias:** C-09 a C-11; preservar la transacción actual y modificarla solo si la cobertura revela una brecha.
- **Aceptación:** la venta correcta actualiza una sola vez total y stock; fallos de persistencia no dejan venta, movimiento de stock ni actualización de caja parciales.

**Implementación C-12:** `PrismaSaleRepository.registerSale` ya agrupa la creación de venta y detalle, el descuento condicional de stock, los movimientos de inventario y el incremento de caja en un único callback de `$transaction`; no captura errores, por lo que Prisma puede revertir la transacción cuando una operación falla. Añadí `src/infrastructure/persistence/__tests__/PrismaSaleRepository.transaction.test.ts` con siete pruebas de éxito y propagación de fallos en venta, detalle, stock, movimiento y caja, además de stock insuficiente. La suite enfocada pasa y ESLint no reporta errores (dos advertencias `no-explicit-any` preexistentes en el repositorio). Las pruebas usan un cliente transaccional simulado; no se verificó rollback contra SQLite real en esta entrega.

#### C-13. Añadir pruebas de seguridad y regresión para ventas

- **Componentes probables:** pruebas de `SaleService` y `PrismaSaleRepository` en sus ubicaciones de tests vigentes.
- **Resultado esperado:** cubrir precios manipulados, cliente inválido, descuentos no aplicables, totales y reversión de stock/caja ante error.
- **Dependencias:** C-09 a C-12; priorizar pruebas de servicio y de integración donde sea necesaria la garantía transaccional real.
- **Aceptación:** las pruebas demuestran tanto el rechazo de entradas manipuladas como la conservación de resultados y stock en el flujo válido.

**Implementación C-13:** Añadí a `src/backend/services/__tests__/SaleService.test.ts` pruebas para un carrito válido de varios productos que comprueba precios/costos persistidos y coherencia entre líneas, subtotal, impuesto y total pese a importes manipulados por el renderer, y para un carrito mixto con producto inexistente que no debe llegar al repositorio. Junto con las pruebas existentes de reglas de venta y `PrismaSaleRepository.transaction.test.ts`, pasaron 25 tests enfocados; ESLint y `git diff --check` también finalizaron correctamente. No se verificó rollback real contra SQLite: el binding local `better-sqlite3` está compilado con `NODE_MODULE_VERSION 145` y el Node actual requiere `137`; no se utilizó ni modificó `dev.sqlite3`.

### P1 — Recuperación segura de cuentas

#### C-14. Limitar intentos de recuperación y respuestas observables

- **Hallazgo:** el inicio de sesión usa un limitador de intentos, pero `verifySecurityAnswer` no muestra una protección equivalente; `getSecurityQuestion` distingue entre usuario inexistente y usuario con pregunta configurada.
- **Componentes probables:** `src/backend/services/AuthService.ts`, `src/backend/auth/rateLimiter.ts` y handlers de autenticación en `src/backend/ipc.ts`.
- **Resultado esperado:** aplicar límites adecuados a consultas y verificaciones de recuperación, y ofrecer respuestas externas que no revelen si una cuenta existe o tiene pregunta configurada, sin quitar información útil del flujo legítimo.
- **Dependencias:** revisar persistencia/alcance del limitador y definir política de bloqueo o enfriamiento que no permita denegación de servicio sencilla contra cuentas legítimas.
- **Aceptación:** intentos repetidos se limitan según la política documentada; las respuestas observables para identificadores existentes e inexistentes no permiten enumerar cuentas; el usuario válido puede recuperar su acceso.

**Implementación C-14:** `AuthService` aplica un límite compartido de cinco solicitudes por identificador normalizado durante una ventana/enfriamiento de un minuto a la consulta y verificación; el intento se reserva antes de operaciones asíncronas y una respuesta válida reinicia el contador. `getSecurityQuestion` ya no consulta ni devuelve la pregunta almacenada: muestra la misma instrucción genérica para cualquier identificador y, al alcanzar el límite, responde con un rechazo genérico. La verificación usa un hash bcrypt ficticio cuando la cuenta no existe o no tiene respuesta configurada y devuelve el mismo error para esos casos y para una respuesta incorrecta. `Login.tsx` informa que el usuario debe recordar su respuesta. Cuatro pruebas cubren respuestas uniformes, bloqueo/enfriamiento, recuperación válida tras el enfriamiento y concurrencia; las suites enfocadas de recuperación, alta inicial e IPC pasaron (20 pruebas). Build pasó; ESLint no reportó errores, con advertencias `no-explicit-any` preexistentes en `AuthService.ts` y `Login.tsx`. El limitador es en memoria del proceso, como el existente de login.

#### C-15. Probar los flujos de recuperación de contraseña

- **Componentes probables:** tests de `src/backend/services/AuthService.ts` y del limitador.
- **Resultado esperado:** cubrir límites, respuestas uniformes, usuario sin pregunta y recuperación correcta.
- **Dependencias:** C-14.
- **Aceptación:** pruebas de servicio confirman que el límite se aplica a pregunta y respuesta y que la recuperación legítima conserva el comportamiento esperado.

**Implementación C-15:** Amplié `src/backend/services/__tests__/AuthService.recovery.test.ts` con un recorrido válido de recuperación: normaliza la respuesta, emite el token, persiste un hash bcrypt de la nueva contraseña y rechaza el uso repetido del token. Junto con las pruebas existentes, se cubren respuestas uniformes, usuario sin respuesta configurada, límites y enfriamiento, éxito tras el enfriamiento y concurrencia. Las cinco pruebas enfocadas pasaron; ESLint y `git diff --check` finalizaron sin errores. No fue necesario modificar lógica productiva.

### P1 — Exactitud monetaria

#### C-16. Definir la representación monetaria objetivo y su alcance

- **Hallazgo:** `prisma/schema.prisma` declara varios importes como `Float`; los redondeos puntuales del servicio no garantizan exactitud en todos los cálculos acumulados.
- **Componentes probables:** `src/domain/value-objects/Money.ts`, servicios de ventas/compras/caja, repositorios Prisma y `prisma/schema.prisma`.
- **Resultado esperado:** decidir una representación exacta apropiada para la moneda y reglas del producto (por ejemplo, unidades menores enteras o decimal con escala acordada) y catalogar cada campo/cálculo afectado antes de cambiar el esquema.
- **Dependencias:** definir escala, redondeo, compatibilidad del ORM/SQLite y tratamiento de valores históricos; coordinar con C-11.
- **Aceptación:** una propuesta documentada incluye inventario de campos monetarios, reglas de conversión/redondeo, ejemplos límite y estrategia de compatibilidad/restauración de copias de seguridad.

**Evaluación C-16 (propuesta, no migración):** Se recomienda representar el dinero como unidades menores enteras con escala de dos decimales (100 unidades por unidad monetaria) y persistirlas como `BigInt` de Prisma, que el conector SQLite mapea a `INTEGER`. La aritmética de dominio debe usar `bigint`; no se deben enviar valores Prisma `BigInt` directamente a JSON. Los DTO/IPC deben transportar conteos enteros de unidades menores como `number` solo después de comprobar `Number.isSafeInteger` y límites de negocio, o usar cadenas decimales si exceden el rango seguro; la interfaz convierte a formato decimal solo para entrada/presentación y no decide totales. Esta propuesta evita el límite de `Int` de 32 bits y no depende de la afinidad `DECIMAL` de SQLite para obtener aritmética decimal exacta. La documentación Prisma consultada confirma el mapeo `BigInt` → `INTEGER` para SQLite y advierte que BigInt no se serializa con `JSON.stringify` sin conversión explícita: [SQLite connector de Prisma ORM v7](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/sqlite) y [BigInt en Prisma Client](https://www.prisma.io/docs/orm/v7/prisma-client/special-fields-and-types).

**Inventario monetario del esquema actual:** hay 17 campos siempre monetarios: `Product.price_purchase`/`price_sale`; `CashRegister.opening_amount`/`total_sales`/`closing_amount`/`difference`; `Sale.total`/`subtotal`/`tax_amount`/`discount_total`; `SaleItem.unit_price`/`purchase_price`/`discount_amount`/`final_unit_price`; `Purchase.total_amount`; `PurchaseItem.unit_cost`; y `Discount.min_purchase_amount`. `Discount.value` y `SaleItem.discount_value` son monetarios solo con `type = FIXED_AMOUNT`; cuando `type = PERCENTAGE` expresan un porcentaje y no deben convertirse a centavos. `Sale.exchange_rate`, `Setting.exchange_rate_usd_ves` y la tasa fiscal tampoco son importes y se mantienen fuera de la migración monetaria. El contrato confirmado con los flujos actuales es guardar los importes base en USD y derivar la presentación en VES con la tasa USD→VES; la tasa de cambio guardada en cada venta se conserva como dato histórico, no se recalcula con la tasa actual.

**Reglas aplicadas en C-17:** las entradas monetarias decimales se convierten una vez a centavos, los cálculos del dominio usan `bigint` y las conversiones a `number` se rechazan fuera del rango seguro. Los porcentajes condicionales de descuentos se guardan en una escala explícita de 1.000.000 unidades por punto porcentual; las tasas fiscales y cambiarias permanecen en sus campos de tasa existentes. El redondeo monetario es al centavo más próximo con empate hacia arriba; descuentos se redondean por línea e impuestos en el límite definido por C-11. No se derivan los totales persistidos desde `final_unit_price`; los valores de línea y factura validados son la fuente de conciliación. Se verifican `0.10 + 0.20 = 30` centavos; `1.99 × 3 = 597` centavos; `1.005` → `101` centavos; y un total con impuesto incluido de `$1.16` al 16% → `$1.00` de subtotal y `$0.16` de impuesto.

**Compatibilidad y recuperación aplicadas:** la migración desde columnas `REAL` valida tipos, valores finitos y rango antes de escribir, crea una copia consistente con `VACUUM INTO`, reconstruye tablas monetarias en una transacción y comprueba conteos, secuencias e integridad referencial antes del `COMMIT`. Conserva IDs, relaciones y campos no monetarios, incluidos `Sale.exchange_rate`; no recalcula ventas históricas con precios/tasas actuales. Una falla revierte la transacción y la copia previa queda disponible para restauración manual. Se probaron en bases SQLite aisladas los datos nulos, los campos condicionales, los valores que requieren redondeo, las relaciones, las secuencias, el rollback y la apertura de la copia previa. No se ha migrado `dev.sqlite3` ni ningún respaldo del usuario; la conversión real queda para el próximo arranque/aprobación operativa.

#### C-17. Implementar la migración monetaria exacta

- **Componentes probables:** `prisma/schema.prisma`, migraciones de Prisma, `Money.ts` y repositorios/servicios monetarios identificados en C-16.
- **Resultado esperado:** migrar de forma controlada los campos monetarios a unidades menores enteras, conservar los importes históricos según la regla decimal aprobada y mantener las tasas separadas de los importes.
- **Dependencias:** C-16 y aprobación de implementación otorgada para esta tarea.
- **Aceptación:** los importes y relaciones se conservan según la conversión acordada; cálculos, límites, respaldo, rollback y restauración desde copia pasan pruebas aisladas antes de usar una base real.

**Implementación C-17:** `prisma/schema.prisma` y `prisma/schema.sql` usan `BigInt`/`INTEGER` para los campos monetarios; valores condicionales de descuentos usan centavos o escala de porcentaje según su tipo. `Money.ts` calcula con `bigint` y redondeo decimal mitad hacia arriba; `moneyCodec.ts` valida rangos y `moneyMappers.ts` transforma resultados Prisma a números decimales seguros antes de exponerlos a servicios/IPC/JSON. Se actualizaron persistencia de productos, ventas, compras, caja, descuentos y agregados del dashboard, sin modificar la API decimal de React. La migración `20261222140000_exact_money` crea una copia `VACUUM INTO`, valida/conserva filas y relaciones, conserva la tasa histórica de cambio y ejecuta el reemplazo transaccional con verificación de claves foráneas. Las pruebas SQLite aisladas cubren conversión 1.005, porcentajes y montos fijos, nulos, secuencias, referencias, rollback, copia legible y serialización sin `BigInt` crudo. Prisma validate/generate, build y las 158 pruebas pasan; ESLint dirigido reporta cero errores (47 advertencias). El lint global no pasa por tres archivos fuera de los proyectos TS configurados y `tsc --noEmit` conserva errores globales en APIs, tipos y pruebas ajenos a C-17. No se ejecutó sobre `dev.sqlite3`; la migración real queda para el siguiente arranque de una base legado, con copia automática previa y revisión operativa de esa copia.

### P2 — Mantenibilidad, regresión y documentación

#### C-18. Consolidar pruebas de regresión de los riesgos prioritarios

- **Componentes probables:** pruebas de configuración, autorización IPC, ventas/inventario, recuperación y dinero exacto en los paquetes afectados.
- **Resultado esperado:** reunir casos críticos de C-04, C-08, C-13, C-15 y C-17 en una suite ejecutable y adecuada para CI.
- **Dependencias:** implementar las tareas correctivas correspondientes; no sustituye sus pruebas específicas.
- **Aceptación:** la suite cubre escenarios de rechazo y éxito, corre localmente de forma repetible y se integra en la verificación automatizada disponible.

**Implementación C-18:** Se añadió el script `pnpm run test:regression` a `package.json`, que ejecuta los casos prioritarios de configuración inicial, autorización/auditoría IPC, ventas y transacciones, recuperación de contraseñas y dinero exacto/migración. El comando pasó 10 archivos y 111 pruebas; `pnpm run test:run` pasó la suite completa (19 archivos, 158 pruebas). La prueba de migración monetaria crea y limpia bases SQLite temporales, sin usar `dev.sqlite3`. No existe un workflow de CI en el repositorio; el script queda disponible para invocarlo desde la automatización cuando se configure.

#### C-19. Evaluar la división de `src/backend/ipc.ts` por dominio

- **Componentes probables:** `src/backend/ipc.ts`, `src/backend/auth/authorize.ts` y módulos de handlers por dominio.
- **Resultado esperado:** separar registro de handlers solo si reduce el acoplamiento y mejora la revisión de permisos, preservando nombres de canales y contrato frontend.
- **Dependencias:** C-05/C-06; realizar después de clasificar y probar los canales para evitar cambios funcionales inadvertidos.
- **Aceptación:** cada módulo de dominio tiene límites claros, los canales existentes mantienen comportamiento y las pruebas de autorización/regresión pasan; si la separación no aporta claridad, registrar la decisión de no dividir.

**Implementación C-19:** El registro quedó dividido en siete módulos de dominio (`systemHandlers.ts`, `settingsHandlers.ts`, `authSetupHandlers.ts`, `catalogHandlers.ts`, `salesCashHandlers.ts`, `administrationHandlers.ts` y `reportHandlers.ts`), con dependencias compartidas de contenedor/sesión/autorización en `src/backend/ipc/shared.ts`. `src/backend/ipc.ts` conserva `setupIpcHandlers()` como fachada y `src/backend/index.ts` mantiene el mismo punto de integración. Se preservaron los 88 canales y sus guardias/actores auditados; `ipc.setup.test.ts` confirma el total, unicidad y presencia de canales representativos de cada dominio. La regresión prioritaria pasó 10 archivos y 112 pruebas, el build terminó correctamente y ESLint dirigido reportó 0 errores (75 advertencias, principalmente `any`, bindings de error no usados y rutas de exportación). No se cambió el contrato `window.api` ni la lógica de negocio.

#### C-20. Alinear la documentación del proyecto con el estado implementado

- **Componentes probables:** `README.md` y `DOCUMENTACION.md`.
- **Resultado esperado:** revisar versiones declaradas, roadmap y módulos descritos frente a `package.json` y el código; corregir referencias obsoletas sin presentar tareas pendientes como implementadas.
- **Dependencias:** verificar el estado real de cada dato al ejecutar esta tarea; no depender de una migración futura.
- **Aceptación:** versiones, funcionalidades disponibles y roadmap coinciden con la configuración/código actual y los documentos no contradicen entre sí.

**Implementación C-20:** Se actualizaron `README.md` y `DOCUMENTACION.md` para coincidir con las versiones declaradas en `package.json`, los scripts actuales, módulos disponibles, roles y estructura de handlers IPC. Se documentaron precios/totales recalculados en backend, descuentos con vencimiento, importes persistidos como centavos exactos, recuperación genérica, las limitaciones de migración, el addon nativo y los targets Windows/Linux; también se corrigieron instrucciones de desarrollo que podían borrar datos y se dejó explícita la diferencia entre la ruta de Prisma CLI y la que usa el servicio de respaldos en desarrollo. Tauri permanece como evaluación futura y el repositorio no tiene workflow CI. Cambio documental únicamente; se revisó la coherencia contra el código y `git diff --check`.

## Evaluación estratégica: sustituir Electron por Tauri

### Acoplamientos actuales que condicionan la migración

| Área | Estado observado | Trabajo que exige una migración |
| --- | --- | --- |
| Ciclo de vida y ventana | `src/backend/index.ts` crea la ventana, aplica CSP en producción, atiende foco/activación y cierra la aplicación según plataforma. | Sustituir bootstrap, eventos y configuración de ventana por el host Tauri; verificar comportamiento de foco y ciclo de vida en Windows y Linux. |
| Contrato de interfaz | `src/frontend/preload/index.ts` expone un objeto `window.api` con operaciones de setup, autenticación, ventas, caja, inventario, compras, reportes y escritorio; `src/env.d.ts` describe sus tipos y las pantallas React lo consumen. | Mantener temporalmente una fachada compatible o adaptar esa fachada a `invoke` de Tauri. No es necesario reescribir los componentes React si se conserva el contrato; sí se deben revisar tipos, errores y serialización de fechas/bytes. |
| Handlers y autorización | `src/backend/ipc.ts` registra handlers de muchos dominios; algunos reportes también abren directamente diálogos Electron. La autorización se apoya en `src/backend/auth/authorize.ts` y `src/backend/auth/session.ts`. | Definir comandos por caso de uso y reproducir validación, permisos y sesión dentro del backend Rust. No tratar el hecho de invocar un comando desde una UI local como autorización suficiente. |
| Servicios de dominio | `src/backend/services/*` contiene las reglas existentes y `src/backend/di/container.ts` construye repositorios, servicios, reportes, respaldos y scheduler. | Una ruta Rust reimplementa reglas y dependencias; una fachada/DTO por operación facilita probar paridad y evita trasladar lógica a React. |
| Persistencia | `prisma/schema.prisma`, Prisma 7, `@prisma/adapter-better-sqlite3` y `better-sqlite3` proveen el acceso SQLite. | Para Rust hay que elegir e integrar una capa SQLite, transacciones, consultas y migraciones; no asumir que el archivo SQLite garantiza por sí solo compatibilidad de esquema o semántica. El sidecar conserva el acceso Prisma actual. |
| Rutas y arranque de datos | `src/backend/env.ts` obtiene `app.getPath('userData')` y define `dev.sqlite3`. `src/backend/utils/migrationRunner.ts` localiza `prisma/schema.sql` y lo aplica si no detecta la tabla `users`; `index.ts` conecta Prisma y luego ejecuta este inicializador. | Definir rutas persistentes estables en Windows/Linux y una estrategia explícita de migraciones/versionado. Probar apertura de copias de bases antiguas antes de cualquier escritura. |
| Respaldos | `src/infrastructure/backup/ElectronBackupService.ts` obtiene ruta de base y carpeta con Electron; crea, lista, restaura y elimina archivos comprimidos, valida que las rutas pertenezcan a la carpeta y crea respaldos programados. | Reemplazar la obtención de rutas/APIs Electron y preservar formato, validaciones, restauración previa y scheduler. Validar restauración real antes de migrar datos. |
| Reportes | `ReportService` delega PDF/Excel a generadores de infraestructura; los handlers de `ipc.ts` usan diálogo de guardado para exportar reportes, comprobantes y cierres de caja. | Portar o sustituir generadores, conservar datos/formato y enlazar con el diálogo nativo de guardado; verificar que la escritura sea segura y no bloquee el hilo de UI. |
| Tareas programadas | `src/backend/index.ts` inicia `SchedulerService` al arrancar la app; el servicio usa reportes/respaldos. | Replicar cuándo y cuántas veces corren las tareas, su comportamiento cuando la ventana se cierra, y evitar ejecuciones duplicadas o respaldos incompletos. |
| Distribución | `electron-builder.config.cjs` empaqueta `node_modules`, Prisma y `better-sqlite3`, incluye `prisma/schema.sql` y declara Windows Squirrel x64 y Linux AppImage/DEB x64. | Crear paquetes firmables/instalables Tauri y validar dependencias nativas de cada plataforma; decidir cómo se publican actualizaciones y cómo se preserva `userData`. |

### Inventario de funciones de escritorio y revisión pendiente

- **Ventana/ciclo de vida:** ventana principal, activación/foco, comportamiento al cerrar y CSP se implementan en `src/backend/index.ts`.
- **Diálogos:** las exportaciones usan `dialog.showSaveDialog`; el inicio también muestra errores de base de datos/migración. El contrato preload incluye diálogo de confirmación, apertura y guardado.
- **Persistencia y archivos:** las rutas de base de datos y respaldos dependen del directorio de usuario; las operaciones de respaldo/restauración son funciones de producto, no detalles opcionales de la ventana.
- **Scheduler y reportes:** el scheduler se inicia en el bootstrap y genera respaldos/reportes; la exportación de PDF/XLSX pide una ruta de guardado.
- **Canales por confirmar:** el preload expone `modal:create/close/focus`, pero la búsqueda estática no encontró handlers `ipcMain` correspondientes ni consumidores React; `window:focus/is-ready` tampoco mostró consumidores de interfaz más allá de la exposición y su definición de tipos. Antes de portarlos o eliminarlos, verificar uso dinámico, ramas y versiones de UI soportadas. No se deben tratar canales expuestos como funcionalidad activa sin evidencia.
- **Canales con uso no uniforme:** las funciones genéricas de apertura/guardado de diálogo están expuestas, pero parte de los usos actuales invoca Electron directamente desde el proceso principal. Inventariar consumidores concretos para evitar duplicar APIs en el destino.

### Comparación de arquitecturas Tauri

| Criterio | Tauri + backend Rust (ruta prioritaria) | Tauri + backend TypeScript como sidecar Node |
| --- | --- | --- |
| Reutilización y esfuerzo inicial | Conserva React, pero implica reimplementar servicios, autorización, adaptadores SQLite, reportes, scheduler y respaldo. Es la mayor inversión y requiere experiencia Rust. | Reutiliza buena parte de servicios, Prisma y reglas actuales; aun así exige crear protocolo RPC, lifecycle supervisado, manejo de fallos y adaptar capacidades Electron. |
| Persistencia y datos | SQLite puede mantenerse como formato si Rust accede de forma compatible; hay que traducir esquema, consultas, transacciones y migraciones con verificación de paridad. | Conserva el driver Prisma/SQLite y reduce cambios de persistencia, aunque el empaquetado del runtime Node, Prisma y `better-sqlite3` sigue siendo parte crítica. |
| API y seguridad | Los comandos Tauri reemplazan handlers IPC. Permiten definir una superficie deliberada, pero cada comando debe validar payload, autorización, sesión, errores y operaciones auditadas; el frontend no es autoridad. | La UI se comunica con el proceso sidecar por RPC local. Deben autenticarse/aislarse los mensajes, validar origen y esquema, restringir el endpoint y evitar exposición a otros procesos; no trasladar ciegamente la confianza del renderer. |
| Funciones nativas | Ventanas, diálogos, rutas de datos y capacidades de archivos se resuelven con APIs/plugins Tauri y permisos declarados; se requiere paridad para cada operación. | El sidecar no conserva APIs Electron: RPC hacia el host Tauri sigue siendo necesario para diálogos, rutas y ventanas; se suma coordinación entre dos procesos además del host. |
| Reportes y scheduler | Necesita equivalentes Rust o una estrategia temporal para generadores; scheduler debe vivir en el backend/host con reglas claras de ciclo de vida. | Puede conservar generadores y scheduler TypeScript; el sidecar debe arrancar, detenerse, reiniciarse y reportar errores correctamente junto con Tauri. |
| Distribución y mantenimiento | Reduce la dependencia de Node en el backend final, pero incorpora compilación/validación Rust y dependencias WebView específicas de cada SO; no se presupone que los instaladores resulten automáticamente menores o más simples. | Requiere entregar y actualizar runtime/sidecar Node y dependencias nativas correctas por plataforma, además de Tauri. El empaquetado actual con Electron no se reutiliza sin cambios. |
| Riesgo principal | Regresiones funcionales o de datos por reescritura amplia y diferencia de reglas entre TypeScript y Rust. | Mayor complejidad operativa y de seguridad por RPC/lifecycle entre procesos, y persistencia de dependencias nativas de Node. |

### Recomendación y condiciones de decisión

La ruta que se recomienda **evaluar primero** es Tauri con frontend React conservado y backend de dominio/persistencia reescrito en Rust, usando comandos explícitos. Esta prioridad responde a la preferencia expresada y permite retirar progresivamente el runtime Node del producto final, pero no es autorización para migrar ni prueba de que resulte más barata, más pequeña o más segura por defecto. El sidecar Node queda como alternativa comparativa de menor reescritura, no como solución sin coste.

Antes de comprometer una reescritura completa, la prueba de concepto debe demostrar, como mínimo:

1. Abrir una **copia** de una base SQLite representativa, comprobar esquema/versiones y lecturas sin pérdida ni alteración inesperada.
2. Ejecutar una operación de servicio representativa con un comando Tauri, validación de datos y permisos; cubrir respuesta válida y rechazo.
3. Comparar una venta y una operación de inventario entre versiones usando los mismos datos, incluyendo totales y movimientos de stock.
4. Probar respaldo/restauración, ruta persistente de usuario, diálogo de guardado y exportación de un reporte en Windows y Linux.
5. Confirmar dependencias de compilación/ejecución, tamaño real de paquetes, instalación limpia, actualización y recuperación ante fallo; comparar con el coste de un sidecar Node empaquetado.

**Criterio para seguir:** no retirar Electron hasta demostrar paridad de permisos y operaciones, compatibilidad/recuperación de datos, reportes y respaldos, además de distribución verificable en ambos sistemas soportados. Si la prueba Rust falla en compatibilidad o costo, revaluar el sidecar con sus requisitos explícitos de RPC, runtime y soporte; no migrar por inercia.

