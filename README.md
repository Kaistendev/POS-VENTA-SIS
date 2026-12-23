# 🚀 POS-VENTA-SIS: Sistema de Punto de Venta e Inventario

**POS-VENTA-SIS** es una aplicación de escritorio profesional diseñada para pequeños y medianos comercios. Combina la potencia de **Electron** con la reactividad de **React 19** y la robustez de **SQLite** con **Prisma ORM** para ofrecer un control total sobre las ventas, el stock y el flujo de caja en un entorno local seguro.

---

## ✨ Características Principales

### 1. 📊 Dashboard Inteligente y Reportes
- **Métricas en Tiempo Real:** Visualización de ingresos diarios, ganancias, número de ventas, productos activos y clientes.
- **Gráficos de Tendencias:** Histórico de ventas de los últimos 7 días (personalizable).
- **Alertas de Inventario:** Detección automática de productos con stock bajo.
- **Reportes Avanzados:**
  - Ventas por método de pago (Efectivo/Tarjeta)
  - Top productos más vendidos
  - Top clientes por compras
  - Distribución de ventas por hora
  - Resumen de cajas registradoras
  - Métricas completas de inventario

### 2. 💳 Terminal de Ventas (POS)
- **Carrito Dinámico:** Gestión fluida de productos en el ticket (añadir, quitar, actualizar cantidades).
- **Clientes Flexibles:** Permite buscar clientes existentes o registrar nuevos "al vuelo" sin salir de la pantalla de venta.
- **Métodos de Pago:** Diferenciación entre pagos en Efectivo y Tarjeta.
- **Validación de Stock:** Impide ventas si no hay stock suficiente.
- **Tickets Profesionales:** Generación automática de tickets en PDF.
- **Anulación de Ventas:** Disponible para administradores; revierte el stock y los importes asociados.
- **Comprobantes:** Generación y exportación de recibos en PDF; no se integra directamente con una impresora térmica.

### 3. 🏦 Control de Caja (Cash Management)
- **Seguridad Contable:** Bloqueo automático de ventas si no se ha realizado la apertura de caja.
- **Gestión de Turnos:** Apertura con fondo inicial y arqueo de caja al cierre.
- **Conciliación:** Cálculo automático de diferencias (Sobrantes/Faltantes).
- **Resumen Diario:** Estadísticas completas por caja y método de pago.
- **Historial de Cierres:** Auditoría completa de todas las cajas cerradas para administradores.
- **Cálculo de Esperado:** Fondo inicial + Ventas totales vs. Real.

### 4. 📦 Gestión Completa de Inventario
- **CRUD de Productos:** Administradores crean, editan y eliminan productos; el personal de ventas consulta el catálogo.
- **Control de Stock:**
  - Añadir stock (ENTRADA - Compras, Ajustes)
  - Reducir stock (SALIDA - Ventas, Roturas)
  - Alertas de stock bajo automáticas
  - Historial de movimientos por producto
  - **Generación automática de deuda:** al aumentar stock con razón "Compra", si el producto tiene proveedor se crea una cuenta por pagar por `cantidad × precio de compra`
- **Categorías:** Organización de productos por categorías.
- **Búsqueda Avanzada:** Filtrar por nombre, SKU o descripción.
- **Movimientos de Inventario:** Auditoría completa de entradas y salidas (Solo Admin).

### 5. 🏭 Proveedores, Compras y Cuentas por Pagar
- **CRUD de Proveedores** con validación de RUC duplicado.
- **Órdenes de Compra:** creación, recepción (incrementa stock automáticamente), cancelación.
- **Cuentas por Pagar:**
  - Columna de deuda por proveedor en el módulo Proveedores
  - Pagos totales o parciales con aplicación **FIFO** (compras más antiguas primero)
  - **Validación de saldo:** solo se puede pagar si la empresa tiene saldo positivo (ingresos por ventas/aperturas − pagos realizados)
  - Historial completo de pagos en `supplier_payments`
  - **Factura de compra en PDF:** qué se compró, cuándo y estado de los pagos con historial
  - **Recibo de pago en PDF** generado automáticamente al registrar un pago

### 6. 🧮 Módulo de Contabilidad (Admin)
- **Saldo disponible de la empresa:** ingresos históricos (aperturas de caja + ventas) − pagos a proveedores.
- **Deudas por pagar:** total consolidado y detalle por proveedor con pago directo desde el módulo.
- **Proyección de ganancias brutas:** ingreso potencial del inventario actual − costo del inventario, con margen %.
- **Referencia en bolívares:** todos los montos muestran su equivalente usando la tasa de cambio del día configurada en Ajustes (`exchange_rate_usd_ves`).

