---
sessionId: session-261222-101143-1lw0
---

# Requisitos

### Objetivo
Crear `PLAN_CORRECCIONES.md` en la raíz como backlog priorizado de los riesgos identificados y como análisis de viabilidad para sustituir Electron por Tauri, desglosando las correcciones y una posible migración en tareas pequeñas.

### Alcance
- Documentar los riesgos de configuración inicial, autorización IPC, cálculo de ventas, recuperación de contraseñas y exactitud monetaria.
- Evaluar las rutas de migración a Tauri: priorizar una reescritura del backend en Rust y comparar la conservación del backend TypeScript como sidecar Node.
- Registrar impactos, dependencias, riesgos de datos, funciones nativas y distribución para Windows/Linux, más una secuencia de implementación posterior con criterios de aceptación.
- Como seguimiento autorizado, C-01 a C-20 están en alcance. C-17 debe aplicar la representación exacta aprobada en C-16 con una migración segura y probada sobre copias aisladas; no modificar la base de desarrollo ni los respaldos existentes. C-18 consolida pruebas existentes y añade únicamente la cobertura o configuración faltante. C-19 evalúa y, si aporta claridad, divide los handlers IPC por dominio preservando canales, contrato y permisos. C-20 actualiza `README.md` y `DOCUMENTACION.md` contra el estado real del código y las dependencias, sin declarar migraciones futuras como realizadas. No crear un esqueleto Tauri ni ejecutar una migración de plataforma.

# Diseño técnico

### Implementación actual relevante
- `src/backend/index.ts` controla el ciclo de vida Electron, la ventana, diálogos nativos, la inicialización de Prisma, migraciones y tareas programadas.
- `src/frontend/preload/index.ts` expone `window.api`; `src/env.d.ts` define su contrato y muchas páginas React lo consumen. `src/backend/ipc.ts` concentra los handlers de dominio y de funciones de escritorio.
- `src/backend/di/container.ts` conecta repositorios Prisma y servicios de aplicación, pero inyecta `ElectronBackupService`. `src/backend/env.ts`, `src/backend/utils/migrationRunner.ts` y `src/infrastructure/backup/ElectronBackupService.ts` dependen de rutas y APIs de Electron.
- `prisma/schema.prisma`, `@prisma/adapter-better-sqlite3` y `better-sqlite3` forman la persistencia actual. `vite.config.js`, `package.json` y `electron-builder.config.cjs` configuran el desarrollo y los instaladores Electron para Windows/Linux.
- `README.md` y `DOCUMENTACION.md` describen partes de la aplicación, aunque deben contrastarse con el estado real al documentar cambios.

### Decisión de análisis para Tauri
Priorizar como destino evaluado una aplicación Tauri con frontend React existente y backend de dominio/persistencia reescrito en Rust, exponiendo operaciones mediante comandos Tauri. Comparar explícitamente con una alternativa de menor reescritura: conservar servicios TypeScript, Prisma y SQLite en un proceso Node sidecar y conectarlo con Tauri mediante RPC. La recomendación no debe considerarse autorización para migrar ni una decisión irreversible: debe exponer costos, riesgos y condiciones que requieran una prueba de concepto.

La comparación debe cubrir la sustitución del contrato `window.api`/IPC, servicios y autorización, Prisma y acceso SQLite, preservación de la base y respaldos, rutas de datos de usuario, diálogos/ventanas, tareas programadas, reportes, seguridad del puente UI-backend y empaquetado/actualizaciones para los sistemas soportados actualmente.

### Archivo y organización propuesta
Crear `PLAN_CORRECCIONES.md` con prioridades, hallazgos y tareas accionables. Cada tarea identificará archivos o componentes probables, resultado esperado, dependencias y criterio de aceptación. Mantener diferenciados el backlog correctivo inmediato y la evaluación/hoja de ruta Tauri; la migración será un bloque estratégico posterior, no un prerrequisito para cerrar las correcciones de seguridad.

### Correcciones a documentar
- **Prioridad alta:** hacer que `setup:complete` sea de una sola ejecución y segura ante concurrencia; autorizar todos los handlers sensibles y derivar la identidad de auditoría desde la sesión del proceso principal; recalcular precios, descuentos e impuestos en el backend antes de registrar ventas.
- **Prioridad media:** limitar intentos y reducir filtraciones en recuperación de contraseña; evaluar una representación monetaria exacta en vez de `Float`.
- **Mantenibilidad y verificación:** considerar dividir `ipc.ts` por dominio, añadir pruebas de configuración, autorización, ventas e inventario, y actualizar referencias desfasadas de `README.md` y `DOCUMENTACION.md`.

