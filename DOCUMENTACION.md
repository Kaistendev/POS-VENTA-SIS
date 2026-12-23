# Documentación Técnica — InventarioPOS

Sistema de Punto de Venta (POS) y gestión de inventario construido con **Electron + React + Prisma + SQLite**.

---

## Índice

1. [Arquitectura General](#1-arquitectura-general)
2. [Stack Tecnológico](#2-stack-tecnológico)
3. [Estructura del Proyecto](#3-estructura-del-proyecto)
4. [Proceso Principal (Main Process)](#4-proceso-principal-main-process)
5. [Comunicación IPC](#5-comunicación-ipc)
6. [Frontend (Renderer Process)](#6-frontend-renderer-process)
7. [Capa de Dominio](#7-capa-de-dominio)
8. [Base de Datos](#8-base-de-datos)
9. [Seguridad](#9-seguridad)
10. [Flujo de Datos — Ejemplo Completo](#10-flujo-de-datos--ejemplo-completo)
11. [Construcción y Empaquetado](#11-construcción-y-empaquetado)
12. [Guía de Desarrollo](#12-guía-de-desarrollo)

---

## 1. Arquitectura General

```
┌─────────────────────────────────────────────────────┐
│                    Electron App                      │
├─────────────────────┬───────────────────────────────┤
│   Main Process      │      Renderer Process          │
│   (Node.js)         │      (Chromium + React)        │
│                     │                                │
│  ┌───────────────┐  │   ┌────────────────────────┐   │
│  │  IPC Handlers  │◄─┼───┤    window.api.*        │   │
│  │  (ipc.ts)      │  │   │    (preload bridge)    │   │
│  └───────┬───────┘  │   └────────────────────────┘   │
│          │          │                                │
│  ┌───────▼───────┐  │   ┌────────────────────────┐   │
│  │  Services     │  │   │  React Pages            │   │
│  │  (lógica de   │  │   │  (17 páginas)           │   │
│  │   negocio)    │  │   └────────────────────────┘   │
│  └───────┬───────┘  │                                │
│          │          │   ┌────────────────────────┐   │
│  ┌───────▼───────┐  │   │  Zustand Stores        │   │
│  │  Repositories  │  │   │  (estado cliente)      │   │
│  │  (Prisma ORM)  │  │   └────────────────────────┘   │
│  └───────┬───────┘  │                                │
│          │          │                                │
│  ┌───────▼───────┐  │                                │
│  │  SQLite DB    │  │                                │
│  │  (dev.sqlite3)│  │                                │
│  └───────────────┘  │                                │
└─────────────────────┴───────────────────────────────┘
```

### Decisiones Arquitectónicas Clave

| Decisión | Justificación |
|----------|---------------|
| **Electron** (no web) | Aplicación de escritorio local, con acceso nativo a ventanas, diálogos y archivos de respaldo |
| **SQLite local** (no servidor) | Sin dependencias externas, datos siempre disponibles, ideal para pequeño comercio mono-puesto |
| **Patrón Puertos-Adaptadores (Hexagonal)** | Separación total entre lógica de negocio (`services/`) y acceso a datos (`ports/` → `persistence/`), facilitando cambios de DB o pruebas |
| **Prisma Driver Adapter** | En v7, Prisma usa el adaptador `better-sqlite3` directamente sin engine separado, simplificando el empaquetado en Electron |
| **DI manual** (sin framework) | Suficiente para el tamaño del proyecto; evita sobrecarga de Inversify/TSyringe |
| **Zustand** (no Redux) | Mínimo boilerplate, persistencia integrada, tipos inferidos automáticamente |
| **HashRouter** (no BrowserRouter) | Necesario en Electron porque no hay servidor web que maneje rutas |

---

## 2. Stack Tecnológico

### 2.1 Electron (^41.9.1)

**¿Qué es?** Framework que permite crear aplicaciones de escritorio multiplataforma usando tecnologías web (Chromium + Node.js). Cada app Electron tiene dos procesos:

| Proceso | Descripción |
|---------|-------------|
| **Main** | Un solo proceso Node.js. Arranca la app, crea ventanas, accede al sistema de archivos, base de datos, etc. |
| **Renderer** | Una instancia de Chromium por ventana. Renderiza HTML/CSS/React. No tiene acceso directo a Node.js. |

**Context Isolation:** `true` — el renderer no puede acceder a objetos de Node.js directamente. Solo se comunica mediante IPC a través del `preload` script.

**Node Integration:** `false` — `require()` y `process` no están disponibles en el renderer.

### 2.2 React (^19.2.4)

**¿Qué es?** Biblioteca para construir interfaces de usuario declarativas y basadas en componentes.

**Características usadas en el proyecto:**

- **Componentes funcionales** con hooks (`useState`, `useEffect`, `useCallback`)
- **Lazy Loading** con `React.lazy()` y `Suspense` — cada página se carga bajo demanda
- **HashRouter** de React Router v7 para navegación SPA
- **Framer Motion** para animaciones de entrada/salida de componentes
- **MUI (Material UI) v9** para DataGrid, temas y componentes base

### 2.3 TypeScript (^6.0.2, modo estricto)

Configuración `strict: true` con `noImplicitAny`, `noUnusedLocals`, `noUnusedParameters` y `noFallthroughCasesInSwitch`. Todo el código, tanto en main como en renderer, está escrito en TypeScript.

### 2.4 Vite (^8.0.4)

Bundler ultrarrápido para desarrollo y producción.

- `vite-plugin-electron/simple` orquesta la compilación de:
  1. **Main process** → `dist-electron/index.js`
  2. **Preload** → `dist-electron/index.mjs`
  3. **Renderer** → `dist/`

Para Vite 8 se requiere Node.js 20.19+ o 22.12+.

### 2.5 Prisma ORM (^7.8.0)

**¿Qué es?** ORM (Object-Relational Mapper) para TypeScript/Node.js. Genera un cliente tipado a partir del esquema.

**Driver Adapter Pattern (v7):** En lugar del engine binario tradicional, Prisma v7 se conecta a través de adaptadores:

```typescript
import { PrismaClient } from '@prisma/client'
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'

const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL! })
})
```

**Empaquetado:** El adaptador evita distribuir el Prisma Query Engine, pero `better-sqlite3` sigue siendo un addon nativo y debe empaquetarse/reconstruirse para Electron.

La URL de la aplicación procede de `DATABASE_URL`; el CLI de Prisma también usa esa variable en desarrollo (por ejemplo `file:./dev.sqlite3`). En desarrollo, `ElectronBackupService` también tiene una ruta propia, por lo que hay que verificar que ambos usen la misma base.

### 2.6 SQLite con WAL Mode

Base de datos embebida en un archivo SQLite. En el arranque se aplican estas optimizaciones:

```sql
PRAGMA journal_mode = WAL;         -- Mayor rendimiento en lecturas concurrentes
PRAGMA synchronous = NORMAL;       -- Balance seguridad/velocidad
PRAGMA cache_size = 10000;
PRAGMA temp_store = MEMORY;
```

### 2.7 Zod

Biblioteca de validación de esquemas para TypeScript. En el proyecto se usa para:

- Validar las entradas en los handlers y flujos que tienen esquemas definidos (`productSchema`, `saleSchema`, `clientSchema`, entre otros)
- Aplicar reglas adicionales en los servicios de dominio antes de persistir
- Restringir las claves de configuración mediante la allowlist disponible

No se debe asumir que todos los argumentos de todos los canales IPC pasan por un esquema Zod.

### 2.8 Zustand

Estado global del frontend con persistencia opcional. Stores creados:

| Store | Persistencia | Propósito |
|-------|-------------|-----------|
| `useAuthStore` | `localStorage` | Usuario actual, estado de autenticación |
| `useCartStore` | `localStorage` | Carrito de compras, carritos suspendidos |
| `useCacheStore` | `sessionStorage` | Caché de categorías y settings (con TTL) |
| `useUIStore` | `localStorage` | Sidebar colapsada, preferencias UI |
| `useCashStore` | — | Caja activa actual |
| `useNotificationStore` | — | Toasts de notificación |

### 2.9 Tailwind CSS

Framework de utilidades CSS. El proyecto usa un tema oscuro personalizado con variables CSS en `:root` y modo `darkMode: ["class"]`.

### 2.10 bcryptjs

Hash de contraseñas con salt rounds=10. También se usa para hashear respuestas de seguridad (case-insensitive, normalizadas a lowercase).

### 2.11 Pino

Logger estructurado (formato JSON). Usado en todo el main process con timestamps ISO.

---

## 3. Estructura del Proyecto

```
POS-VENTA-SIS/
├── src/
│   ├── shared/
│   │   ├── errors.ts             # Errores de dominio
│   │   ├── schemas.ts            # Esquemas Zod
│   │   ├── validation.ts         # Validación de contraseñas
│   │   ├── types.ts              # Tipos compartidos
│   │   └── logger.ts             # Pino logger
│   ├── domain/                   # Capa de dominio (pura, sin dependencias externas)
│   │   ├── models.ts             # Interfaces de dominio (User, Product, Sale, etc.)
│   │   ├── dtos.ts               # Data Transfer Objects (CreateUserDTO, etc.)
│   │   ├── ports/                # Interfaces de repositorio
│   │   └── value-objects/        # Money, Percentage, TaxRate
│   ├── infrastructure/           # Implementaciones concretas
│   │   ├── persistence/          # Repositorios Prisma y mapeadores
│   │   ├── backup/               # ElectronBackupService
│   │   └── reports/              # PDFReportGenerator, ExcelReportGenerator
│   ├── backend/                  # Proceso principal Electron
│   │   ├── index.ts              # Bootstrap, ventana y ciclo de vida
│   │   ├── ipc.ts                # Fachada de registro IPC
│   │   ├── ipc/                  # Ocho módulos de handlers por dominio (incluye contabilidad)
│   │   ├── auth/                 # Sesión, autorización y rate limiting
│   │   ├── di/                   # Contenedor y registro de dependencias
│   │   ├── services/             # Lógica de aplicación (incluye AccountingService)
│   │   └── utils/                # Migraciones y utilidades IPC
│   └── frontend/
│       ├── App.tsx               # Rutas React
│       ├── preload/index.ts      # contextBridge → window.api
│       ├── pages/                # 18 páginas React (incluye Accounting)
│       ├── components/           # Componentes y layout
│       ├── hooks/                # Hooks de interfaz
│       ├── store/                # Stores Zustand
│       ├── lib/                  # Formateadores y utilidades (incluye currency.ts)
│       └── styles/               # Tema MUI
├── prisma/
│   ├── schema.prisma             # Modelos Prisma (16 modelos)
│   ├── schema.sql                # DDL para inicializar una base vacía
│   ├── migrations/               # Migraciones incrementales (incluye exact-money y accounting)
│   ├── seed.ts                   # Datos de prueba
├── scripts/
│   ├── generate-schema.mjs       # Regenera schema.sql desde schema.prisma
│   └── rebuild-electron.mjs      # Recompila better-sqlite3 para Electron/Node
├── vite.config.js                # Configuración de Vite
├── electron-builder.config.cjs   # Configuración de empaquetado
├── tailwind.config.js            # Configuración de Tailwind
├── tsconfig.json                 # TypeScript strict
├── index.html                    # HTML entry point
└── package.json                  # Dependencias y scripts
```

---

## 4. Proceso Principal (Main Process)

### 4.1 Bootstrap (`index.ts`)

El arranque sigue este orden:

```
1. Cargar dotenv y setupProductionEnv() → En paquete, DATABASE_URL usa userData\dev.sqlite3
2. Crear PrismaClient          → Con adapter better-sqlite3
3. buildContainer(prisma)      → DI: ensambla todos los servicios
4. setContainer(container)     → Registro global
5. app.whenReady()
   ├── prisma.$connect()       → Conexión a SQLite
   ├── PRAGMAs (WAL, cache)    → Optimizaciones SQLite
   ├── runMigrations()         → schema.sql para base vacía; migraciones incrementales para las existentes
   ├── setupIpcHandlers()      → Registra los módulos de handlers IPC
   ├── scheduler.start()       → Inicia tareas programadas
   └── createWindow()          → BrowserWindow con preload
```

En desarrollo, la app lee `DATABASE_URL` desde el entorno; configura explícitamente la ubicación y confirma que coincide con la base que respaldará el servicio local.

### 4.2 Inyección de Dependencias (DI)

No hay framework DI. Se usa un contenedor manual:

```typescript
// buildContainer() crea todas las instancias y las ensambla
const container = buildContainer(prisma)
// {
//   prisma, userRepo, productService, saleService,
//   authService, backupService, reportService, ...
// }

// Se guarda globalmente
setContainer(container)

// src/backend/ipc.ts registra handlers agrupados por dominio:
registerSystemHandlers()
registerSettingsHandlers()
registerSalesCashHandlers()
registerAuthSetupHandlers()
registerCatalogHandlers()
registerAdministrationHandlers()
registerReportHandlers()
```

### 4.3 Servicios de Aplicación

| Servicio | Responsabilidad |
|----------|----------------|
| `AuthService` | Login, alta inicial de una sola ejecución, cambio de contraseña y recuperación con respuesta, token de un solo uso y mensajes uniformes |
| `UserService` | CRUD de usuarios + cambio de contraseña admin |
| `ProductService` | CRUD de productos, control de stock (addStock/removeStock), movimientos de inventario. `addStock` con razón `COMPRA` genera automáticamente la cuenta por pagar si el producto tiene proveedor |
| `SaleService` | Validar cliente, productos, precios persistidos, descuentos e impuestos; recalcular importes y registrar/anular ventas |
| `CashRegisterService` | Apertura/cierre de caja, cálculo de diferencias (sobrante/faltante), resumen diario |
| `ClientService` | CRUD de clientes, validación de duplicados (DNI, código, RUC) |
| `CategoryService` | CRUD de categorías |
| `DiscountService` | CRUD de descuentos y evaluación de actividad, vencimiento y aplicabilidad |
| `SupplierService` | CRUD de proveedores + cuentas por pagar: deuda por proveedor, posición de caja, pago FIFO validando saldo disponible, historial de pagos |
| `PurchaseService` | Órdenes de compra, recepción (incrementa stock), cancelación, datos para factura de compra |
| `AccountingService` | Resumen contable: saldo disponible (ingresos − pagos), cuentas por pagar consolidadas y proyección de ganancia bruta del inventario |
| `SettingsService` | CRUD de configuraciones clave/valor, impuestos, tasa de cambio |
| `DashboardService` | Estadísticas, métricas, caché de dashboard |
| `BackupService` | Fachada que delega en `ElectronBackupService` |
| `ReportService` | Generación de reportes (PDF/Excel): ventas, inventario, cierre de caja, tickets, facturas de compra y recibos de pago a proveedor |
| `CacheService` | Caché en memoria para dashboard (TTL configurable) |
| `SchedulerService` | Tareas programadas: reporte diario/semanal (PDF en `reports/`), backup automático |

#### 4.3.1 Manejo de Errores en Servicios

Todos los servicios lanzan errores tipados:

```typescript
class DomainError extends Error { code: string }
class NotFoundError extends DomainError    // código: NOT_FOUND
class ConflictError extends DomainError    // código: CONFLICT
class ValidationError extends DomainError  // código: VALIDATION
class BusinessRuleError extends DomainError // código: BUSINESS_RULE
```

El `ipcWrapper.ts` captura estos errores y los transforma en respuestas IPC estructuradas:
```typescript
// wrapIpc() envuelve la respuesta automáticamente:
{ success: true, data: ... }

// Errores se transforman en:
{ success: false, message: "Error en español", code: "VALIDATION" }
```

### 4.4 Migraciones (schema.sql)

**Problema que resuelve:** En la primera ejecución (DB vacía), se necesita crear todas las tablas. Prisma espera que las migraciones ya existan, pero la app se distribuye empaquetada.

**Solución:** El archivo `prisma/schema.sql` contiene el DDL completo para una base vacía y se genera con:
```bash
pnpm run db:schema
# Ejecuta scripts/generate-schema.mjs sobre una base temporal con `prisma db push`
```

El generador `scripts/generate-schema.mjs` normaliza los campos monetarios a `INTEGER`, conserva `AUTOINCREMENT` en las claves primarias enteras y añade la tabla de control `__app_migrations` con la versión `20261222140000_exact_money` aplicada.

El `migrationRunner.ts`:
1. Si no existe `users`, ejecuta el DDL de `schema.sql` y reconecta Prisma.
2. Si la base ya está inicializada, añade `expires_at` si falta, asegura las columnas/tablas contables (`purchases.paid_amount` y `supplier_payments`) y ejecuta la conversión monetaria exacta cuando detecta el esquema legado.
3. La migración monetaria conserva una copia previa (incluyendo pagos a proveedores), valida y convierte los datos antes de cambiar el esquema.

**⚠️ Importante:** Si se modifica `schema.prisma`, hay que regenerar `schema.sql` con `pnpm run db:schema` y probar la actualización en una copia de la base. No ejecutar migraciones de desarrollo ni borrar bases o respaldos existentes sin una copia verificada.

---

## 5. Comunicación IPC

### 5.1 Patrón General

Electron aísla el renderer del main process por seguridad. La comunicación se hace mediante **IPC (Inter-Process Communication)** con `ipcMain.handle()` / `ipcRenderer.invoke()`.

```
Renderer                          Main
   │                                │
   │ window.api.getProducts()       │
   ├───────────────────────────────►│
   │  ipcRenderer.invoke(           │
   │    'products:getAll')          │
   │                                │
   │                                ├─► productService.getAllProducts()
   │                                │       │
   │                                │       ▼
   │                                │  productRepo.findAll(search, catId)
   │                                │       │
   │                                │       ▼
   │                                │  prisma.product.findMany()
   │                                │
   │◄───────────────────────────────┤
   │  { success: true,             │
   │    data: Product[] }           │
   │                                │
```

### 5.2 Preload Bridge

`src/frontend/preload/index.ts` expone un conjunto explícito de métodos; el renderer no recibe `ipcRenderer`:

```typescript
contextBridge.exposeInMainWorld('api', {
  checkSetupStatus: () => ipcRenderer.invoke('setup:status'),
  login: (username, password) => ipcRenderer.invoke('auth:login', username, password),
  getSettings: () => ipcRenderer.invoke('settings:getAll'),
  createProduct: (data) => ipcRenderer.invoke('products:create', data),
  registerSale: (sale, items) => ipcRenderer.invoke('sales:register', sale, items),
})
```

El contrato TypeScript de `window.api` está en `src/env.d.ts`. Los métodos que escriben auditoría no aceptan un ID de actor del renderer; el handler obtiene el usuario autenticado desde la sesión principal.

### 5.3 Autorización y validación de handlers

Los handlers protegidos usan `requireSession` para `ADMIN`/`VENDEDOR` o `requireAdmin` para operaciones reservadas a administradores. Las excepciones públicas incluyen autenticación, recuperación, configuración inicial y verificaciones/utilidades locales que no leen ni modifican datos de negocio protegidos.

```typescript
ipcMain.handle("products:getAll", requireSession(async (_, search, categoryId) =>
  $.productService.getAllProducts(search, categoryId)
));

ipcMain.handle("products:create", wrapIpc(
  requireAdmin((data) => $.productService.createProduct(data, getSessionUserId())),
  productSchema,
));
```

### 5.4 Dominios IPC y permisos

`src/backend/ipc.ts` registra módulos separados por dominio. Los canales incluyen autenticación/configuración, dashboard, ventas/caja, clientes/productos/categorías/descuentos, proveedores/compras, cuentas por pagar, contabilidad, configuración, movimientos, respaldos, reportes (incluidos factura de compra y recibo de pago) y funciones de ventana/diálogo.

| Operación | Acceso actual resumido |
|-----------|------------------------|
| Login, recuperación y configuración inicial | Públicos; el alta inicial solo se completa una vez |
| Lecturas operativas de productos, clientes, ventas y configuración fiscal | Sesión `ADMIN` o `VENDEDOR` |
| Ventas y flujos operativos | Sesión `ADMIN` o `VENDEDOR`; precios, descuentos, impuestos y totales se validan en backend |
| Cambios de catálogo/stock, anulaciones, bajas de clientes y tareas administrativas | Solo `ADMIN` |
| Consultas de cuentas por pagar/deuda/pagos de proveedor | Sesión `ADMIN` o `VENDEDOR` |
| Registro de pagos a proveedor (`suppliers:pay`) | Solo `ADMIN`; valida deuda pendiente, saldo disponible y aplica pagos FIFO |
| Métricas financieras, caja histórica, compras, contabilidad (`accounting:getSummary`) y reportes | Solo `ADMIN` |
| Gestión de usuarios | Solo `ADMIN` |
| Diálogos/utilidades locales | No representan autorización a datos de negocio; cada operación de negocio sigue protegida en el proceso principal |

El preload también declara `modal:create`, `modal:close` y `modal:focus`, pero no se encontraron handlers registrados para esos tres canales; no deben considerarse una funcionalidad disponible.

---

## 6. Frontend (Renderer Process)

### 6.1 Árbol de Componentes

```
<App>
  <ThemeProvider>          ← MUI dark theme
    <CssBaseline/>         ← Reseteo CSS
    <ToastContainer/>      ← Notificaciones toast
    <HashRouter>
      <Routes>
        /setup       → <Setup/>           (público, solo si DB vacía)
        /login       → <Login/>           (público)
        /            → <MainLayout>        (protegido: requiere auth)
          ├─ /dashboard     → <Dashboard/>
          ├─ /sales         → <Sales/>
          ├─ /sales-history → <SalesHistory/>
          ├─ /products      → <Products/>
          ├─ /categories    → <Categories/>   (solo ADMIN)
          ├─ /clients       → <Clients/>
          ├─ /cash          → <Cash/>
          ├─ /settings      → <Settings/>
          ├─ /users         → <Users/>         (solo ADMIN)
          ├─ /cash-history  → <CashHistory/>   (solo ADMIN)
          ├─ /movements     → <InventoryMovements/> (solo ADMIN)
          ├─ /suppliers     → <Suppliers/>      (solo ADMIN)
          ├─ /purchases     → <Purchases/>      (solo ADMIN)
          ├─ /discounts     → <Discounts/>      (solo ADMIN)
          ├─ /reports       → <Reports/>        (solo ADMIN)
          └─ /accounting    → <Accounting/>     (solo ADMIN)
```

### 6.2 Manejo de Sesión

```
App monta
  │
  ├── ¿setupNeeded?
  │     ├── Sí → <Setup onComplete={crear usuario + login}>
  │     └── No → ¿isAuthenticated?
  │              ├── Sí → verifySession() → ¿match?
  │              │         ├── Sí → <MainLayout>
  │              │         └── No → logout() → <Login>
  │              └── No → <Login onLogin={login}>
  │
  [verifySession] se ejecuta cada vez que isAuthenticated cambia
```

**¿Por qué `verifySession`?** La sesión del main process es en memoria (se pierde al reiniciar la app). El renderer persiste `isAuthenticated` en localStorage. Sin `verifySession`, al reiniciar la app el renderer pensaría que sigue autenticado pero los handlers IPC devolverían error 401.

### 6.3 Lazy Loading

Todas las páginas se cargan con `React.lazy()` y `Suspense`. Esto divide el bundle en chunks individuales (~13–340 KB cada uno) que se cargan bajo demanda.

### 6.4 Stores Zustand

#### useAuthStore
```typescript
{
  user: { id, username, role } | null,
  isAuthenticated: boolean,
  login: (user) => void,     // setea user + isAuthenticated = true
  logout: () => void,        // limpia todo + persiste
}
// Persistencia: localStorage 'auth-storage'
```

#### useCartStore
```typescript
{
  items: CartItem[],              // { product, qty }
  suspendedCarts: SuspendedCart[],// carritos guardados
  addItem: (product) => void,
  removeItem: (productId) => void,
  updateQty: (productId, qty) => void,
  clearCart: () => void,
  getTotal: () => number,
  suspendCart: (name) => void,
  resumeCart: (suspendedId) => void,
}
// Persistencia: localStorage 'cart-storage'
```

#### useCashStore
```typescript
{
  activeRegister: CashRegister | null,
  setActiveRegister: (reg) => void,
}
```

#### useCacheStore
```typescript
{
  categories: { data, timestamp },
  settings: { data, timestamp },
  setCategories(data), getCategories(),
  setSettings(data), getSettings(),
  isCategoriesValid(ttlMs), isSettingsValid(ttlMs),
}
// Persistencia: sessionStorage 'cache-storage'
```

#### useUIStore
```typescript
{
  sidebarCollapsed: boolean,
  toggleSidebar: () => void,
}
// Persistencia: localStorage 'ui-storage'
```

### 6.5 Componentes UI Reutilizables

`src/components/ui/` contiene componentes base:

| Componente | Propósito |
|------------|-----------|
| `DataTable` | Tabla genérica con columnas configurables, sorting, empty states |
| `Modal` | Modal genérico con animación Framer Motion |
| `Button` | Botón estilizado con variantes (primary, secondary, danger) |
| `FormInput` | Input con label, error state, tema oscuro |
| `FormSelect` | Select con opciones, placeholder, error |
| `FormTextarea` | Textarea multilínea |
| `ToastContainer` | Contenedor de notificaciones toast |
| `ConfirmDialog` | Diálogo de confirmación acción peligrosa |
| `Skeleton` | Skeleton loader para estados de carga |
| `Pagination` | Paginación para tablas grandes |
| `LoadingSpinner` | Spinner de carga |
| `ErrorBoundary` | Captura errores de React y muestra fallback |

---

## 7. Capa de Dominio

### 7.1 Arquitectura Hexagonal (Puertos-Adaptadores)

```
┌────────────────────────────────────────────────────┐
│                   DOMAIN                           │
│  ┌─────────────┐  ┌──────────────┐  ┌───────────┐ │
│  │  models.ts   │  │   dtos.ts    │  │  ports/   │ │
│  │ (entidades)  │  │     (DTOs)   │  │(interfaces│ │
│  └─────────────┘  └──────────────┘  │ repositorio│ │
│                                      └───────────┘ │
└────────────────────────────────────────────────────┘
         ▲                      ▲
         │                      │
         │    Implementa        │    Implementa
         │                      │
┌────────┴────────┐    ┌────────┴──────────────────┐
│  infra/backup/  │    │  infra/persistence/        │
│  ElectronBackup │    │  Prisma*Repository.ts      │
│  Service.ts     │    │  (11 implementaciones)     │
└─────────────────┘    └───────────────────────────┘
```

### 7.2 Puertos (Interfaces de Repositorio)

Definidos en `src/domain/ports/`. Cada puerto define **qué** necesita la aplicación, no **cómo** se implementa.

```typescript
// Ejemplo: IUserRepository
interface IUserRepository {
  findAll(): Promise<User[]>
  findById(id: number): Promise<User | null>
  findByUsername(username: string): Promise<UserWithPassword | null>
  create(data: CreateUserDTO): Promise<User>
  update(id: number, data: UpdateUserDTO): Promise<User>
  delete(id: number): Promise<void>
  exists(username: string, excludeId?: number): Promise<boolean>
  count(): Promise<number>
}
```

### 7.3 Adaptadores (Implementaciones Concretas)

En `src/infrastructure/persistence/`:

| Puerto | Implementación | Notas |
|--------|---------------|-------|
| `IUserRepository` | `PrismaUserRepository` | Excluye `password_hash` en queries de listado |
| `IProductRepository` | `PrismaProductRepository` | `updateStock()` con protección atómica `stock >= quantity` |
| `ISaleRepository` | `PrismaSaleRepository` | `registerSale()` en transacción: crea venta + items + movimientos + descuenta stock + actualiza caja |
| `IClientRepository` | `PrismaClientRepository` | Búsqueda por DNI, código, RUC + validación duplicados |
| `ICashRegisterRepository` | `PrismaCashRegisterRepository` | `close()` con cálculo de diferencia + actualización de estado + `getTotalInflow()`: Σ aperturas + Σ ventas (base del saldo disponible) |
| `ISettingsRepository` | `PrismaSettingsRepository` | Key-value store con `upsert()` |
| `ICategoryRepository` | `PrismaCategoryRepository` | `getProductCount()` para proteger borrado |
| `IAuditLogRepository` | `PrismaAuditLogRepository` | Auditoría de acciones críticas |
| `IDashboardRepository` | `PrismaDashboardRepository` | Estadísticas agregadas, top products/clients |
| `ISupplierRepository` | `PrismaSupplierRepository` | Búsqueda por RUC + cuentas por pagar: `getOutstandingPurchases`, `getAccountsPayable` (groupBy), `registerPayment`, `applyPaymentToPurchase`, `getTotalPaid`, `getPaymentsByPurchase/ByIds` |
| `IPurchaseRepository` | `PrismaPurchaseRepository` | Transacción de recepción: actualiza stock + registra movimiento. `createReceivedWithoutStock()` crea la deuda al aumentar stock con razón COMPRA |
| `IDiscountRepository` | `PrismaDiscountRepository` | Descuentos y aplicabilidad por producto/categoría/monto |

---

## 8. Base de Datos

### 8.1 Modelo de Datos (16 modelos Prisma)

```
┌───────────┐     ┌──────────────┐     ┌───────────┐
│   users   │     │   clients    │     │  settings │
├───────────┤     ├──────────────┤     ├───────────┤
│ id (PK)   │     │ id (PK)      │     │ id (PK)   │
│ username  │     │ dni (UQ)     │     │ key (UQ)  │
│ password  │     │ name         │     │ value     │
│   _hash   │     │ phone        │     └───────────┘
│ role      │     │ code (UQ)    │
│ security_ │     │ tax_id (UQ)  │
│  _question│     └──────┬───────┘
│ security_ │            │
│ answer_   │     ┌──────▼───────┐     ┌───────────────────┐
│   hash    │     │   sales      │     │  sale_items       │
│           │     ├──────────────┤     ├───────────────────┤
│           │     │ id (PK)      │     │ id (PK)           │
└───────────┘     │ total        │◄────│ sale_id (FK)      │
                  │ subtotal     │     │ product_id (FK)   │
┌───────────┐     │ tax_amount   │     │ quantity          │
│ categories│     │ payment_     │     │ unit_price        │
├───────────┤     │  method      │     │ purchase_price    │
│ id (PK)   │     │ exchange_    │     └───────────────────┘
│ name      │     │  rate        │              ▲
└─────┬─────┘     │ client_id(FK)│     ┌────────┴──────────┐
      │           │ cash_register│     │   products        │
      │           │  _id (FK)    │     ├───────────────────┤
┌──────▼──────┐   └──────┬───────┘     │ id (PK)           │
│  products   │          │             │ sku (UQ)          │
├─────────────┤          │             │ name              │
│ id (PK)     │          │             │ price_purchase    │
│ sku (UQ)    │  ┌───────▼────────┐   │ price_sale        │
│ name        │  │ cash_registers │   │ stock             │
│ price_      │  ├────────────────┤   │ min_stock         │
│  purchase   │  │ id (PK)        │   │ category_id(FK)   │
│ price_sale  │  │ opening_amount │   │ supplier_id(FK)   │
│ stock       │  │ total_sales    │   └─────┬─────────────┘
│ min_stock   │  │ closed_at      │         │
│ category    │  │ closing_amount │   ┌─────▼─────────────┐
│  _id (FK)   │  │ difference     │   │ inventory_movements│
│ supplier    │  │ status         │   ├───────────────────┤
│  _id (FK)   │  └────────────────┘   │ id (PK)           │
└─────────────┘                       │ product_id (FK)   │
                                      │ type (ENTRADA/    │
┌───────────┐     ┌──────────────┐     │      SALIDA)      │
│ suppliers  │     │  purchases   │     │ quantity          │
├───────────┤     ├──────────────┤     │ reason            │
│ id (PK)   │     │ id (PK)      │     └───────────────────┘
│ name      │◄────│ supplier_id  │
│ ruc (UQ)  │     │  (FK)        │     ┌──────────────┐
│ phone     │     │ total_amount │     │ audit_logs   │
│ email     │     │ status       │     ├──────────────┤
│ address   │     │ payment_     │     │ id (PK)      │
└───────────┘     │  status      │     │ user_id (FK) │
                  │              │     │ action       │
┌───────────────┐ │              │     │ entity       │
│ purchase_items│ │              │     │ entity_id    │
├───────────────┤ └──────────────┘     │ created_at   │
│ id (PK)       │                     └──────────────┘
│ purchase_id   │
│  (FK)         │
│ product_id(FK)│
│ quantity      │
│ unit_cost     │
└───────────────┘
```

El diagrama resume las relaciones principales. Los 16 modelos incluyen además `discounts` y `product_discounts` (descuentos y su relación con productos), `supplier_payments` (pagos a proveedores aplicados FIFO, con `purchase_id` opcional) y las columnas contables `purchases.paid_amount` y `purchases.payment_status`. `Discount` incluye vencimiento opcional (`expires_at`).

Los importes se persisten como unidades menores enteras (`BigInt` en Prisma y `INTEGER` en SQLite), incluyendo precios, líneas de venta/compra, totales y movimientos de caja. Tasas como `exchange_rate` o `tax_rate` y porcentajes no representan centavos. Para bases antiguas, el proceso principal aplica una migración de conversión respaldada; probar siempre con una copia antes de actualizar.

### 8.2 Índices

- `products`: category_id, stock+min_stock (compuesto), name, sku, supplier_id
- `sales`: cash_register_id, client_id, created_at, payment_method
- `sale_items`: sale_id, product_id
- `inventory_movements`: product_id, type
- `purchases`: supplier_id, status, payment_status, created_at
- `purchase_items`: purchase_id, product_id
- `supplier_payments`: supplier_id, purchase_id, created_at
- `audit_logs`: user_id, entity, created_at
- `clients`: name (para búsqueda), dni (único)

### 8.3 Transacciones

Prisma `$transaction()` se usa en operaciones críticas para mantener consistencia:

```typescript
// Ejemplo: registrar venta (PrismaSaleRepository.registerSale)
await prisma.$transaction(async (tx) => {
  // 1. Crear venta
  const sale = await tx.sale.create({ data: { ... } })
  // 2. Crear items + descontar stock (con verificación atómica)
  for (const item of input.items) {
    await tx.saleItem.create({ data: { sale_id: sale.id, ... } })
    const result = await tx.product.updateMany({
      where: { id: item.product_id, stock: { gte: item.quantity } },
      data: { stock: { decrement: item.quantity } },
    })
    if (result.count === 0) throw new Error('Stock insuficiente')
    await tx.inventoryMovement.create({ data: { ... } })
  }
  // 3. Actualizar totales de caja
  await tx.cashRegister.update({
    where: { id: input.cash_register_id },
    data: { total_sales: { increment: input.total } },
  })
  return sale.id
})
```

---

## 9. Seguridad

### 9.1 Capas de Seguridad

- **Aislamiento Electron:** `contextIsolation: true`, `nodeIntegration: false`; la interfaz recibe una API limitada mediante preload.
- **Credenciales y sesión:** contraseñas y respuestas de seguridad con `bcryptjs`; la sesión del proceso principal es en memoria y se pierde al reiniciar.
- **Rate limiting:** límites separados para login y recuperación; ambos se mantienen en memoria.
- **Autorización:** roles `ADMIN` y `VENDEDOR`; los handlers sensibles verifican sesión/rol en el proceso principal, sin depender de las rutas ocultas de la UI.
- **Auditoría:** el actor de las operaciones protegidas se deriva de la sesión principal, no de un identificador enviado por el renderer.
- **Validación:** Zod se usa en los handlers con esquemas definidos y los servicios aplican reglas de negocio; no todos los argumentos IPC tienen esquema Zod.
- **Archivos y stock:** restauración/eliminación de respaldos valida rutas; la salida de stock se comprueba en el servicio y en persistencia.
- **Reglas financieras:** los pagos a proveedores solo se registran sobre deuda pendiente de compras recibidas, no exceden la deuda ni el saldo disponible de la empresa, y se aplican FIFO con auditoría del usuario de sesión.
- **Contenido:** se configura Content-Security-Policy en la aplicación empaquetada. No debe interpretarse como garantía de que toda conexión de red está deshabilitada.

### 9.2 Rate Limiter

Los límites se implementan en memoria mediante mapas separados para login y recuperación; se reinician al cerrar la aplicación.

| Flujo | Límite | Clave y ventana |
|-------|--------|-----------------|
| Login | 5 intentos fallidos; bloqueo de 15 minutos | Nombre de usuario |
| Recuperación | 5 solicitudes entre consulta y verificación; bloqueo de 1 minuto | Nombre normalizado de usuario |

### 9.3 Recuperación de Contraseña

1. Usuario ingresa su nombre de usuario.
2. Se muestra la misma indicación genérica; no se revela la pregunta guardada ni si la cuenta existe.
3. La respuesta se compara de forma normalizada; la verificación correcta genera un token UUID de un solo uso, válido por 10 minutos.
4. El token permite cambiar la contraseña una sola vez; una respuesta fallida produce un mensaje uniforme y consume el límite de recuperación.

---

## 10. Flujo de Datos — Ejemplo Completo

### 10.1 Registrar una Venta

```
Usuario en Terminal POS
       │
       ▼
1. Sales.tsx — fetchData()
   ├── window.api.getAllProducts()   → IPC 'products:getAll'
   ├── window.api.getAllClients()    → IPC 'clients:getAll'
   ├── window.api.getOpenRegister()  → IPC 'cash:getOpen'
   ├── window.api.getSettings()      → IPC 'settings:getAll'
   └── window.api.getTaxSettings()   → IPC 'settings:getTax'

2. Usuario escanea/agrega productos
   └── addItem(product) → zustand useCartStore
       └── getTotal() → vista previa del carrito (no es fuente confiable)

3. Usuario selecciona cliente y paga
   └── handleCheckout()
       ├── window.api.registerSale(data, items)
       │   └── IPC 'sales:register'
       │       └── SaleService.registerSale()
       │           ├── Validar los datos de entrada
       │           ├── Validar cliente, productos y stock
       │           ├── Obtener precios vigentes desde persistencia
       │           ├── Comprobar descuentos activos, vencimiento y aplicabilidad
       │           ├── Recalcular impuestos y todos los totales en backend
       │           ├── Obtener actor de auditoría desde la sesión principal
       │           └── PrismaSaleRepository.registerSale()
       │               └── $transaction:
       │                   1. sale.create()
       │                   2. Por cada item:
       │                      a. saleItem.create()
       │                      b. product.updateMany(stock decrement)
       │                      c. inventoryMovement.create('SALIDA')
       │                   3. cashRegister.update(total_sales += total)
       │
       ├── setShowSuccess(true)
       ├── generateTicketPDF() → jsPDF en la interfaz
       └── clearCart()
```

El renderer puede mostrar importes calculados para facilitar la interacción, pero el backend vuelve a calcular lo persistido. Los importes se almacenan en unidades menores enteras; los datos del carrito no sustituyen los precios ni las reglas guardadas en la base.

### 10.2 Login con Rate Limiting

```
Login.tsx
  │
  ├── handleLogin(user, pass)
  │   └── window.api.login(user, pass)
  │       └── IPC 'auth:login'
  │           └── AuthService.login()
  │               ├── checkRateLimit(username)
  │               │   ├── ¿Map tiene registro? ¿lockedUntil > now?
  │               │   │   ├── Sí → return { locked: true, error: "Bloqueado X min" }
  │               │   │   └── No → allowed = true
  │               │
  │               ├── userRepo.findByUsername(username)
  │               │   ├── ¿No existe? →
  │               │   │   recordFailure(username) → return error
  │               │   └── Existe → bcrypt.compare(password, hash)
  │               │
  │               ├── ¿Password incorrecto? →
  │               │   recordFailure(username) → return attempts remaining
  │               │
  │               └── Éxito →
  │                   resetRateLimit(username)
  │                   setCurrentUser(user)
  │                   return { success: true, user }
  │
  ├── zustand: login(user) → set isAuthenticated = true
  │
  └── navigate('/dashboard')
```

---

## 11. Construcción y Empaquetado

### 11.1 Scripts de Build

```bash
# Desarrollo
pnpm run dev               # Vite dev server + Electron

# Bundles de producción, sin generar instaladores
pnpm run build

# Instalador Windows x64 (Squirrel)
pnpm run build:win         # genera schema.sql, Prisma Client, bundles y paquete

# Linux x64 (AppImage y DEB)
pnpm run build:linux

# Ambos sistemas
pnpm run build:all

# Pruebas
pnpm run test:run
pnpm run test:regression
```

### 11.2 Contenido y datos de usuario

electron-builder empaqueta `dist/`, `dist-electron/` y las dependencias de Node; desempaqueta los módulos nativos de Prisma y `better-sqlite3`. Se incluyen `prisma/schema.sql` y el SQL de la migración monetaria. El addon `better-sqlite3` debe ser compatible con la versión de Electron de destino.

### 11.3 Distribución

La configuración actual genera Windows x64 mediante Squirrel y Linux x64 como AppImage y DEB. El nombre del producto es `InventarioPOS`, el identificador de aplicación es `com.inventario.pos` y el directorio de salida está fijado como `sistemaPOS 2.0.0`; no se deriva de `package.json`.

En la versión empaquetada, la base SQLite se guarda como `dev.sqlite3` dentro del directorio `userData` de Electron. Los respaldos se almacenan en una subcarpeta `backups` de ese directorio.

---

## 12. Guía de Desarrollo

### 12.1 Primeros Pasos

```bash
# 1. Clonar
git clone <repo>
cd POS-VENTA-SIS

# 2. Requisito: Node.js 20.19+ o 22.12+; instalar dependencias
pnpm install

# 3. Crear .env y definir DATABASE_URL de forma explícita para la base elegida
# No apuntar a una base existente hasta verificar ruta y respaldo.

# 4. Regenerar Prisma Client + schema.sql
pnpm run db:generate
pnpm run db:schema

# 5. Iniciar en modo desarrollo
pnpm run dev
```

**Atención a las rutas de desarrollo:** `DATABASE_URL` en `.env` (por ejemplo `file:./dev.sqlite3`) define la base para la app y el CLI; `ElectronBackupService` construye la ruta `<proyecto>/prisma/dev.sqlite3` cuando no está empaquetado. Configura y verifica que la app y los respaldos apunten a la misma base. No muevas ni sobrescribas datos existentes sin una copia aislada verificada.

### 12.2 Modificar la Base de Datos

```bash
# 1. Editar prisma/schema.prisma
# 2. Crear migración Prisma (solo con una base de desarrollo aislada)
pnpm run db:migrate

# 3. Regenerar schema.sql (importante para producción)
pnpm run db:schema

# 4. Verificar que prisma/schema.sql tenga los cambios
```

El arranque no ejecuta automáticamente cualquier migración arbitraria del directorio Prisma: inicializa bases vacías desde `schema.sql` y aplica las migraciones incrementales explícitamente implementadas en `migrationRunner.ts`. Para nuevas versiones, define y prueba el camino de migración sobre una copia representativa.

### 12.3 Agregar un Nuevo IPC Handler

```typescript
// 1. Implementar la operación en el servicio de dominio y sus puertos/adaptadores.

// 2. Handler — src/backend/ipc/<dominio>Handlers.ts
ipcMain.handle("clients:create", wrapIpc(
  requireSession((data) => $.clientService.createClient(data, getSessionUserId())),
  clientSchema,
));

// El actor de auditoría se deriva de la sesión principal, no se acepta del renderer.

// 3. Exponer únicamente el método necesario en el preload
// src/frontend/preload/index.ts
contextBridge.exposeInMainWorld('api', {
  createClient: (data) => ipcRenderer.invoke('clients:create', data),
});

// 4. Actualizar el contrato público de TypeScript — src/env.d.ts
// 5. Registrar el módulo/domain handler en src/backend/ipc.ts
// 6. Añadir o extender pruebas IPC para permisos, argumentos y auditoría
```

### 12.4 Agregar una Nueva Página

```typescript
// 1. Crear src/frontend/pages/MiPagina.tsx
export default function MiPagina() { ... }

// 2. src/frontend/App.tsx — lazy import + ruta
const MiPagina = lazy(() => import('./pages/MiPagina.tsx'));

// Dentro de <Routes> dentro de MainLayout:
<Route path="mi-ruta" element={<MiPagina />} />

// 3. src/frontend/components/layout/Sidebar.tsx — agregar a routes[]
{ name: 'Mi Pagina', path: '/mi-ruta', icon: MiIcone },
```

### 12.5 Pruebas

```bash
# Ejecutar pruebas
pnpm test                 # modo watch
pnpm run test:run         # suite completa, una ejecución
pnpm run test:regression  # setup, IPC, ventas, recuperación y dinero exacto

# Las pruebas se encuentran junto a los módulos en src/backend, src/domain
# y src/infrastructure.
```

### 12.6 Linting

```bash
pnpm run lint
# ESLint con TypeScript, react-hooks y reglas de seguridad
```

El proyecto no tiene un workflow CI configurado; los comandos se ejecutan localmente.

---

## Apéndice: Preguntas Frecuentes

**¿Dónde se guarda la base de datos?**
- En desarrollo: ubicación establecida por `DATABASE_URL`; verifica que coincida con la ruta usada por el servicio de respaldos.
- En producción: `dev.sqlite3` bajo el directorio `userData` de Electron (por ejemplo, `%APPDATA%/InventarioPOS/dev.sqlite3` en Windows).

**¿Cómo pruebo el alta o una migración desde cero?**
Usa una copia aislada de la base o un archivo de prueba temporal. No borres ni sobrescribas `dev.sqlite3` o los respaldos de datos existentes para reiniciar la aplicación.

**¿Por qué no se actualiza el frontend cuando cambio código del main process?**
Vite hot-reload solo aplica al renderer. Para cambios en `src/backend/`, debes cerrar la ventana de Electron y reiniciar `pnpm run dev`.

**¿Cómo hago backup de los datos?**
Desde Ajustes → Backups, o automáticamente cada día. Los backups se guardan comprimidos (gzip) en la carpeta `backups/`.