### 7. 👥 Gestión de Clientes
- **Gestión de clientes:** Crear y editar para usuarios autenticados; eliminar requiere rol administrador.
- **Búsqueda Inteligente:** Por DNI, nombre, código o RUC.
- **Validación de Datos:** Prevención de duplicados.
- **Historial de Compras:** Seguimiento de ventas por cliente.

### 8. 👤 Gestión de Usuarios y Seguridad
- **Autenticación Segura:** Login con bcrypt.
- **Control de Roles:** Administrador y Vendedor.
- **Protección de Rutas:** Los vendedores no pueden acceder a módulos administrativos (Categorías, Usuarios, Movimientos, Cierres, Descuentos, Reportes, Contabilidad y Ajustes).
- **Auditoría:** Las operaciones instrumentadas se registran en `audit_logs`; el actor protegido procede de la sesión del proceso principal.
- **Gestión de Usuarios:** Crear, editar, cambiar contraseña y eliminar usuarios (Solo Admin).
- **Recuperación de contraseña:** verificación mediante respuesta de seguridad, mensajes no enumerables y limitación de intentos.

### 9. 📑 Compras, descuentos, reportes y respaldos
- Gestión de proveedores y compras; recibir compras aumenta el stock y registra movimientos.
- Descuentos activos, aplicabilidad y fecha de vencimiento opcional.
- Reportes de ventas, inventario, caja, comprobantes, facturas de compra y recibos de pago exportables en PDF/Excel.
- Respaldos comprimidos, restauración y respaldo programado.

### 10. ⚙️ UI/UX Moderna
- **Temas Oscuros:** Interfaz elegante con colores suaves.
- **Sidebar Colapsable:** Con atajo de teclado `Ctrl+B`.
- **Skeleton Loaders:** Feedback visual durante la carga de datos.
- **Empty States:** Mensajes amigables cuando no hay datos.
- **Micro-interacciones:** Animaciones suaves con Framer Motion.
- **Lazy Loading:** Carga diferida de páginas para mejor rendimiento.
- **Caché Inteligente:** Uso de Zustand para categorías y configuraciones.

---

## 🛠️ Stack Tecnológico

### Backend (Electron Main Process)
- **Runtime:** Electron (Node.js)
- **Language:** TypeScript (strict mode)
- **ORM:** Prisma 7 (`@prisma/client` y CLI declarados como `^7.8.0`)
- **Database:** SQLite con `better-sqlite3` y el adaptador de Prisma; importes persistidos en unidades menores enteras.
- **Validation:** Zod
- **Authentication:** bcryptjs

### Frontend (Renderer Process)
- **Framework:** React 19
- **Language:** TypeScript
- **Styling:** Tailwind CSS + Material UI (MUI)
- **State Management:** Zustand (con persistencia)
- **Routing:** React Router DOM v7
- **Charts:** Recharts
- **Animations:** Framer Motion
- **UI Icons:** Lucide React
- **PDF Generation:** jsPDF + jsPDF-AutoTable

### Build & Dev Tools
- **Bundler:** Vite 8
- **Electron Integration:** vite-plugin-electron
- **Linter:** ESLint

---

## 📋 Requisitos Previos

- **Node.js** 20.19+ o 22.12+ (requisito de Vite 8)
- **pnpm**

---

## 🚀 Instalación y Configuración

### 1. Clonar el Repositorio
```bash
git clone <repository-url>
cd POS-VENTA-SIS
```

### 2. Instalar Dependencias
```bash
pnpm install
```

> **Nota sobre `better-sqlite3`:** el `postinstall` genera Prisma Client y compila `better-sqlite3` para Electron. Para ejecutar las pruebas con Node (vitest) usa `node scripts/rebuild-electron.mjs restore`; para desarrollo con Electron, `node scripts/rebuild-electron.mjs electron`.

### 3. Configurar la base de datos de desarrollo
Define explícitamente `DATABASE_URL` en `.env` para que la aplicación y el servicio de respaldos apunten al mismo archivo. Prisma CLI usa `file:./dev.sqlite3` como alternativa, mientras que `ElectronBackupService` construye `prisma/dev.sqlite3` en desarrollo; verifica las rutas antes de operar sobre datos existentes y no muevas la base sin una copia verificada.

### 4. Preparar Prisma
```bash
# Generar Prisma Client
pnpm run db:generate

# Solo en una base de desarrollo aislada; no aplica automáticamente las migraciones al abrir la app
pnpm run db:migrate

# (Opcional) Poblar con datos de prueba
pnpm run db:seed
```

En una instalación empaquetada, la aplicación crea el esquema desde `schema.sql` cuando la base está vacía y ejecuta solo las migraciones incrementales explícitamente implementadas en `migrationRunner.ts`. La base empaquetada se guarda en el directorio `userData` de Electron; respalda los datos antes de cambiar de versión.