### Riesgos de la migración a registrar
- La reescritura Rust reemplaza una parte amplia y funcional del backend; la paridad de reglas, permisos y comportamiento de ventas/inventario debe validarse antes de retirar Electron.
- La base SQLite existente debe abrirse o migrarse sin pérdida de datos, incluyendo versiones de esquema, datos de usuarios, ventas y respaldos; el plan debe definir una prueba de compatibilidad y recuperación.
- Los usos de APIs de escritorio no se limitan a crear una ventana: incluyen rutas de usuario, diálogos de guardar, ciclo de vida, inicio de scheduler y exportación de reportes. La revisión debe inventariar todas las operaciones activas y distinguirlas de canales aparentemente sin consumidores.
- La alternativa sidecar conserva más lógica, pero agrega distribución y coordinación de un runtime Node, mensajes RPC y lifecycle entre procesos; debe documentarse como comparativa, no asumirse gratuita.

# Validación

### Criterios de aceptación
- `PLAN_CORRECCIONES.md` registra los hallazgos correctivos por prioridad con tareas pequeñas, dependencias y criterios verificables.
- El apartado Tauri compara backend Rust y sidecar Node desde los acoplamientos reales del proyecto, identifica beneficios, costos, riesgos y requisitos de paridad, y prioriza Rust según la preferencia expresada.
- La hoja de ruta de migración separa inventario/contratos, prueba de persistencia y datos, sustitución progresiva de backend/API, funciones nativas y empaquetado/pruebas de paridad; no afirma que la migración ya se realizó.
- C-05 permanece documentada, C-06 aplica guardias en el proceso principal, C-07 obtiene la identidad de auditoría desde la sesión del proceso principal, C-08 prueba esos controles, C-09 usa el precio persistido y C-10 valida cliente, descuentos, vigencia e impuestos desde persistencia.

# Delivery Steps

### ✓ Step 1: Registrar correcciones de seguridad prioritarias
El backlog contiene tareas verificables para el alta inicial y el control de acceso de operaciones IPC sensibles.
- Crear `PLAN_CORRECCIONES.md` con propósito, prioridades y estado estático de los hallazgos.
- Separar la corrección de `setup:complete` en validación inicial, protección frente a concurrencia y pruebas.
- Desglosar autenticación/autorización de handlers por dominio y uso de sesión del proceso principal para auditoría.
- Referenciar `src/backend/ipc.ts`, `src/backend/auth/authorize.ts` y `src/backend/auth/session.ts` como puntos de implementación.

### ✓ Step 2: Documentar la integridad del flujo de ventas
El documento define tareas para calcular importes con datos de backend y mantener consistencia transaccional.
- Desglosar validación de precio persistido, aplicabilidad de descuentos e impuestos en `SaleService` y sus esquemas.
- Identificar pruebas de precios/clientes manipulados, descuentos no aplicables, totales y stock.
- Referenciar `src/backend/services/SaleService.ts`, `src/shared/schemas.ts` y `src/infrastructure/persistence/PrismaSaleRepository.ts`.

### ✓ Step 3: Completar riesgos restantes y mejoras de mantenimiento
El backlog incluye recuperación de cuentas, exactitud monetaria, pruebas y documentación como tareas separadas.
- Añadir limitación de intentos y reducción de enumeración en `AuthService`.
- Desglosar evaluación de dinero exacto y el alcance de migración de campos monetarios en Prisma.
- Separar pruebas de regresión, división eventual de handlers y actualización de `README.md`/`DOCUMENTACION.md`, con dependencias y criterios de cierre.

### ✓ Step 4: Evaluar viabilidad y arquitectura de reemplazo con Tauri
El documento contiene una comparación basada en el acoplamiento real del proyecto y una recomendación priorizada por Rust.
- Mapear responsabilidades de `index.ts`, `ipc.ts`, `preload/index.ts`, `env.ts`, `migrationRunner.ts`, `container.ts` y `ElectronBackupService.ts` hacia el host Tauri.
- Comparar backend Rust con comandos Tauri frente a backend TypeScript/Prisma en sidecar Node, incluyendo costos, tamaño/operación, seguridad y mantenimiento.
- Analizar preservación de SQLite/datos, autenticación, servicios, respaldos, reportes, diálogos, scheduler y distribución Windows/Linux.
- Registrar supuestos y criterios de decisión que deban resolverse mediante una prueba de concepto, sin implementarla en esta entrega.

### ✓ Step 5: Desglosar una hoja de ruta futura de migración y paridad
El backlog propone una secuencia incremental y verificable para la posible migración sin mezclarla con las correcciones inmediatas.
- Separar inventario de contratos/casos de uso y definición de paridad funcional del frontend React.
- Planificar una prueba de concepto de Rust/Tauri que valide apertura de una copia de la base SQLite, una operación de servicio representativa y el puente de comandos antes de decidir el reemplazo completo.
- Dividir la ruta posterior en persistencia y compatibilidad de datos, portado de servicios/autorización, reemplazo de `window.api` y funciones de escritorio, y empaquetado más pruebas de paridad en Windows/Linux.
- Definir criterios de no pérdida de datos, comportamiento equivalente de ventas/inventario, permisos, respaldos y generación/exportación de reportes antes de retirar Electron.

### ✓ Step 6: Implementar la revalidación del alta inicial (C-01)
El proceso principal verifica el estado persistido de usuarios al completar la configuración y rechaza el alta si ya existe una cuenta.
- Revisar el handler `setup:complete`, los servicios/repositorios de usuarios y las pruebas actuales.
- Implementar la comprobación en backend sin confiar en el renderer; dejar protección concurrente para C-02.
- Añadir o adaptar pruebas para instalación vacía y configuración ya completada, verificando que el rechazo no cree ni modifique usuarios.

### ✓ Step 7: Hacer atómica el alta inicial (C-02)
La comprobación de que no existan usuarios y la creación del administrador inicial se ejecutan como una operación segura ante solicitudes concurrentes.
- Revisar las capacidades transaccionales de `IUserRepository` y `PrismaUserRepository` y el flujo C-01 existente.
- Implementar el control de concurrencia en la capa de persistencia/servicio manteniendo la validación del backend.
- Añadir pruebas que demuestren que solicitudes concurrentes no crean más de un administrador y que los errores no dejan un estado parcial.

### ✓ Step 8: Eliminar la reutilización de usuarios sin autenticación válida (C-03)
Las solicitudes a `setup:complete` posteriores al alta inicial fallan sin crear ni establecer una sesión para una cuenta existente.
- Revisar el handler de configuración, la autenticación y las pruebas actuales.
- Eliminar la rama que busca y reutiliza un usuario cuando falla el alta inicial; conservar el inicio de sesión existente con verificación de contraseña.
- Añadir pruebas que demuestren que las llamadas repetidas no crean una sesión ni alteran usuarios y que el login válido sigue requiriendo la contraseña correcta.

### ✓ Step 9: Añadir pruebas del alta inicial y sus casos negativos (C-04)
Las pruebas cubren la instalación vacía, alta ya completada, solicitudes repetidas y concurrencia, verificando que los rechazos no alteren cuentas ni sesión.
- Revisar pruebas actuales de `setup:complete`, `AuthService` y `PrismaUserRepository` para identificar cobertura existente.
- Añadir solo pruebas faltantes para aceptación de alta inicial, rechazo posterior, repetición y concurrencia; no cambiar código productivo.
- Ejecutar la suite enfocada y confirmar que solo una solicitud concurrente crea el administrador inicial.

### ✓ Step 10: Inventariar y clasificar los handlers IPC (C-05)
La matriz documenta por canal el dominio, acceso público o necesidad de sesión/rol, validación de entrada y consumidores del contrato `window.api`, sin modificar permisos productivos.
- Revisar los handlers de `src/backend/ipc.ts`, las políticas existentes en `src/backend/auth/authorize.ts` y el contrato/consumidores `window.api`.
- Registrar todos los canales activos y clasificarlos por dominio y riesgo, incluyendo ventas, inventario/productos, caja, usuarios, respaldos y operaciones administrativas; justificar excepciones públicas.
- Incorporar la matriz en `PLAN_CORRECCIONES.md` como base de C-06, evitando cambiar código de autorización.
- Verificar que todo handler registrado esté clasificado y que cada excepción pública tenga justificación explícita.