### 5. Iniciar la Aplicación
```bash
pnpm run dev
```

---

## 📚 Comandos Útiles

### Desarrollo
```bash
pnpm run dev              # Iniciar en modo desarrollo
```

### Base de Datos
```bash
pnpm run db:generate      # Generar Prisma Client
pnpm run db:migrate       # Migraciones de desarrollo; usar solo con base aislada
pnpm run db:migrate:deploy # CLI Prisma; no lo ejecuta automáticamente la aplicación
pnpm run db:seed          # Poblar base de datos
pnpm run db:studio        # Abrir Prisma Studio (GUI)
pnpm run db:reset         # Destructivo: solo sobre una base de desarrollo aislada
pnpm run db:validate      # Validar esquema Prisma
```

### Build
```bash
pnpm run build            # Compilar para producción
pnpm run build:win        # Instalador Windows x64 (Squirrel)
pnpm run build:linux      # AppImage y DEB Linux x64
pnpm run build:all        # Windows y Linux
pnpm run lint             # Ejecutar linter
pnpm run test:run         # Ejecutar todas las pruebas una vez
pnpm run test:regression  # Suite de regresión prioritaria
```

---

## 🏗️ Arquitectura

### Estructura del Proyecto
```
POS-VENTA-SIS/
├── src/
│   ├── backend/          # Proceso principal Electron y servicios
│   │   ├── index.ts      # Ciclo de vida, ventana e inicialización
│   │   ├── ipc.ts        # Fachada que registra handlers por dominio
│   │   ├── ipc/          # Handlers y utilidades compartidas IPC
│   │   ├── auth/         # Sesión, autorización y rate limiting
│   │   ├── di/           # Contenedor de dependencias
│   │   ├── services/     # Reglas de aplicación
│   │   └── utils/        # Migraciones y utilidades del backend
│   ├── domain/           # Modelos, DTOs, puertos y objetos de valor
│   ├── infrastructure/   # Adaptadores de persistencia, reportes y backups
│   ├── frontend/         # App React, páginas, componentes, stores y preload
│   └── shared/           # Esquemas, tipos, errores y utilidades compartidas
├── prisma/
│   ├── schema.prisma     # Esquema de base de datos
│   ├── migrations/       # Migraciones
│   └── seed.ts           # Datos de prueba
└── package.json
```

### Patrón de Diseño
**Arquitectura en Capas:**
1. **Interfaz** (`src/frontend/`) - React y una API limitada expuesta por preload.
2. **Proceso principal** (`src/backend/`) - Handlers IPC, autorización, sesión y servicios.
3. **Dominio** (`src/domain/`) - Contratos y reglas independientes de Prisma/Electron.
4. **Infraestructura** (`src/infrastructure/`) - Adaptadores Prisma/SQLite, reportes y respaldos.
5. **Compartido** (`src/shared/`) - Validación, errores y tipos comunes.

---

## 🔐 Seguridad

- ✅ **Context Isolation** habilitado en Electron
- ✅ **Node Integration** deshabilitado
- ✅ **Contraseñas hasheadas** con bcryptjs
- ✅ **Validación de entradas** con Zod en los límites y operaciones que la definen
- ✅ **Autorización en el proceso principal:** los handlers sensibles verifican sesión y rol
- ✅ **Actor de auditoría:** se obtiene de la sesión del proceso principal, no de un `userId` del renderer
- ✅ **Roles:** `ADMIN` y `VENDEDOR`; la interfaz oculta opciones administrativas y el backend aplica los permisos
- ✅ **Alta inicial de una sola ejecución** y limitación de intentos en login y recuperación
- ✅ **Importes exactos:** se persisten como unidades menores enteras; los totales de venta se calculan en backend

---

## 🧩 API de la interfaz

El renderer usa exclusivamente los métodos seleccionados de `window.api`, expuestos por `src/frontend/preload/index.ts`; no debe invocar `ipcRenderer` directamente. El contrato tipado está en `src/env.d.ts`.

```typescript
await window.api.getDashboardStats();
await window.api.getAllProducts(search, categoryId);
await window.api.registerSale(saleData, itemsData);
await window.api.createBackup(label);
```

La API agrupa operaciones de autenticación/configuración, dashboard, ventas/caja, catálogo/clientes/descuentos, compras/proveedores, contabilidad, usuarios, respaldos y reportes. Los argumentos de auditoría no se reciben desde la interfaz: el backend deriva el actor de la sesión. Incluye además `getAccountsPayable`, `getSupplierDebt`, `getSupplierPayments`, `paySupplier`, `getAccountingSummary`, `generatePurchaseInvoice` y `generatePaymentReceipt`.

---

## 📊 Base de Datos