### ✓ Step 11: Aplicar autorización en handlers IPC sensibles (C-06)
Los handlers sensibles requieren sesión `ADMIN`/`VENDEDOR` o el rol `ADMIN` según la operación; solo se mantienen públicos los canales de autenticación/configuración inicial y utilidades locales justificadas.
- Revisar la matriz C-05 y confirmar los roles reales (`ADMIN` y `VENDEDOR`) y los permisos elevados acordados para cambios de catálogo/stock, anulaciones, bajas de clientes y métricas financieras.
- Aplicar guardias reutilizables en los handlers sensibles de dashboard, caja, configuración, clientes, productos, ventas, categorías, proveedores, compras, respaldos e informes.
- Mantener las escrituras administrativas con `ADMIN`, permitir a `VENDEDOR` los flujos operativos y sus lecturas de configuración fiscal/cambiaria; la identidad de auditoría enviada por renderer queda fuera del alcance específico de C-06 (C-07).
- Añadir pruebas IPC de acceso anónimo, autorización de `VENDEDOR`/`ADMIN`, denegaciones y canales públicos; comprobar que los handlers denegados no invoquen servicios.
- Ejecutar la suite IPC enfocada, el build y ESLint de los archivos afectados; el chequeo global TypeScript conserva errores preexistentes en otras áreas.

### ✓ Step 12: Derivar identidad de auditoría desde la sesión (C-07)
Los handlers IPC que registran operaciones usan el usuario autenticado almacenado en el proceso principal y no confían en el `userId` enviado por el renderer.
- Revisar los handlers que reciben `userId`, la sesión de `src/backend/auth/session.ts` y los servicios/repositorios que persisten identidad de auditoría.
- Sustituir en las operaciones protegidas el identificador de renderer por el identificador de la sesión; conservar la validación de roles de C-06 y no alterar las excepciones públicas que no registran auditoría de usuario.
- Añadir pruebas que envíen un `userId` falsificado y verifiquen que se persiste el de sesión, además de casos anónimos/denegados sin invocación de servicios.
- Ejecutar pruebas IPC dirigidas, build y ESLint de los archivos afectados; comprobar `git diff --check`.

### ✓ Step 13: Probar los permisos IPC y la identidad auditada (C-08)
Las pruebas cubren acceso anónimo, permisos por rol y sustitución del actor IPC por la identidad de sesión en operaciones representativas, sin modificar lógica productiva.
- Revisar las pruebas IPC y helpers actuales de autorización/sesión para identificar dominios y escenarios aún sin cobertura.
- Añadir solo pruebas de acceso permitido/denegado y suplantación de `userId` en operaciones representativas de los dominios auditables; comprobar que las denegaciones no invoquen servicios.
- Ejecutar la suite IPC enfocada y las comprobaciones aplicables al cambio de pruebas; verificar `git diff --check`.

### ✓ Step 14: Calcular el precio unitario desde el producto persistido (C-09)
Las ventas usan el precio vigente del producto obtenido del repositorio y no permiten que el precio enviado por la interfaz determine los importes.
- Revisar `SaleService`, los puertos/repositorios de productos y ventas, los esquemas de entrada y sus pruebas actuales.
- Implementar la obtención y validación del precio persistido manteniendo intactos los alcances posteriores de descuentos/impuestos (C-10) y transacción (C-12).
- Añadir pruebas para precio enviado distinto al almacenado, producto inexistente y cálculo correcto con precio persistido.
- Ejecutar pruebas dirigidas y validaciones aplicables a los archivos afectados; verificar `git diff --check`.

### ✓ Step 15: Validar cliente, descuentos e impuestos antes de persistir (C-10)
Las ventas validan las relaciones comerciales, aplicabilidad y vigencia de descuentos, y calculan impuestos con configuración persistida antes de invocar el repositorio.
- Revisar `SaleService`, los repositorios/modelos de clientes, descuentos y configuración fiscal, el CRUD de descuentos y las pruebas actuales.
- Rechazar referencias inválidas de cliente/descuento; comprobar que el descuento esté activo, no vencido y aplicable al producto/importe.
- Añadir `expires_at` nullable al modelo y la migración Prisma, actualizar los DTO/esquemas y permitir definir/editar una fecha opcional desde `Discounts.tsx`; el día elegido permanece vigente hasta el final del día local.
- Definir y aplicar el cálculo fiscal con la configuración persistida, cubriendo tipos/tasas admitidos y redondeo actual, sin abordar atomicidad de C-12.
- Añadir pruebas para clientes inválidos, descuentos inexistentes/inactivos/vencidos/no aplicables y cálculos de descuento/impuesto; verificar que los casos inválidos no persistan la venta.
- Ejecutar pruebas dirigidas, regenerar el cliente Prisma, build/ESLint y `git diff --check`.

### ✓ Step 16: Recalcular y validar los totales completos en el backend (C-11)
Los importes persistidos de venta se derivan de las líneas validadas y de reglas persistidas, sin confiar en totales calculados por el renderer.
- Revisar `SaleService`, el esquema de entrada, el DTO y `PrismaSaleRepository` para establecer qué importes acepta el contrato y cuáles se persisten.
- Validar las líneas y calcular subtotal, descuento, impuesto y total únicamente en el backend, conservando las reglas cubiertas por C-09 y C-10; rechazar datos estructuralmente inválidos antes de persistir.
- Añadir pruebas de combinaciones representativas y verificar la coherencia entre el detalle y todos los totales almacenados, además de entradas manipuladas o inconsistentes.
- Ejecutar pruebas dirigidas, build/ESLint aplicables y `git diff --check`; mantener la atomicidad como alcance posterior C-12.

### ✓ Step 17: Asegurar la consistencia transaccional de ventas (C-12)
La venta, sus líneas, los movimientos de inventario y la actualización de caja se confirman juntos o se revierten por completo.
- Revisar `PrismaSaleRepository.registerSale` y las pruebas actuales para confirmar el límite transaccional y las operaciones que pueden fallar.
- Mantener dentro de una transacción atómica la creación de venta/detalles, descuento de stock, movimientos de inventario y actualización de caja; evitar escrituras parciales y errores ignorados.
- Añadir pruebas que inyecten fallos en distintos puntos y comprueben que no queden venta, stock, movimientos ni caja parcialmente modificados.
- Ejecutar pruebas dirigidas, build/ESLint aplicables y `git diff --check`; documentar si la verificación requiere SQLite real.

### ✓ Step 18: Añadir pruebas de seguridad y regresión para ventas (C-13)
Las pruebas cubren entradas de venta manipuladas, el flujo válido y la consistencia de resultados/stock, ampliando C-12 solo donde falte evidencia.
- Revisar la cobertura de `SaleService` y `PrismaSaleRepository` para evitar repetir casos ya cubiertos de precios, clientes, descuentos, totales y errores transaccionales.
- Añadir solo pruebas faltantes que verifiquen rechazo antes de persistir y coherencia de importes, stock, movimientos y caja en ventas válidas; evaluar una prueba de integración SQLite aislada para el rollback real sin usar la base de desarrollo.
- No cambiar lógica productiva salvo que una prueba descubra una brecha reproducible; documentar cualquier limitación del entorno de integración.
- Ejecutar las suites enfocadas, ESLint aplicable y `git diff --check`.

### ✓ Step 19: Limitar intentos de recuperación y respuestas observables (C-14)
Los flujos de recuperación de cuenta limitan intentos y no revelan si un usuario existe ni si tiene una pregunta de seguridad configurada.
- Revisar `AuthService`, `rateLimiter.ts`, los handlers IPC de recuperación y sus pruebas actuales.
- Implementar limitación de intentos de recuperación sin debilitar el límite del inicio de sesión; usar respuestas externas uniformes donde la existencia/configuración de la cuenta no deba filtrarse.
- Añadir pruebas para límites, restablecimiento/ventana del limitador y respuestas equivalentes para usuarios inexistentes y existentes.
- Ejecutar pruebas dirigidas, ESLint aplicable y `git diff --check`; cerrar solo C-14 sin abordar C-15.

### ✓ Step 20: Probar los flujos de recuperación de contraseña (C-15)
Las pruebas verifican los caminos válidos y negativos de recuperación, las respuestas no enumerables y la limitación de intentos sin alterar la lógica productiva salvo que se encuentre una brecha reproducible.
- Revisar `AuthService.recovery.test.ts`, `AuthService.ts` y `rateLimiter.ts` para localizar cobertura faltante y validar el alcance del límite entre consulta y verificación.
- Añadir solo pruebas necesarias para respuestas uniformes, ventanas/bloqueos, recuperación válida y solicitudes concurrentes; conservar la política de login existente.
- Ejecutar la suite enfocada de recuperación, ESLint aplicable y `git diff --check`; actualizar el backlog y marcar C-15 completada solo con evidencia.