### Tablas Principales
- **users** - Usuarios del sistema
- **clients** - Clientes
- **categories** - Categorías de productos
- **products** - Productos
- **cash_registers** - Cajas registradoras
- **sales** - Ventas
- **sale_items** - Detalle de ventas
- **inventory_movements** - Movimientos de inventario
- **suppliers**, **purchases**, **purchase_items** - Proveedores y compras (`paid_amount` para cuentas por pagar)
- **supplier_payments** - Historial de pagos a proveedores (aplicación FIFO)
- **discounts**, **product_discounts** - Descuentos y productos aplicables
- **audit_logs** - Registro de auditoría
- **settings** - Configuraciones del sistema

Los importes monetarios se almacenan en unidades menores enteras (`BigInt` en Prisma/`INTEGER` en SQLite); porcentajes y tasas conservan sus escalas propias. El arranque incluye migraciones incrementales específicas, pero no ejecuta automáticamente cualquier archivo de migración Prisma.

### Optimizaciones
- ✅ Índices en columnas de búsqueda frecuente
- ✅ Índices compuestos para filtros combinados
- ✅ Restricciones de unicidad en campos clave
- ✅ Eliminación en cascada donde corresponde
- ✅ SQLite WAL mode + caché optimizada

---

## 🗺️ Estado y trabajo futuro

Proveedores, compras, reportes, impuestos, respaldos, descuentos y caché del dashboard ya forman parte del proyecto; no son tareas pendientes. El backlog vigente de correcciones, sus dependencias y criterios de aceptación está en [`PLAN_CORRECCIONES.md`](PLAN_CORRECCIONES.md).

La sustitución de Electron por Tauri está **solo evaluada** en ese documento: se recomienda investigar primero un backend Rust y comparar la alternativa de un sidecar Node. No se ha iniciado una migración ni se ha creado un esqueleto Tauri. Tampoco hay actualmente un workflow de CI en el repositorio.

---

## 📊 Fase Actual del Proyecto

El repositorio contiene módulos de ventas, inventario, clientes, caja, compras, proveedores, descuentos, usuarios, reportes y respaldos. La presencia de estas funciones no constituye una certificación de preparación para producción; revisar el backlog y probar con una copia aislada de la base antes de actualizar datos existentes.

| Área | Estado |
|------|--------|
| **Base Técnica** | ✅ Sólida (Electron, React, Prisma, SQLite) |
| **UI/UX** | ✅ Moderna (MUI, Framer Motion, Skeletons) |
| **Seguridad** | ✅ Roles (Admin/Vendedor), Auditoría, Rate Limiting, Validación de contraseñas |
| **Ventas** | ✅ Funcional (POS, Historial, Caja) |
| **Inventario** | ✅ Productos, categorías, stock, movimientos, proveedores y compras |
| **Finanzas** | ✅ Cuentas por pagar + Contabilidad + Facturación de compras |
| **Reportes y respaldos** | ✅ Exportaciones PDF/Excel y respaldos locales |

---

## 🔒 Arquitectura de Seguridad

### Autenticación y Control de Acceso
- **Hash de contraseñas:** bcryptjs con salt rounds=10.
- **Rate Limiting:** Login: hasta 5 intentos antes de un bloqueo de 15 minutos; recuperación: hasta 5 solicitudes por identificador durante 1 minuto. Ambos límites viven en memoria.
- **Recuperación:** muestra una indicación genérica en lugar de la pregunta guardada para no revelar si una cuenta existe o está configurada.
- **Política de contraseñas:** Mínimo 8 caracteres, mayúscula, minúscula, número y carácter especial.
- **Roles:** ADMIN y VENDEDOR. Los handlers IPC verifican el rol antes de ejecutar operaciones sensibles.

### Validación de Datos
- **Zod schemas:** Se aplican en los límites y flujos que los definen; no se debe asumir que todos los argumentos IPC tienen validación de esquema.
- **Path traversal:** Las operaciones de restauración/eliminación de respaldos restringen rutas al directorio permitido.

### Protección de Stock
- **3 capas de defensa:** Validación en servicio (`ProductService.removeStock`), condición atómica en repositorio (`PrismaProductRepository.updateStock` con `stock >= quantity`), y verificación post-actualización.

### Prácticas de Desarrollo Seguro
- **ESLint:** Está configurado para ejecución local; el repositorio no tiene un workflow CI configurado.
- **Base de datos:** SQLite local; configura `DATABASE_URL` y confirma que la aplicación y los respaldos apunten a la misma base antes de trabajar con datos existentes.

---

## 📝 Licencia

Proyecto privado - Todos los derechos reservados

---

## 🆘 Soporte

Para problemas o preguntas:
1. Revisar issues del repositorio
2. Consultar documentación de Prisma
3. Contactar al equipo de desarrollo