### ✓ Step 21: Definir la representación monetaria objetivo y su alcance (C-16)
La propuesta de dinero exacto identifica la representación, los campos afectados, las reglas de conversión/redondeo y la compatibilidad; no migra datos ni modifica el esquema productivo.
- Inventariar campos monetarios, cálculos, monedas y escalas usando `schema.prisma`, `Money.ts`, servicios, DTOs y repositorios.
- Evaluar opciones compatibles con Prisma/SQLite y recomendar una representación exacta, definiendo precisión, redondeo, conversión histórica y límites con ejemplos.
- Documentar en `PLAN_CORRECCIONES.md` la propuesta, los riesgos, la estrategia de copia/restauración y los criterios previos a C-17.
- Revisar coherencia y `git diff --check`; no cambiar el esquema ni ejecutar migraciones.

### ✓ Step 22: Implementar la migración monetaria exacta (C-17)
Los importes aprobados se almacenan y calculan como unidades menores enteras, con compatibilidad explícita para datos históricos y sin modificar la base de desarrollo.
- Inventariar campos monetarios, contratos, conversiones y consumidores de importes en persistencia, servicios, DTO/IPC y UI; distinguir tasas de cambio, porcentajes e impuestos de importes.
- Implementar el esquema y migración versionada desde `Float` a unidades menores enteras, definiendo conversión decimal determinista, validaciones de rango, transacción y ruta de recuperación; ensayar únicamente en copias temporales/aisladas.
- Migrar cálculos de dominio y transporte de `bigint` de forma compatible con IPC/JSON, preservando reglas comerciales y el comportamiento visual; actualizar controles de entrada, formateadores y repositorios afectados.
- Añadir pruebas unitarias/de integración de límites, redondeo, conversión histórica, relaciones y no pérdida de totales; comprobar reversión/restauración con una base de prueba representativa.
- Ejecutar pruebas dirigidas, regeneración de Prisma, build/ESLint y `git diff --check`; no aplicar la migración a `dev.sqlite3` ni alterar respaldos del usuario.

### ✓ Step 23: Consolidar pruebas de regresión prioritarias (C-18)
La cobertura de configuración, autorización IPC, ventas/inventario, recuperación y dinero exacto se ejecuta de forma repetible mediante una suite apta para CI.
- Revisar los scripts y la configuración de Vitest junto con las pruebas de C-04, C-08, C-13, C-15 y C-17; identificar cobertura existente y huecos sin duplicar casos.
- Añadir o ajustar solo pruebas, configuración o scripts necesarios para ofrecer un comando consolidado y estable; mantener cualquier prueba con SQLite aislada de `dev.sqlite3` y los respaldos del usuario.
- Verificar que se ejecuten escenarios críticos de éxito y rechazo de las cinco áreas, con limpieza/aislamiento deterministas y sin depender de estado local.
- Ejecutar el comando consolidado y la suite completa aplicable, revisar `git diff --check` y actualizar `PLAN_CORRECCIONES.md` solo con resultados confirmados.

### ✓ Step 24: Evaluar y modularizar handlers IPC por dominio (C-19)
La estructura de handlers facilita revisar responsabilidades y permisos sin cambiar el comportamiento observable del IPC.
- Revisar `src/backend/ipc.ts`, `src/backend/auth/authorize.ts`, el registro desde `src/backend/index.ts` y las pruebas IPC existentes; mapear handlers a dominios y dependencias compartidas.
- Definir límites de módulos según cohesión real; extraer handlers solo donde reduzca acoplamiento, manteniendo canales, validaciones, guardias, sesión auditada y contrato frontend.
- Añadir o adaptar pruebas únicamente para cubrir cualquier comportamiento/registro que la extracción deje sin evidencia; no relajar permisos ni duplicar pruebas existentes.
- Registrar en `PLAN_CORRECCIONES.md` la división realizada o la decisión justificada de no dividir si no mejora la claridad.
- Ejecutar pruebas IPC y regresión aplicables, build/ESLint según alcance y `git diff --check`; cerrar el paso solo con resultados confirmados.

### ✓ Step 25: Alinear la documentación con el estado implementado (C-20)
`README.md` y `DOCUMENTACION.md` reflejan versiones, módulos, permisos, persistencia y roadmap reales sin presentar tareas futuras como terminadas.
- Contrastar versiones, scripts y dependencias documentadas con `package.json`; contrastar funcionalidades, arquitectura y permisos con el código actual y `PLAN_CORRECCIONES.md`.
- Corregir únicamente referencias obsoletas o contradictorias, manteniendo claros los requisitos de instalación, las funciones disponibles y las limitaciones conocidas.
- Revisar coherencia entre ambas guías y el backlog, y ejecutar `git diff --check`; no hace falta ejecutar pruebas para cambios solo documentales.