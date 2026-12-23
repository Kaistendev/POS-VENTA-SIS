import "dotenv/config";
import { BrowserWindow as e, app as t, dialog as n, ipcMain as r, session as i } from "electron";
import a from "path";
import o from "fs";
import s from "pino";
import c from "@prisma/client";
import { PrismaBetterSqlite3 as l } from "@prisma/adapter-better-sqlite3";
import { ZodError as u, z as d } from "zod";
import { pipeline as f } from "stream";
import { promisify as p } from "util";
import { createGunzip as m, createGzip as h } from "zlib";
import { jsPDF as g } from "jspdf";
import _ from "jspdf-autotable";
import v from "exceljs";
import y from "bcryptjs";
import b from "node:crypto";
import ee, { existsSync as x, mkdirSync as te, readFileSync as S, writeFileSync as C } from "node:fs";
import ne, { join as w } from "node:path";
import { fileURLToPath as T } from "url";
import E from "node:fs/promises";
//#region \0rolldown/runtime.js
var re = Object.defineProperty, ie = (e, t) => {
	let n = {};
	for (var r in e) re(n, r, {
		get: e[r],
		enumerable: !0
	});
	return t || re(n, Symbol.toStringTag, { value: "Module" }), n;
}, D = s({
	level: "info",
	timestamp: s.stdTimeFunctions.isoTime
}), ae = !1;
function oe() {
	if (ae || (ae = !0, !t.isPackaged)) return;
	let e = t.getPath("userData"), n = a.join(e, "dev.sqlite3");
	o.existsSync(e) || o.mkdirSync(e, { recursive: !0 }), o.existsSync(n) || D.info(`Database will be created at ${n} on first connect`);
	let r = `file:${n.replace(/\\/g, "/")}`;
	process.env.DATABASE_URL = r, D.info(`Database URL: ${process.env.DATABASE_URL}`);
}
//#endregion
//#region src/shared/errors.ts
var se = /* @__PURE__ */ ie({
	BusinessRuleError: () => M,
	ConflictError: () => j,
	DomainError: () => O,
	NotFoundError: () => k,
	ValidationError: () => A
}), O = class extends Error {}, k = class extends O {
	code = "NOT_FOUND";
	constructor(e, t) {
		super(t ? `${e} no encontrado (${t})` : `${e} no encontrado`), this.name = "NotFoundError";
	}
}, A = class extends O {
	code = "VALIDATION";
	errors;
	constructor(e, t) {
		super(e), this.name = "ValidationError", this.errors = t || [];
	}
}, j = class extends O {
	code = "CONFLICT";
	constructor(e) {
		super(e), this.name = "ConflictError";
	}
}, M = class extends O {
	code = "BUSINESS_RULE";
	constructor(e) {
		super(e), this.name = "BusinessRuleError";
	}
}, ce = (e) => {
	if (!Number.isFinite(e)) throw new A("Money amount must be a finite number");
	let t = e.toString().toLowerCase(), n = t.indexOf("e"), r = n === -1 ? t : t.slice(0, n), i = n === -1 ? 0 : Number(t.slice(n + 1)), a = r.startsWith("-"), o = a ? r.slice(1) : r, s = o.indexOf("."), c = s === -1 ? o : o.slice(0, s), l = s === -1 ? "" : o.slice(s + 1), u = `${c}${l}`;
	if (!u || !Number.isInteger(i) || [...u].some((e) => e < "0" || e > "9")) throw new A("Money amount must be a finite number");
	let d = BigInt(u) * (a ? -1n : 1n), f = l.length - i, p = 1n;
	return f > 0 ? p = 10n ** BigInt(f) : f < 0 && (d *= 10n ** BigInt(-f)), {
		numerator: d,
		denominator: p
	};
}, le = (e, t) => {
	if (t <= 0n) throw new A("Ratio denominator must be positive");
	return e < 0n ? -le(-e, t) : (e + t / 2n) / t;
}, N = class e {
	_cents;
	constructor(e) {
		this._cents = e;
	}
	static create(t) {
		if (t < 0) throw new A("Money amount cannot be negative");
		return e.fromSignedAmount(t);
	}
	static fromSignedAmount(t) {
		let n = ce(t);
		return new e(le(n.numerator * 100n, n.denominator));
	}
	static zero() {
		return new e(0n);
	}
	static fromCents(t) {
		let n = e.toIntegerCents(t);
		if (n < 0n) throw new A("Cents cannot be negative");
		return new e(n);
	}
	static fromSignedCents(t) {
		return new e(e.toIntegerCents(t));
	}
	static ratioFromNumber(e) {
		return ce(e);
	}
	static toIntegerCents(e) {
		if (typeof e == "bigint") return e;
		if (!Number.isSafeInteger(e)) throw new A("Cents must be a safe integer");
		return BigInt(e);
	}
	get value() {
		return this.toNumber();
	}
	get cents() {
		return this._cents;
	}
	add(t) {
		return new e(this._cents + t._cents);
	}
	subtract(t) {
		if (t._cents > this._cents) throw new A("Cannot subtract a larger amount");
		return new e(this._cents - t._cents);
	}
	multiply(e) {
		let t = ce(e);
		if (t.numerator < 0n) throw new A("Multiplication factor cannot be negative");
		return this.multiplyRatio(t.numerator, t.denominator);
	}
	multiplyRatio(t, n) {
		if (t < 0n) throw new A("Multiplication factor cannot be negative");
		return new e(le(this._cents * t, n));
	}
	subtractSigned(t) {
		return new e(this._cents - t._cents);
	}
	equals(e) {
		return this._cents === e._cents;
	}
	isGreaterThan(e) {
		return this._cents > e._cents;
	}
	isLessThan(e) {
		return this._cents < e._cents;
	}
	toString() {
		let e = this._cents < 0n ? "-" : "", t = this._cents < 0n ? -this._cents : this._cents;
		return `${e}${t / 100n}.${(t % 100n).toString().padStart(2, "0")}`;
	}
	toNumber() {
		if (this._cents > BigInt(2 ** 53 - 1) || this._cents < BigInt(-(2 ** 53 - 1))) throw new A("Money amount exceeds the safe number range");
		return Number(this._cents) / 100;
	}
}, ue = 1000000n;
function P(e) {
	let t = N.fromSignedAmount(e).cents;
	if (t > BigInt(2 ** 53 - 1) || t < BigInt(-(2 ** 53 - 1))) throw RangeError("El importe excede el rango seguro de unidades menores.");
	return t;
}
function F(e) {
	return N.fromSignedCents(e).toNumber();
}
function de(e) {
	if (!Number.isFinite(e) || e < 0) throw Error("El porcentaje debe ser finito y no negativo.");
	let { numerator: t, denominator: n } = N.ratioFromNumber(e), r = (t * ue + n / 2n) / n;
	if (r > BigInt(2 ** 53 - 1)) throw RangeError("El porcentaje excede el rango seguro de almacenamiento.");
	return r;
}
function fe(e) {
	let t = typeof e == "bigint" ? e : BigInt(e);
	if (t < 0n || t > BigInt(2 ** 53 - 1)) throw Error("El porcentaje almacenado está fuera del rango seguro.");
	return Number(t) / Number(ue);
}
//#endregion
//#region src/infrastructure/persistence/moneyMappers.ts
var pe = /* @__PURE__ */ new Set([
	"price_purchase",
	"price_sale",
	"opening_amount",
	"total_sales",
	"closing_amount",
	"difference",
	"total",
	"subtotal",
	"tax_amount",
	"discount_total",
	"unit_price",
	"purchase_price",
	"discount_value",
	"discount_amount",
	"final_unit_price",
	"total_amount",
	"paid_amount",
	"amount",
	"unit_cost",
	"min_purchase_amount",
	"value"
]), me = (e, t) => e === "value" && t.type === "PERCENTAGE" || e === "discount_value" && t.discount_type === "PERCENTAGE";
function I(e) {
	if (Array.isArray(e)) return e.map((e) => I(e));
	if (typeof e != "object" || !e || e instanceof Date) return e;
	let t = e, n = {};
	for (let [e, r] of Object.entries(t)) typeof r == "bigint" ? me(e, t) ? n[e] = fe(r) : pe.has(e) ? n[e] = F(r) : n[e] = r : n[e] = I(r);
	return n;
}
function he(e) {
	if (Array.isArray(e)) return e.map((e) => he(e));
	if (typeof e != "object" || !e || e instanceof Date) return e;
	let t = e, n = {};
	for (let [e, r] of Object.entries(t)) typeof r == "number" ? me(e, t) ? n[e] = de(r) : pe.has(e) ? n[e] = P(r) : n[e] = r : n[e] = he(r);
	return n;
}
//#endregion
//#region src/infrastructure/persistence/PrismaProductRepository.ts
var ge = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async findAll(e, t) {
		let n = {};
		return e && (n.OR = [
			{ name: { contains: e } },
			{ sku: { contains: e } },
			{ description: { contains: e } }
		]), t && (n.category_id = t), I(await this.prisma.product.findMany({
			where: n,
			select: {
				id: !0,
				sku: !0,
				name: !0,
				description: !0,
				price_sale: !0,
				price_purchase: !0,
				stock: !0,
				min_stock: !0,
				created_at: !0,
				updated_at: !0,
				category_id: !0,
				supplier_id: !0,
				category: { select: {
					id: !0,
					name: !0
				} },
				supplier: { select: {
					id: !0,
					name: !0
				} }
			},
			orderBy: { created_at: "desc" }
		}));
	}
	async findById(e) {
		return I(await this.prisma.product.findUnique({
			where: { id: e },
			include: {
				category: !0,
				supplier: !0
			}
		}));
	}
	async findByIds(e) {
		return I(await this.prisma.product.findMany({ where: { id: { in: e } } }));
	}
	async findBySku(e) {
		return I(await this.prisma.product.findUnique({ where: { sku: e } }));
	}
	async findLowStock() {
		return I(await this.prisma.product.findMany({
			where: { stock: { lte: this.prisma.product.fields.min_stock } },
			include: { category: !0 },
			orderBy: { stock: "asc" }
		}));
	}
	async create(e) {
		let t = e.stock || 0;
		return I(await this.prisma.product.create({ data: {
			sku: e.sku,
			name: e.name,
			price_sale: P(e.price_sale),
			price_purchase: P(e.price_purchase),
			description: e.description,
			category_id: e.category_id,
			supplier_id: e.supplier_id,
			min_stock: e.min_stock,
			stock: t
		} }));
	}
	async update(e, t) {
		return I(await this.prisma.product.update({
			where: { id: e },
			data: he(t),
			include: {
				category: !0,
				supplier: !0
			}
		}));
	}
	async delete(e) {
		await this.prisma.product.delete({ where: { id: e } });
	}
	async getSalesCount(e) {
		return this.prisma.saleItem.count({ where: { product_id: e } });
	}
	async updateStock(e, t) {
		if (t < 0) {
			if ((await this.prisma.product.updateMany({
				where: {
					id: e,
					stock: { gte: Math.abs(t) }
				},
				data: { stock: { increment: t } }
			})).count === 0) throw new M("Stock insuficiente");
		} else await this.prisma.product.update({
			where: { id: e },
			data: { stock: { increment: t } }
		});
	}
	async createMovement(e) {
		await this.prisma.inventoryMovement.create({ data: e });
	}
	async getMovements(e, t = 50) {
		return this.prisma.inventoryMovement.findMany({
			where: { product_id: e },
			orderBy: { created_at: "desc" },
			take: t
		});
	}
	async getInventoryValuation() {
		let e = await this.prisma.product.findMany({ select: {
			stock: !0,
			price_purchase: !0,
			price_sale: !0
		} }), t = (e) => Math.round(e * 100) / 100, n = 0, r = 0, i = 0;
		for (let t of e) {
			if (t.stock <= 0) continue;
			n += t.stock;
			let e = F(t.price_purchase), a = F(t.price_sale);
			r += t.stock * e, i += t.stock * a;
		}
		return {
			units_in_stock: n,
			cost_value: t(r),
			potential_revenue: t(i)
		};
	}
}, _e = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async findAll(e) {
		let t = e ? { OR: [
			{ dni: { contains: e } },
			{ name: { contains: e } },
			{ code: { contains: e } },
			{ tax_id: { contains: e } }
		] } : {};
		return this.prisma.client.findMany({
			where: t,
			orderBy: { created_at: "desc" }
		});
	}
	async findById(e) {
		return this.prisma.client.findUnique({ where: { id: e } });
	}
	async findByDni(e) {
		return this.prisma.client.findFirst({ where: { dni: e } });
	}
	async findByCode(e) {
		return this.prisma.client.findFirst({ where: { code: e } });
	}
	async findByTaxId(e) {
		return this.prisma.client.findFirst({ where: { tax_id: e } });
	}
	async create(e) {
		return this.prisma.client.create({ data: e });
	}
	async update(e, t) {
		return this.prisma.client.update({
			where: { id: e },
			data: t
		});
	}
	async delete(e) {
		await this.prisma.client.delete({ where: { id: e } });
	}
	async getSalesCount(e) {
		return this.prisma.sale.count({ where: { client_id: e } });
	}
};
//#endregion
//#region src/shared/helpers.ts
function L(e, t, n) {
	if (!t && !n) return {};
	let r = {};
	return t && (r[e] = {
		...r[e] || {},
		gte: t
	}), n && (r[e] = {
		...r[e] || {},
		lte: n
	}), r;
}
async function R(e, t, n) {
	let r = await e();
	if (!r) {
		let { NotFoundError: e } = await Promise.resolve().then(() => se);
		throw new e(t, n);
	}
	return r;
}
//#endregion
//#region src/infrastructure/persistence/PrismaSaleRepository.ts
var ve = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async findAll(e) {
		let t = {};
		return Object.assign(t, L("created_at", e?.startDate, e?.endDate)), e?.clientId && (t.client_id = e.clientId), e?.cashRegisterId && (t.cash_register_id = e.cashRegisterId), I(await this.prisma.sale.findMany({
			where: t,
			select: {
				id: !0,
				total: !0,
				subtotal: !0,
				tax_amount: !0,
				payment_method: !0,
				created_at: !0,
				updated_at: !0,
				cash_register_id: !0,
				client_id: !0,
				client: { select: {
					id: !0,
					name: !0,
					dni: !0
				} },
				cash_register: { select: {
					id: !0,
					opened_at: !0,
					opening_amount: !0
				} },
				items: { select: {
					id: !0,
					quantity: !0,
					unit_price: !0,
					product: { select: {
						id: !0,
						name: !0
					} }
				} }
			},
			orderBy: { created_at: "desc" }
		}));
	}
	async findById(e) {
		return I(await this.prisma.sale.findUnique({
			where: { id: e },
			include: {
				items: { include: { product: !0 } },
				client: !0,
				cash_register: !0
			}
		}));
	}
	async findToday() {
		let e = /* @__PURE__ */ new Date();
		e.setHours(0, 0, 0, 0);
		let t = /* @__PURE__ */ new Date();
		return t.setHours(23, 59, 59, 999), I(await this.prisma.sale.findMany({
			where: { created_at: {
				gte: e,
				lte: t
			} },
			include: {
				client: !0,
				cash_register: !0
			},
			orderBy: { created_at: "desc" }
		}));
	}
	async findLast() {
		return I(await this.prisma.sale.findFirst({
			orderBy: { created_at: "desc" },
			include: { items: !0 }
		}));
	}
	async getStats(e, t) {
		let n = {};
		Object.assign(n, L("created_at", e, t));
		let r = await this.prisma.sale.aggregate({
			where: n,
			_count: { id: !0 },
			_sum: { total: !0 },
			_avg: { total: !0 }
		}), i = r._sum.total ?? 0n;
		return {
			totalSales: r._count.id,
			totalRevenue: F(i),
			averageSale: r._count.id > 0 ? N.fromSignedCents(i).multiply(1 / r._count.id).toNumber() : 0
		};
	}
	async registerSale(e) {
		return this.prisma.$transaction(async (t) => {
			let n = await t.sale.create({ data: {
				cash_register_id: e.cash_register_id,
				client_id: e.client_id,
				subtotal: P(e.subtotal),
				tax_amount: P(e.tax_amount),
				total: P(e.total),
				discount_total: P(e.discount_total || 0),
				payment_method: e.payment_method,
				exchange_rate: e.exchange_rate || 0
			} });
			for (let r of e.items) {
				let e = he(r);
				if (await t.saleItem.create({ data: {
					sale_id: n.id,
					product_id: r.product_id,
					quantity: r.quantity,
					...e,
					discount_name: r.discount_name ?? null,
					discount_type: r.discount_type ?? null,
					discount_value: e.discount_value ?? null,
					discount_amount: e.discount_amount ?? 0n,
					final_unit_price: e.final_unit_price ?? null
				} }), (await t.product.updateMany({
					where: {
						id: r.product_id,
						stock: { gte: r.quantity }
					},
					data: { stock: { decrement: r.quantity } }
				})).count === 0) throw new M(`Stock insuficiente para el producto ${r.product_id}`);
				await t.inventoryMovement.create({ data: {
					product_id: r.product_id,
					type: "SALIDA",
					quantity: r.quantity,
					reason: "VENTA"
				} });
			}
			return await t.cashRegister.update({
				where: { id: e.cash_register_id },
				data: { total_sales: { increment: P(e.total) } }
			}), n.id;
		});
	}
	async cancelSale(e) {
		let t = await this.prisma.sale.findUnique({
			where: { id: e },
			include: { items: !0 }
		});
		if (!t) throw Error("Venta no encontrada");
		await this.prisma.$transaction(async (n) => {
			for (let e of t.items) await n.product.update({
				where: { id: e.product_id },
				data: { stock: { increment: e.quantity } }
			}), await n.inventoryMovement.create({ data: {
				product_id: e.product_id,
				type: "ENTRADA",
				quantity: e.quantity,
				reason: "DEVOLUCION"
			} });
			await n.cashRegister.update({
				where: { id: t.cash_register_id },
				data: { total_sales: { decrement: t.total } }
			}), await n.sale.delete({ where: { id: e } });
		});
	}
}, ye = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async findOpen() {
		return I(await this.prisma.cashRegister.findFirst({
			where: { closed_at: null },
			orderBy: { opened_at: "desc" }
		}));
	}
	async findById(e) {
		return I(await this.prisma.cashRegister.findUnique({
			where: { id: e },
			include: { sales: { include: {
				client: !0,
				items: { include: { product: !0 } }
			} } }
		}));
	}
	async findAll(e, t) {
		let n = {};
		return Object.assign(n, L("opened_at", e, t)), I(await this.prisma.cashRegister.findMany({
			where: n,
			include: { _count: { select: { sales: !0 } } },
			orderBy: { opened_at: "desc" }
		}));
	}
	async create(e) {
		return this.prisma.cashRegister.create({ data: {
			opening_amount: P(e),
			total_sales: 0n
		} }).then((e) => I(e));
	}
	async close(e, t, n, r) {
		await this.prisma.cashRegister.update({
			where: { id: e },
			data: {
				closed_at: /* @__PURE__ */ new Date(),
				closing_amount: P(t),
				difference: P(n),
				status: r
			}
		});
	}
	async updateTotalSales(e, t) {
		await this.prisma.cashRegister.update({
			where: { id: e },
			data: { total_sales: { increment: P(t) } }
		});
	}
	async getSalesCount(e, t) {
		return this.prisma.sale.count({ where: {
			cash_register_id: e,
			created_at: { gte: t }
		} });
	}
	async getTotalInflow() {
		let e = await this.prisma.cashRegister.aggregate({ _sum: {
			opening_amount: !0,
			total_sales: !0
		} });
		return F(e._sum.opening_amount ?? 0n) + F(e._sum.total_sales ?? 0n);
	}
	async getDailySummary(e) {
		let t = /* @__PURE__ */ new Date();
		t.setHours(0, 0, 0, 0);
		let n = /* @__PURE__ */ new Date();
		n.setHours(23, 59, 59, 999);
		let r = {
			cash_register_id: e,
			created_at: {
				gte: t,
				lte: n
			}
		}, i = await this.prisma.cashRegister.findFirst({ where: {
			id: e,
			opened_at: { gte: t }
		} });
		if (!i) throw Error("Caja no encontrada o no está abierta hoy.");
		let a = await this.prisma.sale.aggregate({
			where: r,
			_count: { id: !0 },
			_sum: { total: !0 },
			_avg: { total: !0 }
		}), o = await this.prisma.sale.groupBy({
			by: ["payment_method"],
			where: r,
			_count: { id: !0 },
			_sum: { total: !0 }
		}), s = a._sum.total ?? 0n;
		return {
			register: I(i),
			totalSales: a._count.id,
			totalRevenue: F(s),
			averageSale: a._count.id > 0 ? N.fromSignedCents(s).multiply(1 / a._count.id).toNumber() : 0,
			salesByPayment: I(o)
		};
	}
}, be = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async findAll(e) {
		let t = {};
		return e && (t.OR = [
			{ name: { contains: e } },
			{ ruc: { contains: e } },
			{ email: { contains: e } }
		]), this.prisma.supplier.findMany({
			where: t,
			include: { _count: { select: {
				products: !0,
				purchases: !0
			} } },
			orderBy: { name: "asc" }
		});
	}
	async findById(e) {
		return I(await this.prisma.supplier.findUnique({
			where: { id: e },
			include: {
				products: { select: {
					id: !0,
					name: !0,
					sku: !0,
					stock: !0
				} },
				purchases: {
					orderBy: { created_at: "desc" },
					take: 10
				}
			}
		}));
	}
	async findByRuc(e) {
		return this.prisma.supplier.findFirst({ where: { ruc: e } });
	}
	async create(e) {
		return this.prisma.supplier.create({ data: e });
	}
	async update(e, t) {
		return this.prisma.supplier.update({
			where: { id: e },
			data: t
		});
	}
	async delete(e) {
		await this.prisma.supplier.delete({ where: { id: e } });
	}
	async hasProducts(e) {
		return await this.prisma.product.count({ where: { supplier_id: e } }) > 0;
	}
	async hasPurchases(e) {
		return await this.prisma.purchase.count({ where: { supplier_id: e } }) > 0;
	}
	async getOutstandingPurchases(e) {
		return I(await this.prisma.purchase.findMany({
			where: {
				supplier_id: e,
				status: "RECEIVED",
				payment_status: { not: "PAID" }
			},
			orderBy: { created_at: "asc" }
		}));
	}
	async getAccountsPayable() {
		let e = await this.prisma.purchase.groupBy({
			by: ["supplier_id"],
			where: {
				status: "RECEIVED",
				payment_status: { not: "PAID" }
			},
			_sum: {
				total_amount: !0,
				paid_amount: !0
			},
			_count: { id: !0 }
		});
		if (e.length === 0) return [];
		let t = await this.prisma.supplier.findMany({
			where: { id: { in: e.map((e) => e.supplier_id) } },
			select: {
				id: !0,
				name: !0,
				ruc: !0
			}
		}), n = new Map(t.map((e) => [e.id, e]));
		return e.map((e) => {
			let t = n.get(e.supplier_id), r = F((e._sum.total_amount ?? 0n) - (e._sum.paid_amount ?? 0n));
			return {
				supplier_id: e.supplier_id,
				name: t?.name ?? `Proveedor #${e.supplier_id}`,
				ruc: t?.ruc ?? null,
				total_owed: Math.round(r * 100) / 100,
				unpaid_purchases: e._count.id
			};
		}).filter((e) => e.total_owed > 0).sort((e, t) => t.total_owed - e.total_owed);
	}
	async registerPayment(e) {
		return I(await this.prisma.supplierPayment.create({ data: {
			supplier_id: e.supplier_id,
			purchase_id: e.purchase_id ?? null,
			amount: P(e.amount),
			note: e.note ?? null,
			created_by: e.created_by ?? null
		} }));
	}
	async applyPaymentToPurchase(e, t) {
		let n = await this.prisma.purchase.findUnique({
			where: { id: e },
			select: {
				total_amount: !0,
				paid_amount: !0
			}
		});
		if (!n) return !1;
		let r = n.total_amount - (n.paid_amount ?? 0n), i = P(t), a = i > r ? n.total_amount : (n.paid_amount ?? 0n) + i, o = a >= n.total_amount;
		return await this.prisma.purchase.update({
			where: { id: e },
			data: {
				paid_amount: a,
				payment_status: o ? "PAID" : "UNPAID"
			}
		}), o;
	}
	async getTotalPaid() {
		return F((await this.prisma.supplierPayment.aggregate({ _sum: { amount: !0 } }))._sum.amount ?? 0n);
	}
	async getPayments(e, t = 50) {
		return I(await this.prisma.supplierPayment.findMany({
			where: { supplier_id: e },
			include: { purchase: { select: {
				id: !0,
				total_amount: !0
			} } },
			orderBy: { created_at: "desc" },
			take: t
		}));
	}
	async getPaymentsByPurchase(e) {
		return I(await this.prisma.supplierPayment.findMany({
			where: { purchase_id: e },
			orderBy: { created_at: "asc" }
		}));
	}
	async getPaymentsByIds(e) {
		return e.length === 0 ? [] : I(await this.prisma.supplierPayment.findMany({
			where: { id: { in: e } },
			include: {
				purchase: { select: {
					id: !0,
					created_at: !0
				} },
				supplier: { select: {
					name: !0,
					ruc: !0
				} }
			},
			orderBy: { created_at: "asc" }
		}));
	}
}, xe = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async findAll(e, t) {
		let n = {};
		return e && (n.supplier_id = e), t && (n.status = t), I(await this.prisma.purchase.findMany({
			where: n,
			include: {
				supplier: { select: {
					id: !0,
					name: !0,
					ruc: !0
				} },
				items: { include: { product: { select: {
					id: !0,
					name: !0,
					sku: !0
				} } } }
			},
			orderBy: { created_at: "desc" }
		}));
	}
	async findById(e) {
		return I(await this.prisma.purchase.findUnique({
			where: { id: e },
			include: {
				supplier: !0,
				items: { include: { product: !0 } }
			}
		}));
	}
	async create(e) {
		let t = e.items.reduce((e, t) => e + P(t.unit_cost) * BigInt(t.quantity), 0n);
		return I(await this.prisma.purchase.create({
			data: {
				supplier_id: e.supplier_id,
				total_amount: t,
				status: "PENDING",
				payment_status: e.payment_status || "UNPAID",
				items: { create: e.items.map((e) => ({
					product_id: e.product_id,
					quantity: e.quantity,
					unit_cost: P(e.unit_cost)
				})) }
			},
			include: {
				supplier: !0,
				items: { include: { product: !0 } }
			}
		}));
	}
	async createReceivedWithoutStock(e) {
		let t = e.items.reduce((e, t) => e + P(t.unit_cost) * BigInt(t.quantity), 0n);
		return I(await this.prisma.purchase.create({
			data: {
				supplier_id: e.supplier_id,
				total_amount: t,
				paid_amount: 0n,
				status: "RECEIVED",
				payment_status: "UNPAID",
				items: { create: e.items.map((e) => ({
					product_id: e.product_id,
					quantity: e.quantity,
					unit_cost: P(e.unit_cost)
				})) }
			},
			include: {
				supplier: !0,
				items: { include: { product: !0 } }
			}
		}));
	}
	async receive(e) {
		let t = await this.prisma.purchase.findUnique({
			where: { id: e },
			include: { items: { include: { product: !0 } } }
		});
		if (!t) throw Error("Compra no encontrada");
		if (t.status === "RECEIVED") throw Error("Esta compra ya fue recibida");
		if (t.status === "CANCELLED") throw Error("No se puede recibir una compra cancelada");
		await this.prisma.$transaction(async (n) => {
			for (let e of t.items) await n.product.update({
				where: { id: e.product_id },
				data: {
					stock: { increment: e.quantity },
					price_purchase: e.unit_cost
				}
			}), await n.inventoryMovement.create({ data: {
				product_id: e.product_id,
				type: "ENTRADA",
				quantity: e.quantity,
				reason: "COMPRA"
			} });
			await n.purchase.update({
				where: { id: e },
				data: { status: "RECEIVED" }
			});
		});
	}
	async cancel(e) {
		let t = await this.prisma.purchase.findUnique({ where: { id: e } });
		if (!t) throw Error("Compra no encontrada");
		if (t.status === "RECEIVED") throw Error("No se puede cancelar una compra ya recibida");
		if (t.status === "CANCELLED") throw Error("Esta compra ya está cancelada");
		await this.prisma.purchase.update({
			where: { id: e },
			data: { status: "CANCELLED" }
		});
	}
	async updatePaymentStatus(e, t) {
		await this.prisma.purchase.update({
			where: { id: e },
			data: { payment_status: t }
		});
	}
}, Se = d.object({
	sku: d.string().min(1, "El SKU es obligatorio."),
	name: d.string().min(1, "El nombre es obligatorio."),
	description: d.string().optional(),
	category_id: d.coerce.number().int().positive().optional().nullable(),
	supplier_id: d.coerce.number().int().positive().optional().nullable(),
	price_purchase: d.coerce.number().min(0, "El precio de compra no puede ser negativo."),
	price_sale: d.coerce.number().min(0, "El precio de venta no puede ser negativo."),
	stock: d.coerce.number().int().optional(),
	min_stock: d.coerce.number().int().min(0).optional().default(10)
}), Ce = d.object({
	product_id: d.coerce.number().int().positive("El ID del producto es obligatorio."),
	quantity: d.coerce.number().int().positive("La cantidad debe ser mayor a 0."),
	unit_price: d.coerce.number().finite().min(0, "El precio unitario no puede ser negativo."),
	discount_id: d.coerce.number().int().positive().optional()
}), we = d.object({
	cash_register_id: d.coerce.number().int().positive("El ID de la caja es obligatorio."),
	client_id: d.coerce.number().int().positive().optional(),
	client_dni: d.string().optional().nullable(),
	client_name: d.string().optional().nullable(),
	payment_method: d.enum(["CASH", "CARD"]).default("CASH"),
	subtotal: d.coerce.number().finite().min(0).optional(),
	discount_total: d.coerce.number().finite().min(0).optional(),
	tax_amount: d.coerce.number().finite().min(0).optional(),
	total: d.coerce.number().finite().min(0).optional(),
	exchange_rate: d.coerce.number().finite().min(0).optional(),
	items: d.array(Ce).min(1, "La venta debe tener al menos un producto.")
}), Te = d.object({
	taxRate: d.number().finite().min(0).max(1),
	taxType: d.enum([
		"none",
		"iva",
		"igv"
	]),
	taxIncluded: d.boolean()
});
d.object({ opening_amount: d.coerce.number().min(0, "El monto de apertura no puede ser negativo.") }), d.object({
	register_id: d.coerce.number().int().positive("El ID de la caja es obligatorio."),
	closing_amount: d.coerce.number().min(0, "El monto de cierre no puede ser negativo.")
});
var Ee = d.object({
	dni: d.string().min(1, "El DNI/Documento es obligatorio."),
	name: d.string().min(1, "El nombre es obligatorio."),
	phone: d.string().optional().nullable(),
	code: d.string().min(1, "El código de cliente es obligatorio."),
	tax_id: d.string().optional().nullable()
}), De = d.object({ name: d.string().min(1, "El nombre de la categoría es obligatorio.").max(255) });
d.object({
	product_id: d.coerce.number().int().positive("El ID del producto es obligatorio."),
	type: d.enum(["ENTRADA", "SALIDA"], { errorMap: () => ({ message: "El tipo debe ser ENTRADA o SALIDA." }) }),
	quantity: d.coerce.number().int().positive("La cantidad debe ser mayor a 0.")
});
var Oe = d.object({
	name: d.string().min(1, "El nombre del proveedor es obligatorio."),
	ruc: d.string().optional().nullable(),
	phone: d.string().optional().nullable(),
	email: d.string().email("Email inválido").optional().nullable().or(d.literal("")),
	address: d.string().optional().nullable()
});
d.object({
	name: d.string().min(1, "El nombre del proveedor es obligatorio.").optional(),
	ruc: d.string().optional().nullable(),
	phone: d.string().optional().nullable(),
	email: d.string().email("Email inválido").optional().nullable().or(d.literal("")),
	address: d.string().optional().nullable()
});
var ke = d.object({
	product_id: d.coerce.number().int().positive("El ID del producto es obligatorio."),
	quantity: d.coerce.number().int().positive("La cantidad debe ser mayor a 0."),
	unit_cost: d.coerce.number().min(0, "El costo unitario no puede ser negativo.")
}), Ae = d.object({
	supplier_id: d.coerce.number().int().positive("El ID del proveedor es obligatorio."),
	items: d.array(ke).min(1, "La orden debe tener al menos un producto."),
	payment_status: d.enum([
		"UNPAID",
		"PAID",
		"CANCELED"
	]).optional().default("UNPAID")
}), je = d.object({
	username: d.string().min(1, "El nombre de usuario es obligatorio.").max(50),
	password: d.string().min(8, "La contraseña debe tener al menos 8 caracteres, una mayúscula, un número y un carácter especial").regex(/[A-Z]/, "Debe contener al menos una mayúscula").regex(/[a-z]/, "Debe contener al menos una minúscula").regex(/[0-9]/, "Debe contener al menos un número").regex(/[!@#$%^&*()_\-+=<>?/{}~|]/, "Debe contener al menos un carácter especial"),
	role: d.enum(["ADMIN", "VENDEDOR"], { errorMap: () => ({ message: "El rol debe ser ADMIN o VENDEDOR." }) }),
	question: d.string().optional(),
	answer: d.string().optional()
});
d.object({
	username: d.string().min(1, "El nombre de usuario es obligatorio.").max(50).optional(),
	role: d.enum(["ADMIN", "VENDEDOR"]).optional()
});
var Me = d.object({
	name: d.string().min(1, "El nombre del descuento es obligatorio."),
	type: d.enum(["PERCENTAGE", "FIXED_AMOUNT"], { errorMap: () => ({ message: "El tipo debe ser PERCENTAGE o FIXED_AMOUNT." }) }),
	value: d.coerce.number().min(0, "El valor no puede ser negativo."),
	is_active: d.boolean().optional(),
	applicable_to: d.enum([
		"ALL",
		"CATEGORY",
		"SPECIFIC"
	]).optional(),
	category_id: d.coerce.number().int().positive().optional().nullable(),
	product_ids: d.array(d.coerce.number().int().positive()).optional(),
	min_purchase_amount: d.coerce.number().min(0).optional().nullable(),
	expires_at: d.coerce.date().optional().nullable()
}), Ne = d.record(d.enum([
	"business_name",
	"business_phone",
	"business_address",
	"business_tax_id",
	"ticket_footer",
	"business_logo",
	"exchange_rate_usd_ves",
	"tax_rate",
	"tax_type",
	"tax_included"
]), d.string().catch("")).refine((e) => Object.keys(e).length > 0, { message: "Debe enviar al menos una configuración." }), Pe = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async getAll() {
		return (await this.prisma.setting.findMany()).reduce((e, t) => (e[t.key] = t.value, e), {});
	}
	async get(e, t = "") {
		let n = await this.prisma.setting.findUnique({ where: { key: e } });
		return n ? n.value : t;
	}
	async upsert(e, t) {
		await this.prisma.setting.upsert({
			where: { key: e },
			update: { value: t },
			create: {
				key: e,
				value: t
			}
		});
	}
	async upsertMany(e) {
		let t = Object.entries(e).map(([e, t]) => this.prisma.setting.upsert({
			where: { key: e },
			update: { value: t },
			create: {
				key: e,
				value: t
			}
		}));
		await Promise.all(t);
	}
	async getTaxSettings() {
		let e = await this.get("tax_rate", "0"), t = await this.get("tax_type", "none"), n = await this.get("tax_included", "false");
		return Te.parse({
			taxRate: e.trim() ? Number(e) : NaN,
			taxType: t,
			taxIncluded: n === "true" ? !0 : n === "false" ? !1 : void 0
		});
	}
	async updateTaxSettings(e, t, n) {
		await this.upsertMany({
			tax_rate: e.toString(),
			tax_type: t,
			tax_included: n.toString()
		});
	}
}, Fe = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async findAll() {
		return this.prisma.user.findMany({
			select: {
				id: !0,
				username: !0,
				role: !0,
				created_at: !0,
				updated_at: !0
			},
			orderBy: { created_at: "desc" }
		});
	}
	async findById(e) {
		return this.prisma.user.findUnique({
			where: { id: e },
			select: {
				id: !0,
				username: !0,
				role: !0,
				created_at: !0,
				updated_at: !0
			}
		});
	}
	async findByIdWithPassword(e) {
		return this.prisma.user.findUnique({ where: { id: e } });
	}
	async findByUsername(e) {
		return this.prisma.user.findUnique({ where: { username: e } });
	}
	async create(e) {
		return this.prisma.user.create({
			data: e,
			select: {
				id: !0,
				username: !0,
				role: !0,
				created_at: !0,
				updated_at: !0
			}
		});
	}
	async createInitial(e) {
		return await this.prisma.$executeRaw`
      INSERT INTO "users" (
        "username", "password_hash", "role", "security_question", "security_answer_hash", "created_at", "updated_at"
      )
      SELECT
        ${e.username}, ${e.password_hash}, ${e.role}, ${e.security_question ?? null}, ${e.security_answer_hash ?? null},
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
      WHERE NOT EXISTS (SELECT 1 FROM "users")
    ` === 0 ? null : this.prisma.user.findUnique({
			where: { username: e.username },
			select: {
				id: !0,
				username: !0,
				role: !0,
				created_at: !0,
				updated_at: !0
			}
		});
	}
	async update(e, t) {
		return this.prisma.user.update({
			where: { id: e },
			data: t,
			select: {
				id: !0,
				username: !0,
				role: !0,
				created_at: !0,
				updated_at: !0
			}
		});
	}
	async delete(e) {
		await this.prisma.user.delete({ where: { id: e } });
	}
	async exists(e, t) {
		let n = { username: e };
		return t && (n.id = { not: t }), !!await this.prisma.user.findFirst({
			where: n,
			select: { id: !0 }
		});
	}
	async updateByUsername(e, t) {
		return this.prisma.user.update({
			where: { username: e },
			data: t,
			select: {
				id: !0,
				username: !0,
				role: !0,
				security_question: !0,
				created_at: !0,
				updated_at: !0
			}
		});
	}
	async count() {
		return this.prisma.user.count();
	}
}, Ie = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async findAll(e) {
		let t = e ? { name: { contains: e } } : {};
		return this.prisma.category.findMany({
			where: t,
			select: {
				id: !0,
				name: !0,
				created_at: !0,
				updated_at: !0
			},
			orderBy: { name: "asc" }
		});
	}
	async findById(e) {
		return await this.prisma.category.findUnique({
			where: { id: e },
			include: { products: { select: {
				id: !0,
				name: !0,
				sku: !0,
				stock: !0
			} } }
		});
	}
	async findByName(e) {
		return this.prisma.category.findFirst({ where: { name: e } });
	}
	async create(e) {
		return this.prisma.category.create({ data: e });
	}
	async update(e, t) {
		return this.prisma.category.update({
			where: { id: e },
			data: t
		});
	}
	async delete(e) {
		await this.prisma.category.delete({ where: { id: e } });
	}
	async getProductCount(e) {
		return this.prisma.product.count({ where: { category_id: e } });
	}
}, Le = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async create(e) {
		try {
			let t = e.userId;
			if (t) {
				if (!await this.prisma.user.findUnique({
					where: { id: t },
					select: { id: !0 }
				})) {
					let n = await this.getDefaultAdminUserId();
					if (!n) {
						console.warn(`User ${e.userId} not found and no admin available, skipping audit log`);
						return;
					}
					t = n;
				}
			} else {
				let e = await this.getDefaultAdminUserId();
				if (!e) {
					console.warn("No userId provided and no admin user found, skipping audit log");
					return;
				}
				t = e;
			}
			await this.prisma.auditLog.create({ data: {
				user_id: t,
				action: e.action,
				entity: e.entity,
				entity_id: e.entity_id
			} });
		} catch (e) {
			console.warn("Failed to create audit log:", e);
		}
	}
	async getDefaultAdminUserId() {
		try {
			return (await this.prisma.user.findFirst({
				where: { role: "ADMIN" },
				select: { id: !0 },
				orderBy: { id: "asc" }
			}))?.id ?? null;
		} catch {
			return null;
		}
	}
}, Re = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async getStats(e, t) {
		let n = {};
		Object.assign(n, L("created_at", e, t));
		let r = Object.keys(n).length === 0 ? { created_at: { gte: new Date((/* @__PURE__ */ new Date()).setHours(0, 0, 0, 0)) } } : n, i = await this.prisma.sale.aggregate({
			where: r,
			_sum: { total: !0 }
		}), a = await this.prisma.sale.count({ where: r }), o = F((await this.prisma.sale.findMany({
			where: r,
			select: {
				id: !0,
				total: !0,
				items: { select: {
					quantity: !0,
					unit_price: !0,
					purchase_price: !0
				} }
			}
		})).reduce((e, t) => e + t.items.reduce((e, t) => e + BigInt(t.quantity) * (t.unit_price - t.purchase_price), 0n), 0n)), s = F(i._sum.total ?? 0n);
		return {
			todayRevenue: s,
			todayProfit: o,
			todaySalesCount: a,
			totalRevenue: s,
			totalProfit: o,
			totalSales: a,
			activeProducts: await this.prisma.product.count({ where: { stock: { gt: 0 } } }),
			totalClients: await this.prisma.client.count(),
			lowStockProducts: await this.prisma.product.count({ where: { stock: { lt: this.prisma.product.fields.min_stock } } }),
			averageSale: a > 0 ? N.fromSignedCents(i._sum.total ?? 0n).multiply(1 / a).toNumber() : 0
		};
	}
	async getWeeklySales(e = 7) {
		let t = /* @__PURE__ */ new Date();
		t.setDate(t.getDate() - e);
		let n = (await this.prisma.sale.findMany({
			where: { created_at: { gte: t } },
			select: {
				total: !0,
				created_at: !0
			},
			orderBy: { created_at: "asc" }
		})).reduce((e, t) => {
			let n = t.created_at.toISOString().split("T")[0];
			return e[n] || (e[n] = {
				date: n,
				totalCents: 0n,
				count: 0
			}), e[n].totalCents += t.total, e[n].count += 1, e;
		}, {});
		return Object.values(n).map(({ date: e, totalCents: t, count: n }) => ({
			date: e,
			total: F(t),
			count: n
		}));
	}
	async getLowStockProducts(e = 10) {
		return (await this.prisma.$queryRaw`
      SELECT p.id, p.sku, p.name, p.stock, p.min_stock, c.name as category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.stock <= COALESCE(p.min_stock, 5) OR p.stock = 0
      ORDER BY p.stock ASC
      LIMIT ${e}
    ` || []).map((e) => ({
			id: e.id,
			sku: e.sku,
			name: e.name,
			stock: e.stock,
			min_stock: e.min_stock,
			category: e.category_name ? { name: e.category_name } : null
		}));
	}
	async getSalesByPaymentMethod(e, t) {
		let n = {};
		return Object.assign(n, L("created_at", e, t)), (await this.prisma.sale.groupBy({
			by: ["payment_method"],
			where: n,
			_count: { id: !0 },
			_sum: { total: !0 },
			_avg: { total: !0 }
		})).map((e) => ({
			...e,
			payment_method: e.payment_method ?? "UNKNOWN",
			_sum: { total: e._sum.total === null ? null : F(e._sum.total) },
			_avg: { total: e._avg.total === null ? null : Number(e._avg.total) / 100 }
		}));
	}
	async getTopProducts(e = 10, t, n) {
		let r = {};
		Object.assign(r, L("created_at", t, n));
		let i = await this.prisma.saleItem.groupBy({
			by: ["product_id"],
			where: r,
			_sum: { quantity: !0 },
			_avg: { unit_price: !0 },
			_count: { id: !0 },
			orderBy: { _sum: { quantity: "desc" } },
			take: e
		}), a = i.map((e) => e.product_id), o = await this.prisma.product.findMany({
			where: { id: { in: a } },
			include: { category: !0 }
		});
		return i.map((e) => {
			let t = o.find((t) => t.id === e.product_id);
			return {
				product_id: e.product_id,
				product_name: t?.name || "Unknown",
				product_sku: t?.sku || "Unknown",
				category: t?.category?.name || "Sin categoría",
				total_quantity: e._sum.quantity || 0,
				avg_price: e._avg.unit_price === null ? 0 : Number(e._avg.unit_price) / 100,
				times_sold: e._count.id
			};
		});
	}
	async getTopClients(e = 10, t, n) {
		let r = {};
		Object.assign(r, L("created_at", t, n));
		let i = await this.prisma.sale.groupBy({
			by: ["client_id"],
			where: r,
			_count: { id: !0 },
			_sum: { total: !0 },
			_avg: { total: !0 },
			orderBy: { _sum: { total: "desc" } },
			take: e
		}), a = i.map((e) => e.client_id).filter((e) => e !== null), o = await this.prisma.client.findMany({ where: { id: { in: a } } });
		return i.map((e) => {
			let t = o.find((t) => t.id === e.client_id);
			return {
				client_id: e.client_id,
				client_name: t?.name || "Cliente Desconocido",
				client_dni: t?.dni || "N/A",
				total_purchases: e._count.id,
				total_spent: e._sum.total === null ? 0 : F(e._sum.total),
				avg_purchase: e._avg.total === null ? 0 : Number(e._avg.total) / 100
			};
		});
	}
	async getSalesByHour(e, t) {
		let n = {};
		Object.assign(n, L("created_at", e, t));
		let r = await this.prisma.sale.findMany({
			where: n,
			select: {
				total: !0,
				created_at: !0
			}
		}), i = Array.from({ length: 24 }, (e, t) => ({
			hour: t,
			totalCents: 0n,
			count: 0
		}));
		return r.forEach((e) => {
			let t = e.created_at.getHours();
			i[t].totalCents += e.total, i[t].count += 1;
		}), i.map(({ hour: e, totalCents: t, count: n }) => ({
			hour: e,
			total: F(t),
			count: n
		}));
	}
	async getCashRegisterSummary(e, t) {
		let n = {};
		Object.assign(n, L("opened_at", e, t));
		let r = await this.prisma.cashRegister.findMany({
			where: n,
			select: {
				id: !0,
				opened_at: !0,
				opening_amount: !0,
				total_sales: !0
			},
			orderBy: { opened_at: "desc" }
		}), i = {
			totalRegisters: r.length,
			totalOpening: F(r.reduce((e, t) => e + t.opening_amount, 0n)),
			totalSales: F(r.reduce((e, t) => e + t.total_sales, 0n))
		};
		return {
			registers: I(r),
			summary: i
		};
	}
	async getInventoryMetrics() {
		let e = await this.prisma.product.count(), t = await this.prisma.product.count({ where: { stock: { gt: 0 } } }), n = await this.prisma.product.count({ where: { stock: { equals: 0 } } }), r = await this.prisma.product.count({ where: { stock: { lt: this.prisma.product.fields.min_stock } } }), i = await this.prisma.product.aggregate({
			_sum: { price_purchase: !0 },
			where: { stock: { gt: 0 } }
		}), a = await this.prisma.product.aggregate({
			_sum: { price_sale: !0 },
			where: { stock: { gt: 0 } }
		}), o = await this.prisma.inventoryMovement.findMany({
			take: 10,
			orderBy: { created_at: "desc" },
			include: { product: { select: {
				name: !0,
				sku: !0
			} } }
		});
		return {
			totalProducts: e,
			productsWithStock: t,
			productsWithoutStock: n,
			lowStockProducts: r,
			totalPurchaseValue: F(i._sum.price_purchase ?? 0n),
			totalSaleValue: F(a._sum.price_sale ?? 0n),
			potentialProfit: F((a._sum.price_sale ?? 0n) - (i._sum.price_purchase ?? 0n)),
			recentMovements: o
		};
	}
}, ze = class {
	prisma;
	constructor(e) {
		this.prisma = e;
	}
	async findAll(e) {
		let t = {};
		return e && (t.is_active = !0), I(await this.prisma.discount.findMany({
			where: t,
			include: { category: { select: {
				id: !0,
				name: !0
			} } },
			orderBy: { created_at: "desc" }
		}));
	}
	async findById(e) {
		return I(await this.prisma.discount.findUnique({
			where: { id: e },
			include: {
				category: { select: {
					id: !0,
					name: !0
				} },
				products: { include: { product: { select: {
					id: !0,
					name: !0,
					sku: !0
				} } } }
			}
		}));
	}
	async findApplicableToProduct(e, t) {
		let n = await this.prisma.product.findUnique({
			where: { id: e },
			select: { category_id: !0 }
		});
		if (!n) return [];
		let r = await this.prisma.discount.findMany({ where: {
			is_active: !0,
			OR: [
				{ applicable_to: "ALL" },
				{
					applicable_to: "CATEGORY",
					category_id: n.category_id
				},
				{
					applicable_to: "SPECIFIC",
					products: { some: { product_id: e } }
				}
			],
			AND: [{ OR: [{ expires_at: null }, { expires_at: { gt: /* @__PURE__ */ new Date() } }] }]
		} });
		if (t !== void 0) {
			let e = P(t);
			return r.filter((t) => t.min_purchase_amount === null || (typeof t.min_purchase_amount == "bigint" ? t.min_purchase_amount : P(t.min_purchase_amount)) <= e).map((e) => I(e));
		}
		return I(r);
	}
	async create(e) {
		let { product_ids: t, ...n } = e;
		return this.prisma.$transaction(async (e) => {
			let r = await e.discount.create({ data: {
				name: n.name,
				type: n.type,
				value: n.type === "PERCENTAGE" ? de(n.value) : P(n.value),
				is_active: n.is_active ?? !0,
				applicable_to: n.applicable_to ?? "ALL",
				category_id: n.category_id ?? null,
				min_purchase_amount: n.min_purchase_amount == null ? null : P(n.min_purchase_amount),
				expires_at: n.expires_at ?? null
			} });
			return t && t.length > 0 && await e.productDiscount.createMany({ data: t.map((e) => ({
				product_id: e,
				discount_id: r.id
			})) }), I(r);
		});
	}
	async update(e, t) {
		let { product_ids: n, ...r } = t;
		return this.prisma.$transaction(async (t) => {
			let i = await t.discount.findUnique({
				where: { id: e },
				select: { type: !0 }
			});
			if (!i) throw Error("Descuento no encontrado");
			let a = r.type ?? i.type, o = await t.discount.update({
				where: { id: e },
				data: {
					...r,
					value: r.value === void 0 ? void 0 : a === "PERCENTAGE" ? de(r.value) : P(r.value),
					category_id: r.category_id ?? null,
					min_purchase_amount: r.min_purchase_amount == null ? null : P(r.min_purchase_amount)
				}
			});
			return n !== void 0 && (await t.productDiscount.deleteMany({ where: { discount_id: e } }), n.length > 0 && await t.productDiscount.createMany({ data: n.map((t) => ({
				product_id: t,
				discount_id: e
			})) })), I(o);
		});
	}
	async delete(e) {
		await this.prisma.discount.delete({ where: { id: e } });
	}
	async addProducts(e, t) {
		await this.prisma.productDiscount.createMany({ data: t.map((t) => ({
			product_id: t,
			discount_id: e
		})) });
	}
	async removeProducts(e, t) {
		await this.prisma.productDiscount.deleteMany({ where: {
			discount_id: e,
			product_id: { in: t }
		} });
	}
};
//#endregion
//#region src/backend/utils/pathValidation.ts
function Be(e, t) {
	let n = a.resolve(e), r = a.resolve(t);
	return r === n || r.startsWith(n + a.sep);
}
function Ve(e, t, n) {
	if (!Be(e, t)) throw Error(`${n || "Ruta"} no válida: debe estar dentro del directorio permitido`);
}
//#endregion
//#region src/infrastructure/backup/ElectronBackupService.ts
var He = p(f), Ue = class {
	getDbPath() {
		if (!t.isPackaged) return a.resolve(process.cwd(), "prisma", "dev.sqlite3");
		let e = t.getPath("userData");
		return a.join(e, "dev.sqlite3");
	}
	getBackupDir() {
		let e = !t.isPackaged, n;
		n = e ? process.cwd() : t.getPath("userData");
		let r = a.join(n, "backups");
		return o.existsSync(r) || o.mkdirSync(r, { recursive: !0 }), r;
	}
	async createBackup(e) {
		try {
			let t = this.getDbPath();
			if (!o.existsSync(t)) return {
				success: !1,
				message: "Database file not found"
			};
			let n = this.getBackupDir(), r = `backup-${(/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-").split("T")[0]}${e ? `-${e}` : ""}.sqlite.gz`, i = a.join(n, r);
			return await He(o.createReadStream(t), h(), o.createWriteStream(i)), {
				success: !0,
				path: r
			};
		} catch (e) {
			return D.error({ err: e }, "Error creating backup"), {
				success: !1,
				message: "Error al crear respaldo"
			};
		}
	}
	async listBackups() {
		try {
			let e = this.getBackupDir();
			return o.existsSync(e) ? o.readdirSync(e).filter((e) => e.endsWith(".sqlite.gz")).map((t) => {
				let n = a.join(e, t), r = o.statSync(n);
				return {
					filename: t,
					path: t,
					size: r.size,
					created: r.mtime
				};
			}).sort((e, t) => t.created.getTime() - e.created.getTime()) : [];
		} catch (e) {
			return D.error({ err: e }, "Error listing backups"), [];
		}
	}
	async restoreBackup(e) {
		try {
			let t = this.getBackupDir();
			if (a.isAbsolute(e)) return {
				success: !1,
				message: "Ruta absoluta no permitida. Use solo el nombre del archivo."
			};
			let n = a.join(t, e);
			if (Ve(t, n, "Archivo de backup"), !o.existsSync(n)) return {
				success: !1,
				message: "Archivo de backup no encontrado"
			};
			let r = this.getDbPath();
			return await this.createBackup("before-restore"), await He(o.createReadStream(n), m(), o.createWriteStream(r)), {
				success: !0,
				message: "Backup restaurado correctamente. Reinicia la aplicación."
			};
		} catch (e) {
			return D.error({ err: e }, "Error restoring backup"), {
				success: !1,
				message: "Error al restaurar respaldo"
			};
		}
	}
	async deleteBackup(e) {
		try {
			let t = this.getBackupDir();
			if (a.isAbsolute(e)) return {
				success: !1,
				message: "Ruta absoluta no permitida. Use solo el nombre del archivo."
			};
			let n = a.join(t, e);
			return Ve(t, n, "Archivo de backup"), o.existsSync(n) ? (o.unlinkSync(n), { success: !0 }) : {
				success: !1,
				message: "Archivo de backup no encontrado"
			};
		} catch (e) {
			return D.error({ err: e }, "Error deleting backup"), {
				success: !1,
				message: "Error al eliminar respaldo"
			};
		}
	}
	async createScheduledBackup() {
		let e = await this.listBackups(), t = /* @__PURE__ */ new Date(), n = new Date(t.getFullYear(), t.getMonth(), t.getDate());
		e.find((e) => {
			let t = new Date(e.created);
			return new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() === n.getTime();
		}) || (await this.createBackup("auto"), D.info("Automatic backup created"));
	}
	async cleanupOldBackups(e = 10) {
		try {
			let t = this.getBackupDir(), n = await this.listBackups();
			if (n.length > e) {
				let r = n.slice(e);
				for (let e of r) {
					let n = a.join(t, e.path);
					o.unlinkSync(n);
				}
				D.info(`Cleaned up ${r.length} old backups`);
			}
		} catch (e) {
			D.error({ err: e }, "Error cleaning up backups");
		}
	}
}, We = class {
	async generateSalesReport(e, t, n = "Reporte de Ventas", r = !0) {
		let i = new g({
			unit: "mm",
			format: "a4"
		});
		i.setFontSize(16), i.text(n, 14, 20), i.setFontSize(10), i.text(`Generado: ${(/* @__PURE__ */ new Date()).toLocaleDateString("es-PE")}`, 14, 28);
		let a = 34;
		if (r && e.length > 0) {
			let t = [[
				"Fecha",
				"# Factura",
				"Cliente",
				"Producto",
				"Cant",
				"P.Unit",
				"Total",
				"Pago"
			]], n = [];
			e.forEach((e) => {
				e.items.length === 0 ? n.push([
					e.date,
					String(e.invoiceNumber),
					e.client,
					"-",
					"0",
					"$0.00",
					`$${e.total.toFixed(2)}`,
					e.paymentMethod
				]) : e.items.forEach((t, r) => {
					n.push([
						r === 0 ? e.date : "",
						r === 0 ? String(e.invoiceNumber) : "",
						r === 0 ? e.client : "",
						t.productName,
						String(t.quantity),
						`$${t.unitPrice.toFixed(2)}`,
						`$${t.totalPrice.toFixed(2)}`,
						r === 0 ? e.paymentMethod : ""
					]);
				});
			}), _(i, {
				head: t,
				body: n,
				startY: 34,
				styles: { fontSize: 7 },
				headStyles: { fillColor: [
					41,
					128,
					185
				] },
				tableWidth: "auto",
				didParseCell: (e) => {
					e.section === "body" && e.column.index === 7 && e.cell.raw === "" && (e.cell.styles.textColor = [
						255,
						255,
						255
					]);
				}
			}), a = i.lastAutoTable.finalY + 10;
		}
		return i.setFontSize(10), i.text(`Total Ventas: ${t.totalSales}`, 14, a), i.text(`Ingreso Total: $ ${t.totalRevenue.toFixed(2)}`, 14, a + 6), i.text(`Promedio: $ ${t.averageSale.toFixed(2)}`, 14, a + 12), (t.cashSales !== void 0 || t.cardSales !== void 0) && (i.text(`Efectivo: ${t.cashSales ?? 0} ventas  |  $ ${(t.cashRevenue ?? 0).toFixed(2)}`, 14, a + 18), i.text(`Tarjeta: ${t.cardSales ?? 0} ventas  |  $ ${(t.cardRevenue ?? 0).toFixed(2)}`, 14, a + 24)), new Uint8Array(i.output("arraybuffer"));
	}
	async generateInventoryReport(e, t, n = "Reporte de Inventario") {
		let r = new g({
			unit: "mm",
			format: "a4"
		});
		r.setFontSize(16), r.text(n, 14, 20), r.setFontSize(10), r.text(`Generado: ${(/* @__PURE__ */ new Date()).toLocaleDateString("es-PE")}`, 14, 28), _(r, {
			head: [[
				"SKU",
				"Producto",
				"Categoría",
				"Stock",
				"Stock Min",
				"P. Compra",
				"P. Venta",
				"Estado"
			]],
			body: e.map((e) => [
				e.sku,
				e.name,
				e.category,
				String(e.stock),
				e.minStock === null ? "-" : String(e.minStock),
				`$ ${e.purchasePrice.toFixed(2)}`,
				`$ ${e.salePrice.toFixed(2)}`,
				e.status === "ok" ? "OK" : e.status === "low" ? "Stock Bajo" : "Sin Stock"
			]),
			startY: 34,
			styles: { fontSize: 7 },
			headStyles: { fillColor: [
				39,
				174,
				96
			] },
			tableWidth: "auto",
			didParseCell: (e) => {
				if (e.section === "body" && e.column.index === 7) {
					let t = e.cell.raw;
					t === "Sin Stock" ? e.cell.styles.textColor = [
						255,
						0,
						0
					] : t === "Stock Bajo" ? e.cell.styles.textColor = [
						255,
						165,
						0
					] : e.cell.styles.textColor = [
						0,
						128,
						0
					];
				}
			}
		});
		let i = r.lastAutoTable.finalY + 10 || 50;
		return r.setFontSize(10), r.text(`Total Productos: ${t.totalProducts}`, 14, i), r.text(`Con Stock: ${t.productsWithStock}  |  Sin Stock: ${t.productsWithoutStock}  |  Stock Bajo: ${t.lowStockProducts}`, 14, i + 6), r.text(`Valor Compra: $ ${t.totalPurchaseValue.toFixed(2)}  |  Valor Venta: $ ${t.totalSaleValue.toFixed(2)}`, 14, i + 12), r.text(`Ganancia Potencial: $ ${t.potentialProfit.toFixed(2)}`, 14, i + 18), new Uint8Array(r.output("arraybuffer"));
	}
	async generateSaleReceipt(e) {
		let t = new g({
			unit: "mm",
			format: [80, 120 + e.items.length * 6]
		}), n = 10;
		if (e.logoBase64) try {
			t.addImage(e.logoBase64, "PNG", 30, n, 20, 20), n += 22;
		} catch {}
		return t.setFontSize(10), t.text(e.businessName, 40, n, { align: "center" }), n += 5, t.setFontSize(7), e.businessAddress && (t.text(e.businessAddress, 40, n, { align: "center" }), n += 4), e.businessPhone && (t.text(`Tel: ${e.businessPhone}`, 40, n, { align: "center" }), n += 4), e.businessTaxId && (t.text(`RUC: ${e.businessTaxId}`, 40, n, { align: "center" }), n += 4), n += 3, t.setFontSize(8), t.text("=".repeat(32), 5, n), n += 4, t.text(`Ticket: #${e.saleId}`, 5, n), n += 4, t.text(`Fecha: ${e.createdAt.toLocaleString("es-PE")}`, 5, n), n += 4, t.text(`Cliente: ${e.clientName}`, 5, n), n += 4, e.clientDni && (t.text(`DNI: ${e.clientDni}`, 5, n), n += 4), e.clientTaxId && (t.text(`RUC: ${e.clientTaxId}`, 5, n), n += 4), t.text(`Pago: ${e.paymentMethod === "CASH" ? "EFECTIVO" : "TARJETA"}`, 5, n), n += 4, t.text("-".repeat(32), 5, n), n += 5, e.items.forEach((e) => {
			t.text(`${e.quantity} x ${e.productName}`, 5, n), t.text(`$ ${e.totalPrice.toFixed(2)}`, 75, n, { align: "right" }), n += 5, e.discountName && e.discountAmount && e.discountAmount > 0 && (t.setFontSize(6), t.text(`  Desc. ${e.discountName}: -$${e.discountAmount.toFixed(2)}`, 8, n), n += 4, t.setFontSize(8));
		}), t.text("-".repeat(32), 5, n + 2), n += 6, t.setFontSize(8), t.text("Subtotal:", 5, n), t.text(`$ ${e.subtotal.toFixed(2)}`, 75, n, { align: "right" }), n += 5, e.discountTotal && e.discountTotal > 0 && (t.text("Descuento:", 5, n), t.text(`-$${e.discountTotal.toFixed(2)}`, 75, n, { align: "right" }), n += 5), e.taxAmount > 0 && (t.text(`${e.taxType.toUpperCase()} (${(e.taxRate * 100).toFixed(1)}%):`, 5, n), t.text(`$ ${e.taxAmount.toFixed(2)}`, 75, n, { align: "right" }), n += 5), t.setFontSize(10), t.text("TOTAL:", 5, n + 2), t.text(`$ ${e.total.toFixed(2)}`, 75, n + 2, { align: "right" }), n += 8, t.setFontSize(7), t.text(e.ticketFooter || "Gracias por su compra", 40, n, { align: "center" }), new Uint8Array(t.output("arraybuffer"));
	}
	async generatePurchaseInvoice(e) {
		let t = new g({
			unit: "mm",
			format: "a4"
		}), n = 20;
		t.setFontSize(16), t.text(e.businessName || "INVENTARIO-POS", 14, n), t.setFontSize(14), t.text(`FACTURA DE COMPRA #${e.purchaseId}`, 196, n, { align: "right" }), n += 6, t.setFontSize(9), t.setTextColor(90, 90, 90), e.businessAddress && (t.text(e.businessAddress, 14, n), n += 5), e.businessPhone && (t.text(`Tel: ${e.businessPhone}`, 14, n), n += 5), e.businessTaxId && (t.text(`RUC: ${e.businessTaxId}`, 14, n), n += 5), t.setTextColor(0, 0, 0);
		let r = {
			PENDING: "PENDIENTE",
			RECEIVED: "RECIBIDA",
			CANCELLED: "CANCELADA"
		}, i = [
			["Proveedor:", e.supplierName],
			["RUC:", e.supplierRuc || "-"],
			...e.supplierPhone ? [["Teléfono:", e.supplierPhone]] : [],
			...e.supplierEmail ? [["Email:", e.supplierEmail]] : []
		], a = [
			["Fecha de compra:", new Date(e.createdAt).toLocaleDateString("es-PE")],
			["Estado:", r[e.status] ?? e.status],
			["Generado:", (/* @__PURE__ */ new Date()).toLocaleDateString("es-PE")]
		];
		n += 2;
		let o = n + 5;
		t.setFontSize(9);
		for (let [e, n] of i) t.setFont("helvetica", "bold"), t.text(e, 14, o), t.setFont("helvetica", "normal"), t.text(n, 34, o), o += 5;
		let s = n + 5;
		for (let [e, n] of a) t.setFont("helvetica", "bold"), t.text(e, 120, s), t.setFont("helvetica", "normal"), t.text(n, 155, s), s += 5;
		n = Math.max(o, s) + 4, t.setDrawColor(180, 180, 180), t.line(14, n, 196, n), n += 8, _(t, {
			head: [[
				"Producto",
				"SKU",
				"Cantidad",
				"Costo Unit.",
				"Total"
			]],
			body: e.items.map((e) => [
				e.productName,
				e.sku || "-",
				String(e.quantity),
				`$ ${e.unitCost.toFixed(2)}`,
				`$ ${e.totalPrice.toFixed(2)}`
			]),
			startY: n,
			styles: { fontSize: 9 },
			headStyles: { fillColor: [
				41,
				128,
				185
			] },
			columnStyles: {
				3: { halign: "right" },
				4: { halign: "right" }
			}
		}), n = t.lastAutoTable.finalY + 10;
		let c = ((e) => Math.round(e * 100) / 100)(e.totalAmount - e.paidAmount), l = c <= 0 && e.status !== "CANCELLED", u = e.paidAmount > 0 && c > 0;
		return t.setFontSize(10), t.text("Total de la compra:", 120, n), t.text(`$ ${e.totalAmount.toFixed(2)}`, 196, n, { align: "right" }), n += 6, t.text("Pagado:", 120, n), t.text(`$ ${e.paidAmount.toFixed(2)}`, 196, n, { align: "right" }), n += 6, l ? (t.setTextColor(0, 128, 0), t.setFontSize(12), t.setFont("helvetica", "bold"), t.text("PAGADA EN SU TOTALIDAD", 120, n)) : (t.setTextColor(u ? 200 : 220, u ? 120 : 30, u ? 0 : 30), t.setFontSize(11), t.setFont("helvetica", "bold"), t.text(u ? "PAGO PARCIAL - Saldo:" : "POR PAGAR - Saldo total:", 120, n), t.text(`$ ${c.toFixed(2)}`, 196, n, { align: "right" })), t.setTextColor(0, 0, 0), t.setFont("helvetica", "normal"), n += 10, e.payments.length > 0 && (t.setFontSize(10), t.setFont("helvetica", "bold"), t.text("Historial de pagos:", 14, n), t.setFont("helvetica", "normal"), n += 4, _(t, {
			head: [[
				"#",
				"Fecha de pago",
				"Monto",
				"Nota"
			]],
			body: e.payments.map((e, t) => [
				String(t + 1),
				new Date(e.date).toLocaleString("es-PE"),
				`$ ${e.amount.toFixed(2)}`,
				e.note || "-"
			]),
			startY: n,
			styles: { fontSize: 8 },
			headStyles: { fillColor: [
				39,
				174,
				96
			] },
			columnStyles: { 2: { halign: "right" } }
		}), n = t.lastAutoTable.finalY + 10), t.setFontSize(8), t.setTextColor(110, 110, 110), t.text("Documento generado automáticamente por el sistema.", 14, n), new Uint8Array(t.output("arraybuffer"));
	}
	async generatePaymentReceipt(e) {
		let t = new g({
			unit: "mm",
			format: [80, 100 + e.allocations.length * 8]
		}), n = 10;
		t.setFontSize(10), t.text(e.businessName || "INVENTARIO-POS", 40, n, { align: "center" }), n += 5, t.setFontSize(8), t.setFont("helvetica", "bold"), t.text("RECIBO DE PAGO A PROVEEDOR", 40, n, { align: "center" }), t.setFont("helvetica", "normal"), n += 5, t.text("=".repeat(32), 5, n), n += 5, t.text(`Proveedor: ${e.supplierName}`, 5, n), n += 4, e.supplierRuc && (t.text(`RUC: ${e.supplierRuc}`, 5, n), n += 4), t.text(`Fecha: ${new Date(e.date).toLocaleString("es-PE")}`, 5, n), n += 4, t.text("-".repeat(32), 5, n), n += 5;
		for (let r of e.allocations) t.text(`Compra #${r.purchaseId} (${new Date(r.purchaseDate).toLocaleDateString("es-PE")})`, 5, n), t.text(`$ ${r.amount.toFixed(2)}`, 75, n, { align: "right" }), n += 4, r.note && (t.setFontSize(6.5), t.text(`  Nota: ${r.note}`, 8, n), t.setFontSize(8), n += 4);
		return t.text("-".repeat(32), 5, n + 1), n += 6, t.setFont("helvetica", "bold"), t.text("TOTAL PAGADO:", 5, n), t.text(`$ ${e.totalPaid.toFixed(2)}`, 75, n, { align: "right" }), t.setFont("helvetica", "normal"), n += 5, t.text("Saldo restante proveedor:", 5, n), t.text(`$ ${e.remainingDebt.toFixed(2)}`, 75, n, { align: "right" }), n += 8, t.setFontSize(7), t.text("¡Gracias por su puntualidad!", 40, n, { align: "center" }), new Uint8Array(t.output("arraybuffer"));
	}
	async generateCashCloseReport(e) {
		let t = new g({
			unit: "mm",
			format: "a4"
		}), n = 20;
		t.setFontSize(16), t.text("Reporte de Cierre de Caja", 14, n), n += 8, t.setFontSize(10), t.text(e.businessName, 14, n), n += 6, t.setFontSize(8), t.text(`Generado: ${(/* @__PURE__ */ new Date()).toLocaleDateString("es-PE")}`, 14, n), n += 6, t.text(`Caja #${e.registerId}`, 14, n), n += 5, t.text(`Apertura: ${e.openDate.toLocaleString("es-PE")}`, 14, n), n += 5, t.text(`Cierre: ${e.closeDate.toLocaleString("es-PE")}`, 14, n), n += 8, t.setFontSize(9), [
			["Ventas Realizadas", String(e.salesCount)],
			["Ventas Efectivo", `$ ${e.cashSales.toFixed(2)}`],
			["Ventas Tarjeta", `$ ${e.cardSales.toFixed(2)}`]
		].forEach(([e, r]) => {
			t.text(e, 14, n), t.text(r, 100, n), n += 7;
		}), n += 4, t.setDrawColor(100, 100, 100), t.line(14, n, 190, n), n += 6, t.setFontSize(10), t.text("RESUMEN", 14, n), n += 6, [
			["Fondo Inicial", `$ ${e.openingAmount.toFixed(2)}`],
			["Total Ventas", `$ ${e.totalSales.toFixed(2)}`],
			["Esperado (Fondo + Ventas)", `$ ${e.expectedCash.toFixed(2)}`],
			["Real (Declarado)", `$ ${e.realCash.toFixed(2)}`]
		].forEach(([e, r]) => {
			t.text(e, 14, n), t.text(r, 100, n), n += 7;
		}), n += 3, t.setDrawColor(100, 100, 100), t.line(14, n, 190, n), n += 6;
		let r = e.difference >= 0 ? "SOBRANTE" : "FALTANTE", i = e.difference === 0 ? [
			0,
			128,
			0
		] : [
			200,
			0,
			0
		];
		return t.setTextColor(...i), t.setFontSize(12), t.text(`${r}: $ ${Math.abs(e.difference).toFixed(2)}`, 14, n), t.setTextColor(0, 0, 0), n += 8, t.setFontSize(8), t.setTextColor(100, 100, 100), t.text(`Estado: ${e.status === "PERFECT" ? "Cuadra Perfectamente" : e.status === "SURPLUS" ? "Sobrante detectado" : "Faltante detectado"}`, 14, n), n += 6, t.text("Firma del responsable: _______________________________", 14, n), new Uint8Array(t.output("arraybuffer"));
	}
}, Ge = class {
	async generateSalesReport(e, t, n = "Reporte de Ventas", r = !0) {
		let i = new v.Workbook();
		i.creator = "POS Venta SIS", i.created = /* @__PURE__ */ new Date();
		let a = i.addWorksheet("Ventas");
		a.mergeCells("A1:H1");
		let o = a.getCell("A1");
		o.value = n, o.font = {
			size: 16,
			bold: !0
		}, a.getCell("A2").value = `Generado: ${(/* @__PURE__ */ new Date()).toLocaleDateString("es-PE")}`, a.getCell("A2").font = {
			size: 10,
			italic: !0
		}, a.columns = [
			{
				header: "Fecha",
				key: "date",
				width: 14
			},
			{
				header: "# Factura",
				key: "invoiceNumber",
				width: 12
			},
			{
				header: "Cliente",
				key: "client",
				width: 25
			},
			{
				header: "Producto",
				key: "product",
				width: 35
			},
			{
				header: "Cant",
				key: "quantity",
				width: 8
			},
			{
				header: "P.Unit",
				key: "unitPrice",
				width: 12
			},
			{
				header: "Total",
				key: "total",
				width: 12
			},
			{
				header: "Pago",
				key: "paymentMethod",
				width: 14
			}
		];
		let s = a.getRow(4);
		s.font = {
			bold: !0,
			color: { argb: "FFFFFFFF" }
		}, s.fill = {
			type: "pattern",
			pattern: "solid",
			fgColor: { argb: "FF2980B9" }
		}, s.alignment = { horizontal: "center" }, e.forEach((e) => {
			e.items.length === 0 ? a.addRow({
				date: e.date,
				invoiceNumber: e.invoiceNumber,
				client: e.client,
				product: "-",
				quantity: 0,
				unitPrice: 0,
				total: e.total,
				paymentMethod: e.paymentMethod
			}) : e.items.forEach((t, n) => {
				a.addRow({
					date: n === 0 ? e.date : "",
					invoiceNumber: n === 0 ? e.invoiceNumber : "",
					client: n === 0 ? e.client : "",
					product: t.productName,
					quantity: t.quantity,
					unitPrice: t.unitPrice,
					total: t.totalPrice,
					paymentMethod: n === 0 ? e.paymentMethod : ""
				});
			});
		});
		let c = 5 + e.reduce((e, t) => e + Math.max(t.items.length, 1), 0) - 1;
		a.addRow({});
		let l = a.addRow({
			date: "TOTALES",
			product: t.totalSales + " ventas",
			total: { formula: `SUM(G5:G${c})` }
		});
		l.font = { bold: !0 }, l.getCell(1).font = {
			bold: !0,
			size: 11
		};
		let u = a.addRow({
			date: "Promedio",
			total: t.averageSale
		});
		u.font = { italic: !0 }, (t.cashSales !== void 0 || t.cardSales !== void 0) && (a.addRow({}), a.addRow({
			date: "Efectivo",
			product: `${t.cashSales ?? 0} ventas`,
			total: t.cashRevenue ?? 0
		}), a.addRow({
			date: "Tarjeta",
			product: `${t.cardSales ?? 0} ventas`,
			total: t.cardRevenue ?? 0
		}));
		let d = await i.xlsx.writeBuffer();
		return new Uint8Array(d);
	}
	async generateInventoryReport(e, t, n = "Reporte de Inventario") {
		let r = new v.Workbook();
		r.creator = "POS Venta SIS", r.created = /* @__PURE__ */ new Date();
		let i = r.addWorksheet("Inventario");
		i.mergeCells("A1:H1");
		let a = i.getCell("A1");
		a.value = n, a.font = {
			size: 16,
			bold: !0
		}, i.getCell("A2").value = `Generado: ${(/* @__PURE__ */ new Date()).toLocaleDateString("es-PE")}`, i.getCell("A2").font = {
			size: 10,
			italic: !0
		}, i.columns = [
			{
				header: "SKU",
				key: "sku",
				width: 16
			},
			{
				header: "Producto",
				key: "name",
				width: 35
			},
			{
				header: "Categoría",
				key: "category",
				width: 20
			},
			{
				header: "Stock",
				key: "stock",
				width: 10
			},
			{
				header: "Stock Min",
				key: "minStock",
				width: 12
			},
			{
				header: "P. Compra",
				key: "purchasePrice",
				width: 14
			},
			{
				header: "P. Venta",
				key: "salePrice",
				width: 14
			},
			{
				header: "Estado",
				key: "status",
				width: 14
			}
		];
		let o = i.getRow(4);
		o.font = {
			bold: !0,
			color: { argb: "FFFFFFFF" }
		}, o.fill = {
			type: "pattern",
			pattern: "solid",
			fgColor: { argb: "FF27AE60" }
		}, o.alignment = { horizontal: "center" }, e.forEach((e) => {
			let t = i.addRow({
				sku: e.sku,
				name: e.name,
				category: e.category,
				stock: e.stock,
				minStock: e.minStock ?? "-",
				purchasePrice: e.purchasePrice,
				salePrice: e.salePrice,
				status: e.status === "ok" ? "OK" : e.status === "low" ? "Stock Bajo" : "Sin Stock"
			}).getCell(8);
			e.status === "out" ? t.font = {
				color: { argb: "FFFF0000" },
				bold: !0
			} : e.status === "low" ? t.font = {
				color: { argb: "FFFFA500" },
				bold: !0
			} : t.font = { color: { argb: "FF008000" } };
		}), i.addRow({});
		let s = i.addRow({
			sku: "RESUMEN",
			stock: t.totalProducts,
			purchasePrice: t.totalPurchaseValue,
			salePrice: t.totalSaleValue
		});
		s.font = { bold: !0 }, i.addRow({
			sku: "Con Stock",
			stock: t.productsWithStock
		}), i.addRow({
			sku: "Sin Stock",
			stock: t.productsWithoutStock
		}), i.addRow({
			sku: "Stock Bajo",
			stock: t.lowStockProducts
		});
		let c = await r.xlsx.writeBuffer();
		return new Uint8Array(c);
	}
	async generateSaleReceipt(e) {
		let t = new v.Workbook();
		t.creator = "POS Venta SIS", t.created = /* @__PURE__ */ new Date();
		let n = t.addWorksheet("Comprobante");
		n.mergeCells("A1:D1");
		let r = n.getCell("A1");
		r.value = `${e.businessName} - Ticket #${e.saleId}`, r.font = {
			size: 14,
			bold: !0
		}, n.getCell("A2").value = `Fecha: ${e.createdAt.toLocaleString("es-PE")}`, n.getCell("A2").font = {
			size: 10,
			italic: !0
		}, n.getCell("A3").value = `Cliente: ${e.clientName}`, n.getCell("A4").value = `Pago: ${e.paymentMethod === "CASH" ? "EFECTIVO" : "TARJETA"}`, n.columns = [
			{
				header: "Cant.",
				key: "quantity",
				width: 8
			},
			{
				header: "Producto",
				key: "productName",
				width: 35
			},
			{
				header: "P. Unit.",
				key: "unitPrice",
				width: 14
			},
			{
				header: "Total",
				key: "totalPrice",
				width: 14
			}
		];
		let i = n.getRow(6);
		i.font = {
			bold: !0,
			color: { argb: "FFFFFFFF" }
		}, i.fill = {
			type: "pattern",
			pattern: "solid",
			fgColor: { argb: "FF2980B9" }
		}, e.items.forEach((e) => {
			n.addRow({
				quantity: e.quantity,
				productName: e.productName,
				unitPrice: e.unitPrice,
				totalPrice: e.totalPrice
			});
		});
		let a = 6 + e.items.length + 1;
		n.addRow({}), n.getCell(`A${a + 1}`).value = "Subtotal:", n.getCell(`D${a + 1}`).value = e.subtotal, n.getCell(`D${a + 1}`).numFmt = "#,##0.00", e.taxAmount > 0 && (n.getCell(`A${a + 2}`).value = `${e.taxType.toUpperCase()} (${(e.taxRate * 100).toFixed(1)}%):`, n.getCell(`D${a + 2}`).value = e.taxAmount, n.getCell(`D${a + 2}`).numFmt = "#,##0.00");
		let o = e.taxAmount > 0 ? a + 3 : a + 2;
		n.getCell(`A${o}`).value = "TOTAL:", n.getCell(`A${o}`).font = {
			bold: !0,
			size: 12
		}, n.getCell(`D${o}`).value = e.total, n.getCell(`D${o}`).font = {
			bold: !0,
			size: 12
		}, n.getCell(`D${o}`).numFmt = "#,##0.00";
		let s = await t.xlsx.writeBuffer();
		return new Uint8Array(s);
	}
	async generateCashCloseReport(e) {
		let t = new v.Workbook();
		t.creator = "POS Venta SIS", t.created = /* @__PURE__ */ new Date();
		let n = t.addWorksheet("Cierre de Caja");
		n.mergeCells("A1:B1");
		let r = n.getCell("A1");
		r.value = `${e.businessName} - Cierre de Caja #${e.registerId}`, r.font = {
			size: 14,
			bold: !0
		}, n.getCell("A3").value = `Apertura: ${e.openDate.toLocaleString("es-PE")}`, n.getCell("A4").value = `Cierre: ${e.closeDate.toLocaleString("es-PE")}`, n.columns = [{
			header: "Concepto",
			key: "concept",
			width: 30
		}, {
			header: "Valor",
			key: "value",
			width: 20
		}], n.addRow({});
		let i = n.addRow({
			concept: "RESUMEN",
			value: ""
		});
		i.font = {
			bold: !0,
			size: 11
		}, [
			{
				concept: "Ventas Realizadas",
				value: e.salesCount
			},
			{
				concept: "Ventas Efectivo",
				value: e.cashSales
			},
			{
				concept: "Ventas Tarjeta",
				value: e.cardSales
			},
			{
				concept: "",
				value: ""
			},
			{
				concept: "Fondo Inicial",
				value: e.openingAmount
			},
			{
				concept: "Total Ventas",
				value: e.totalSales
			},
			{
				concept: "Esperado",
				value: e.expectedCash
			},
			{
				concept: "Real (Declarado)",
				value: e.realCash
			}
		].forEach((e) => {
			let t = n.addRow({
				concept: e.concept,
				value: (e.value, e.value)
			});
			typeof e.value == "number" && e.concept && (t.getCell(2).numFmt = e.concept.includes("Realizadas") ? "#,##0" : "#,##0.00");
		});
		let a = n.addRow({
			concept: e.difference >= 0 ? "SOBRANTE" : "FALTANTE",
			value: Math.abs(e.difference)
		});
		a.font = {
			bold: !0,
			size: 12,
			color: { argb: e.difference === 0 ? "FF008000" : "FFC80000" }
		}, a.getCell(2).numFmt = "#,##0.00";
		let o = await t.xlsx.writeBuffer();
		return new Uint8Array(o);
	}
	async generatePurchaseInvoice(e) {
		throw Error("La factura de compra solo está disponible en formato PDF");
	}
	async generatePaymentReceipt(e) {
		throw Error("El recibo de pago solo está disponible en formato PDF");
	}
}, Ke = class {
	productRepo;
	categoryRepo;
	auditLogRepo;
	purchaseRepo;
	constructor(e, t, n, r) {
		this.productRepo = e, this.categoryRepo = t, this.auditLogRepo = n, this.purchaseRepo = r;
	}
	async getAllProducts(e, t) {
		return this.productRepo.findAll(e, t);
	}
	async getProductById(e) {
		let t = await this.productRepo.findById(e);
		if (!t) throw new k("Producto");
		return t;
	}
	async getLowStockProducts(e) {
		return this.productRepo.findLowStock();
	}
	async createProduct(e, t = 1) {
		let n = Se.parse(e);
		if (await this.productRepo.findBySku(n.sku)) throw new j(`El SKU ${n.sku} ya se encuentra registrado.`);
		if (n.category_id && !await this.categoryRepo.findById(n.category_id)) throw new k("Categoría");
		let r = n.stock || 0, i = await this.productRepo.create(n);
		return r > 0 && await this.productRepo.createMovement({
			product_id: i.id,
			type: "ENTRADA",
			quantity: r,
			reason: "INICIAL"
		}), await this.auditLogRepo.create({
			userId: t,
			action: "CREATE_PRODUCT",
			entity: "products",
			entity_id: i.id
		}), {
			success: !0,
			id: i.id
		};
	}
	async updateProduct(e, t, n = 1) {
		let r = await this.productRepo.findById(e);
		if (!r) throw new k("Producto");
		let i = Se.parse(t);
		if (i.sku !== r.sku && await this.productRepo.findBySku(i.sku)) throw new j(`El SKU ${i.sku} ya se encuentra registrado.`);
		if (i.category_id && !await this.categoryRepo.findById(i.category_id)) throw new k("Categoría");
		let a = await this.productRepo.update(e, i);
		return await this.auditLogRepo.create({
			userId: n,
			action: "UPDATE_PRODUCT",
			entity: "products",
			entity_id: a.id
		}), {
			success: !0,
			product: a
		};
	}
	async deleteProduct(e, t = 1) {
		if (!await this.productRepo.findById(e)) throw new k("Producto");
		let n = await this.productRepo.getSalesCount(e);
		if (n > 0) throw new M(`No se puede eliminar el producto porque tiene ${n} venta(s) asociada(s).`);
		return await this.productRepo.delete(e), await this.auditLogRepo.create({
			userId: t,
			action: "DELETE_PRODUCT",
			entity: "products",
			entity_id: e
		}), { success: !0 };
	}
	async addStock(e, t, n = 1, r = "AJUSTE") {
		let i = await this.productRepo.findById(e);
		if (!i) throw new k("Producto");
		if (t <= 0) throw new A("La cantidad debe ser mayor a cero.");
		await this.productRepo.updateStock(e, t), await this.productRepo.createMovement({
			product_id: e,
			type: "ENTRADA",
			quantity: t,
			reason: r
		});
		let a = !1;
		return r === "COMPRA" && i.supplier_id && i.price_purchase > 0 && this.purchaseRepo && (await this.purchaseRepo.createReceivedWithoutStock({
			supplier_id: i.supplier_id,
			items: [{
				product_id: e,
				quantity: t,
				unit_cost: i.price_purchase
			}]
		}), a = !0), await this.auditLogRepo.create({
			userId: n,
			action: "STOCK_ENTRADA",
			entity: "products",
			entity_id: e
		}), {
			success: !0,
			debt_created: a,
			debt_amount: a ? Math.round(t * i.price_purchase * 100) / 100 : 0
		};
	}
	async removeStock(e, t, n = 1, r = "AJUSTE") {
		let i = await this.productRepo.findById(e);
		if (!i) throw new k("Producto");
		if (t <= 0) throw new A("La cantidad debe ser mayor a cero.");
		if (i.stock < t) throw new M(`Stock insuficiente. Stock actual: ${i.stock}, Cantidad solicitada: ${t}`);
		await this.productRepo.updateStock(e, -t);
		let a = await this.productRepo.findById(e);
		if (a && a.stock < 0) throw new M("Error interno: el stock no puede ser negativo");
		return await this.productRepo.createMovement({
			product_id: e,
			type: "SALIDA",
			quantity: t,
			reason: r
		}), await this.auditLogRepo.create({
			userId: n,
			action: "STOCK_SALIDA",
			entity: "products",
			entity_id: e
		}), { success: !0 };
	}
	async getInventoryMovements(e, t = 50) {
		if (!await this.productRepo.findById(e)) throw new k("Producto");
		return this.productRepo.getMovements(e, t);
	}
}, qe = class {
	clientRepo;
	auditLogRepo;
	constructor(e, t) {
		this.clientRepo = e, this.auditLogRepo = t;
	}
	async getAllClients(e) {
		return this.clientRepo.findAll(e);
	}
	async getClientById(e) {
		return await R(() => this.clientRepo.findById(e), "Cliente", e);
	}
	async createClient(e, t = 1) {
		let n = Ee.parse(e);
		if (await this.clientRepo.findByDni(n.dni)) throw new j(`El DNI ${n.dni} ya se encuentra registrado.`);
		if (await this.clientRepo.findByCode(n.code)) throw new j(`El código ${n.code} ya se encuentra registrado.`);
		if (n.tax_id && await this.clientRepo.findByTaxId(n.tax_id)) throw new j(`El RUC ${n.tax_id} ya se encuentra registrado.`);
		let r = await this.clientRepo.create(n);
		return await this.auditLogRepo.create({
			userId: t,
			action: "CREATE_CLIENT",
			entity: "clients",
			entity_id: r.id
		}), {
			success: !0,
			id: r.id
		};
	}
	async updateClient(e, t, n = 1) {
		await R(() => this.clientRepo.findById(e), "Cliente", e);
		let r = Ee.parse(t), i = await this.clientRepo.findByDni(r.dni);
		if (i && i.id !== e) throw new j(`El DNI ${r.dni} ya se encuentra registrado.`);
		let a = await this.clientRepo.findByCode(r.code);
		if (a && a.id !== e) throw new j(`El código ${r.code} ya se encuentra registrado.`);
		if (r.tax_id) {
			let t = await this.clientRepo.findByTaxId(r.tax_id);
			if (t && t.id !== e) throw new j(`El RUC ${r.tax_id} ya se encuentra registrado.`);
		}
		let o = await this.clientRepo.update(e, r);
		return await this.auditLogRepo.create({
			userId: n,
			action: "UPDATE_CLIENT",
			entity: "clients",
			entity_id: o.id
		}), {
			success: !0,
			client: o
		};
	}
	async deleteClient(e, t = 1) {
		await R(() => this.clientRepo.findById(e), "Cliente", e);
		let n = await this.clientRepo.getSalesCount(e);
		if (n > 0) throw new M(`No se puede eliminar el cliente porque tiene ${n} venta(s) asociada(s).`);
		return await this.clientRepo.delete(e), await this.auditLogRepo.create({
			userId: t,
			action: "DELETE_CLIENT",
			entity: "clients",
			entity_id: e
		}), { success: !0 };
	}
}, Je = class e {
	_value;
	constructor(e) {
		this._value = e;
	}
	static create(t) {
		if (!Number.isFinite(t)) throw new A("Percentage must be a finite number");
		if (t < 0 || t > 100) throw new A("Percentage must be between 0 and 100");
		return new e(t);
	}
	get value() {
		return this._value;
	}
	get decimal() {
		return this._value / 100;
	}
	of(e) {
		return N.create(e).multiply(this.decimal).value;
	}
	apply(e) {
		return e.multiply(this.decimal);
	}
	addTo(e) {
		let t = this.apply(e);
		return e.add(t);
	}
	subtractFrom(e) {
		let t = this.apply(e);
		return e.subtract(t);
	}
	equals(e) {
		return this._value === e._value;
	}
	toString() {
		return `${this._value}%`;
	}
	toNumber() {
		return this._value;
	}
}, Ye = class {
	saleRepo;
	productRepo;
	clientRepo;
	cashRegisterRepo;
	settingsRepo;
	auditLogRepo;
	discountRepo;
	dashboardService;
	constructor(e, t, n, r, i, a, o, s) {
		this.saleRepo = e, this.productRepo = t, this.clientRepo = n, this.cashRegisterRepo = r, this.settingsRepo = i, this.auditLogRepo = a, this.discountRepo = o, this.dashboardService = s;
	}
	async getAllSales(e, t, n, r) {
		let i = {};
		return e && (i.startDate = e), t && (i.endDate = t), n && (i.clientId = n), r && (i.cashRegisterId = r), this.saleRepo.findAll(i);
	}
	async getSaleDetails(e) {
		let t = await this.saleRepo.findById(e);
		if (!t) throw new k("Venta");
		return t;
	}
	async getTodaySales() {
		return this.saleRepo.findToday();
	}
	async getSalesStats(e, t) {
		return this.saleRepo.getStats(e, t);
	}
	async getLastSale() {
		return this.saleRepo.findLast();
	}
	async registerSale(e, t, n = 1) {
		let r = we.parse({
			...e,
			items: t
		});
		if (!await this.cashRegisterRepo.findOpen()) throw new M("La caja no está abierta o no existe.");
		let i = r.client_id, a = r.client_dni?.trim() || void 0, o = r.client_name?.trim() || void 0;
		if (!!a != !!o) throw new M("Debe proporcionar el nombre y el documento del cliente.");
		if (a && o && !i) {
			let e = await this.clientRepo.findByDni(a);
			i = e ? e.id : (await this.clientRepo.create({
				dni: a,
				name: o,
				code: `CLI-${Date.now()}`
			})).id;
		}
		if (i ??= 1, !await this.clientRepo.findById(i)) throw new k("Cliente", i);
		let s = r.items.map((e) => e.product_id), c = await this.productRepo.findByIds(s), l = new Map(c.map((e) => [e.id, e]));
		for (let e of r.items) {
			let t = l.get(e.product_id);
			if (!t) throw new k("Producto", e.product_id);
			if (!Number.isFinite(t.price_sale) || t.price_sale < 0 || !Number.isFinite(t.price_purchase) || t.price_purchase < 0) throw new M(`El producto "${t.name}" tiene precios inválidos.`);
			if (t.stock < e.quantity) throw new M(`Stock insuficiente para "${t.name}". Stock actual: ${t.stock}, Cantidad solicitada: ${e.quantity}`);
		}
		let u = r.items.reduce((e, t) => {
			let n = l.get(t.product_id);
			if (!n) throw new k("Producto", t.product_id);
			return e.add(N.create(n.price_sale).multiply(t.quantity));
		}, N.zero()), d = u.toNumber(), f = await Promise.all(r.items.map(async (e) => {
			let t = l.get(e.product_id);
			if (!t) throw new k("Producto", e.product_id);
			let n = t.price_sale, r = N.create(n).multiply(e.quantity), i = N.zero(), a = n, o = null, s = null, c = null;
			if (e.discount_id) {
				let t = await this.discountRepo.findById(e.discount_id);
				if (!t) throw new k("Descuento", e.discount_id);
				if (!t.is_active) throw new M(`El descuento "${t.name}" no está activo.`);
				if (t.expires_at && t.expires_at.getTime() <= Date.now()) throw new M(`El descuento "${t.name}" ya venció.`);
				if (!Number.isFinite(t.value) || t.value < 0 || t.type === "PERCENTAGE" && t.value > 100 || !["PERCENTAGE", "FIXED_AMOUNT"].includes(t.type)) throw new M(`El descuento "${t.name}" tiene una configuración inválida.`);
				if (!(await this.discountRepo.findApplicableToProduct(e.product_id, d)).some((e) => e.id === t.id)) throw new M(`El descuento "${t.name}" no es aplicable a este producto o importe.`);
				if (o = t.name, s = t.type, c = t.value, t.type === "PERCENTAGE") i = Je.create(t.value).apply(r);
				else {
					let e = N.create(t.value);
					i = e.isGreaterThan(r) ? r : e;
				}
			}
			return a = r.subtract(i).multiply(1 / e.quantity).toNumber(), {
				product_id: e.product_id,
				quantity: e.quantity,
				unit_price: n,
				purchase_price: t.price_purchase,
				discount_name: o,
				discount_type: s,
				discount_value: c,
				discount_amount: i.toNumber(),
				final_unit_price: a
			};
		})), p = f.reduce((e, t) => e.add(N.create(t.discount_amount || 0)), N.zero()), m = Te.parse(await this.settingsRepo.getTaxSettings()), h = u.subtract(p), g = h, _ = N.zero();
		if (m.taxType !== "none" && m.taxRate > 0) {
			let e = N.ratioFromNumber(m.taxRate);
			m.taxIncluded ? (_ = h.multiplyRatio(e.numerator, e.denominator + e.numerator), g = h.subtract(_)) : _ = g.multiplyRatio(e.numerator, e.denominator);
		}
		let v = g.add(_), y = g.toNumber(), b = _.toNumber(), ee = v.toNumber(), x = p.toNumber(), te = {
			cash_register_id: r.cash_register_id,
			client_id: i,
			subtotal: y,
			tax_amount: b,
			total: ee,
			discount_total: x,
			items: f,
			payment_method: r.payment_method,
			exchange_rate: r.exchange_rate ?? 0
		}, S = await this.saleRepo.registerSale(te);
		return this.dashboardService.invalidateCache(), await this.auditLogRepo.create({
			userId: n,
			action: "CREATE_SALE",
			entity: "sales",
			entity_id: S
		}), {
			success: !0,
			id: S
		};
	}
	async cancelSale(e, t = 1) {
		if (!await this.saleRepo.findById(e)) throw new k("Venta");
		return await this.saleRepo.cancelSale(e), this.dashboardService.invalidateCache(), await this.auditLogRepo.create({
			userId: t,
			action: "CANCEL_SALE",
			entity: "sales",
			entity_id: e
		}), { success: !0 };
	}
}, Xe = class {
	cashRegisterRepo;
	auditLogRepo;
	constructor(e, t) {
		this.cashRegisterRepo = e, this.auditLogRepo = t;
	}
	async getOpenRegister() {
		return this.cashRegisterRepo.findOpen();
	}
	async getAllRegisters(e, t) {
		return this.cashRegisterRepo.findAll(e, t);
	}
	async getRegisterDetails(e) {
		let t = await this.cashRegisterRepo.findById(e);
		if (!t) throw new k("Caja");
		return t;
	}
	async openRegister(e, t = 1) {
		if (!Number.isFinite(e) || e < 0) throw new A("El monto de apertura no puede ser negativo.");
		if (await this.cashRegisterRepo.findOpen()) throw new j("Ya hay una caja abierta para el día de hoy.");
		let n = await this.cashRegisterRepo.create(e);
		return await this.auditLogRepo.create({
			userId: t,
			action: "OPEN_CASH_REGISTER",
			entity: "cash_registers",
			entity_id: n.id
		}), {
			success: !0,
			id: n.id
		};
	}
	async closeRegister(e, t, n = 1) {
		if (!Number.isFinite(t) || t < 0) throw new A("El monto de cierre no puede ser negativo.");
		let r = await this.cashRegisterRepo.findById(e);
		if (!r) throw new k("Caja");
		let i = N.create(r.opening_amount), a = N.create(r.total_sales), o = i.add(a), s = N.create(t), c = s.subtractSigned(o), l = o.toNumber(), u = c.toNumber(), d = await this.cashRegisterRepo.getSalesCount(r.id, r.opened_at), f = c.cents === 0n ? "PERFECT" : c.cents > 0n ? "SURPLUS" : "MISSING";
		return await this.cashRegisterRepo.close(r.id, s.toNumber(), u, f), await this.auditLogRepo.create({
			userId: n,
			action: "CLOSE_CASH_REGISTER",
			entity: "cash_registers",
			entity_id: r.id
		}), {
			success: !0,
			registerId: r.id,
			openingAmount: r.opening_amount,
			totalSales: r.total_sales,
			expectedCash: l,
			realCash: s.toNumber(),
			difference: u,
			status: f,
			salesCount: d
		};
	}
	async getDailySummary(e) {
		return this.cashRegisterRepo.getDailySummary(e);
	}
}, Ze = class {
	supplierRepo;
	auditLogRepo;
	cashRegisterRepo;
	constructor(e, t, n) {
		this.supplierRepo = e, this.auditLogRepo = t, this.cashRegisterRepo = n;
	}
	async getAllSuppliers(e) {
		try {
			return await this.supplierRepo.findAll(e);
		} catch (e) {
			throw D.error("Get all suppliers error:", e), Error("Error al obtener proveedores");
		}
	}
	async getSupplierById(e) {
		try {
			let t = await this.supplierRepo.findById(e);
			if (!t) throw new k("Proveedor");
			return t;
		} catch (e) {
			throw D.error("Get supplier by ID error:", e), e.code === "P2025" ? new k("Proveedor") : e;
		}
	}
	async createSupplier(e, t) {
		try {
			if (e.ruc && await this.supplierRepo.findByRuc(e.ruc)) throw new j(`El RUC ${e.ruc} ya está registrado`);
			let n = await this.supplierRepo.create(e);
			return await this.auditLogRepo.create({
				userId: t,
				action: "CREATE_SUPPLIER",
				entity: "suppliers",
				entity_id: n.id
			}), n;
		} catch (e) {
			throw D.error("Create supplier error:", e), e.code === "P2002" ? new j("El RUC ya está en uso") : e;
		}
	}
	async updateSupplier(e, t, n) {
		try {
			let r = await this.supplierRepo.findById(e);
			if (!r) throw new k("Proveedor");
			if (t.ruc && t.ruc !== r.ruc && await this.supplierRepo.findByRuc(t.ruc)) throw new j(`El RUC ${t.ruc} ya está registrado`);
			let i = await this.supplierRepo.update(e, t);
			return await this.auditLogRepo.create({
				userId: n,
				action: "UPDATE_SUPPLIER",
				entity: "suppliers",
				entity_id: e
			}), i;
		} catch (e) {
			throw D.error("Update supplier error:", e), e.code === "P2025" ? new k("Proveedor") : e;
		}
	}
	async deleteSupplier(e, t) {
		try {
			if (!await this.supplierRepo.findById(e)) throw new k("Proveedor");
			if (await this.supplierRepo.hasProducts(e)) throw new M("No se puede eliminar el proveedor porque tiene producto(s) asociado(s)");
			if (await this.supplierRepo.hasPurchases(e)) throw new M("No se puede eliminar el proveedor porque tiene compra(s) asociada(s)");
			return await this.supplierRepo.delete(e), await this.auditLogRepo.create({
				userId: t,
				action: "DELETE_SUPPLIER",
				entity: "suppliers",
				entity_id: e
			}), { success: !0 };
		} catch (e) {
			throw D.error("Delete supplier error:", e), e.code === "P2025" ? new k("Proveedor") : e;
		}
	}
	async getAccountsPayable() {
		try {
			let [e, t] = await Promise.all([this.supplierRepo.getAccountsPayable(), this.getCashPosition()]);
			return {
				payables: e,
				cashPosition: t
			};
		} catch (e) {
			throw D.error("Get accounts payable error:", e), Error("Error al obtener cuentas por pagar");
		}
	}
	async getSupplierDebt(e) {
		try {
			let t = await this.supplierRepo.findById(e);
			if (!t) throw new k("Proveedor");
			let n = (await this.supplierRepo.getOutstandingPurchases(e)).map((e) => ({
				id: e.id,
				total_amount: e.total_amount,
				paid_amount: e.paid_amount ?? 0,
				remaining: Math.round((e.total_amount - (e.paid_amount ?? 0)) * 100) / 100,
				created_at: e.created_at
			}));
			return {
				supplier: t,
				purchases: n,
				total_owed: Math.round(n.reduce((e, t) => e + t.remaining, 0) * 100) / 100,
				cashPosition: await this.getCashPosition()
			};
		} catch (e) {
			throw D.error("Get supplier debt error:", e), e;
		}
	}
	async getCashPosition() {
		let [e, t] = await Promise.all([this.cashRegisterRepo.getTotalInflow(), this.supplierRepo.getTotalPaid()]), n = (e) => Math.round(e * 100) / 100;
		return {
			total_inflow: n(e),
			paid_to_suppliers: n(t),
			available: n(e - t)
		};
	}
	async paySupplier(e, t, n, r) {
		try {
			if (!Number.isFinite(t) || t <= 0) throw new A("El monto del pago debe ser mayor a cero");
			if (t = Math.round(t * 100) / 100, !await this.supplierRepo.findById(e)) throw new k("Proveedor");
			let i = await this.supplierRepo.getOutstandingPurchases(e), a = i.reduce((e, t) => e + (t.total_amount - (t.paid_amount ?? 0)), 0);
			if (a <= 0) throw new M("Este proveedor no tiene deudas pendientes");
			if (t > a + .001) throw new M(`El pago excede la deuda del proveedor ($${a.toFixed(2)})`);
			let o = await this.getCashPosition();
			if (o.available <= 0) throw new M("No hay saldo disponible: el dinero que ingresa por ventas aún no cubre los pagos realizados");
			if (t > o.available + .001) throw new M(`Saldo insuficiente. Disponible: $${o.available.toFixed(2)} (ingresos $${o.total_inflow.toFixed(2)} − pagos $${o.paid_to_suppliers.toFixed(2)})`);
			let s = t, c = [];
			for (let t of i) {
				if (s <= 0) break;
				let i = t.total_amount - (t.paid_amount ?? 0), a = Math.round(Math.min(s, i) * 100) / 100, o = await this.supplierRepo.registerPayment({
					supplier_id: e,
					purchase_id: t.id,
					amount: a,
					note: r,
					created_by: n
				});
				c.push(o.id), await this.supplierRepo.applyPaymentToPurchase(t.id, a), s -= a;
			}
			return await this.auditLogRepo.create({
				userId: n,
				action: "PAY_SUPPLIER",
				entity: "suppliers",
				entity_id: e
			}), D.info(`Pago a proveedor ${e}: $${t} por usuario ${n}`), {
				success: !0,
				paid: t,
				remaining_debt: Math.round((a - t) * 100) / 100,
				payment_ids: c
			};
		} catch (e) {
			throw D.error("Pay supplier error:", e), e;
		}
	}
	async getSupplierPayments(e) {
		try {
			if (!await this.supplierRepo.findById(e)) throw new k("Proveedor");
			return this.supplierRepo.getPayments(e);
		} catch (e) {
			throw D.error("Get supplier payments error:", e), e;
		}
	}
	async getPaymentsByIds(e) {
		return this.supplierRepo.getPaymentsByIds(e);
	}
	async getSupplierRemainingDebt(e) {
		let t = await this.supplierRepo.getOutstandingPurchases(e);
		return Math.round(t.reduce((e, t) => e + (t.total_amount - (t.paid_amount ?? 0)), 0) * 100) / 100;
	}
}, Qe = class {
	purchaseRepo;
	supplierRepo;
	productRepo;
	auditLogRepo;
	constructor(e, t, n, r) {
		this.purchaseRepo = e, this.supplierRepo = t, this.productRepo = n, this.auditLogRepo = r;
	}
	async getAllPurchases(e, t) {
		try {
			return await this.purchaseRepo.findAll(e, t);
		} catch (e) {
			throw D.error("Get all purchases error:", e), Error("Error al obtener compras");
		}
	}
	async getPurchaseById(e) {
		try {
			let t = await this.purchaseRepo.findById(e);
			if (!t) throw new k("Compra");
			return t;
		} catch (e) {
			throw D.error("Get purchase by ID error:", e), e.code === "P2025" ? new k("Compra") : e;
		}
	}
	async createPurchase(e, t) {
		try {
			if (!await this.supplierRepo.findById(e.supplier_id)) throw new k("Proveedor");
			let n = e.items.map((e) => e.product_id);
			if ((await this.productRepo.findByIds(n)).length !== n.length) throw new k("Producto", "uno o más productos no existen");
			let r = await this.purchaseRepo.create(e);
			return await this.auditLogRepo.create({
				userId: t,
				action: "CREATE_PURCHASE",
				entity: "purchases",
				entity_id: r.id
			}), r;
		} catch (e) {
			throw D.error("Create purchase error:", e), e;
		}
	}
	async receivePurchase(e, t) {
		try {
			return await this.purchaseRepo.receive(e), await this.auditLogRepo.create({
				userId: t,
				action: "RECEIVE_PURCHASE",
				entity: "purchases",
				entity_id: e
			}), { success: !0 };
		} catch (e) {
			throw D.error("Receive purchase error:", e), e.code === "P2025" ? new k("Compra") : e;
		}
	}
	async updatePaymentStatus(e, t) {
		try {
			return await this.purchaseRepo.updatePaymentStatus(e, t), { success: !0 };
		} catch (e) {
			throw D.error("Update payment status error:", e), e.code === "P2025" ? new k("Compra") : e;
		}
	}
	async cancelPurchase(e, t) {
		try {
			return await this.purchaseRepo.cancel(e), await this.auditLogRepo.create({
				userId: t,
				action: "CANCEL_PURCHASE",
				entity: "purchases",
				entity_id: e
			}), { success: !0 };
		} catch (e) {
			throw D.error("Cancel purchase error:", e), e.code === "P2025" ? new k("Compra") : e;
		}
	}
	async getPurchaseInvoiceData(e) {
		let t = await this.purchaseRepo.findById(e);
		if (!t) throw new k("Compra");
		let n = t.supplier;
		if (!n) throw new k("Proveedor");
		let r = await this.supplierRepo.getPaymentsByPurchase(e), i = (e) => Math.round(e * 100) / 100;
		return {
			purchaseId: t.id,
			supplierName: n.name,
			supplierRuc: n.ruc ?? null,
			supplierPhone: n.phone ?? null,
			supplierEmail: n.email ?? null,
			createdAt: t.created_at,
			status: t.status,
			items: (t.items || []).map((e) => ({
				productName: e.product?.name ?? `Producto #${e.product_id}`,
				sku: e.product?.sku ?? null,
				quantity: e.quantity,
				unitCost: Number(e.unit_cost),
				totalPrice: i(e.quantity * Number(e.unit_cost))
			})),
			totalAmount: i(Number(t.total_amount)),
			paidAmount: i(Number(t.paid_amount ?? 0)),
			remainingAmount: i(Number(t.total_amount) - Number(t.paid_amount ?? 0)),
			payments: r.map((e) => ({
				date: e.created_at,
				amount: Number(e.amount),
				note: e.note
			}))
		};
	}
}, $e = class {
	settingsRepo;
	constructor(e) {
		this.settingsRepo = e;
	}
	async getSettings() {
		return this.settingsRepo.getAll();
	}
	async updateSettings(e) {
		if ([
			"tax_rate",
			"tax_type",
			"tax_included"
		].some((t) => t in e)) {
			let t = await this.settingsRepo.getTaxSettings(), n = e.tax_included === void 0 ? t.taxIncluded : e.tax_included === "true" ? !0 : e.tax_included === "false" ? !1 : void 0;
			Te.parse({
				taxRate: e.tax_rate === void 0 ? t.taxRate : Number(e.tax_rate),
				taxType: e.tax_type ?? t.taxType,
				taxIncluded: n
			});
		}
		return await this.settingsRepo.upsertMany(e), { success: !0 };
	}
	async getSetting(e, t = "") {
		return this.settingsRepo.get(e, t);
	}
	async getTaxSettings() {
		return this.settingsRepo.getTaxSettings();
	}
	async updateTaxSettings(e, t, n) {
		let r = Te.parse({
			taxRate: e,
			taxType: t,
			taxIncluded: n
		});
		return await this.settingsRepo.updateTaxSettings(r.taxRate, r.taxType, r.taxIncluded), { success: !0 };
	}
}, et = 8, tt = /[A-Z]/, nt = /[a-z]/, rt = /[0-9]/, it = /[!@#$%^&*()_\-+=<>?/{}~|]/, at = `La contraseña debe tener al menos ${et} caracteres, una mayúscula, un número y un carácter especial`;
function z(e) {
	return e.length < et || !tt.test(e) || !nt.test(e) || !rt.test(e) || !it.test(e) ? {
		valid: !1,
		error: at
	} : {
		valid: !0,
		error: ""
	};
}
//#endregion
//#region src/backend/services/UserService.ts
var ot = class {
	userRepo;
	auditLogRepo;
	constructor(e, t) {
		this.userRepo = e, this.auditLogRepo = t;
	}
	async getAllUsers() {
		try {
			return await this.userRepo.findAll();
		} catch (e) {
			throw D.error("Get all users error:", e), Error("Error al obtener usuarios");
		}
	}
	async getUserById(e) {
		try {
			let t = await this.userRepo.findById(e);
			if (!t) throw new k("Usuario");
			return t;
		} catch (e) {
			throw D.error("Get user by ID error:", e), e.code === "P2025" ? new k("Usuario") : e;
		}
	}
	async createUser(e, t) {
		try {
			if (await this.userRepo.exists(e.username)) throw new j(`El usuario '${e.username}' ya existe`);
			let n = z(e.password);
			if (!n.valid) throw new A(n.error);
			let r = await y.genSalt(10), i = await y.hash(e.password, r), a;
			if (e.question && e.answer) {
				let t = await y.genSalt(10);
				a = await y.hash(e.answer.toLowerCase().trim(), t);
			}
			let o = await this.userRepo.create({
				username: e.username,
				password_hash: i,
				role: e.role,
				security_question: e.question || null,
				security_answer_hash: a || null
			});
			return await this.auditLogRepo.create({
				userId: t,
				action: "CREATE_USER",
				entity: "users",
				entity_id: o.id
			}), o;
		} catch (e) {
			throw D.error("Create user error:", e), e.code === "P2002" ? new j("El nombre de usuario ya está en uso") : e;
		}
	}
	async updateUser(e, t, n) {
		try {
			if (t.username && await this.userRepo.exists(t.username, e)) throw new j(`El usuario '${t.username}' ya existe`);
			let r = await this.userRepo.update(e, t);
			return await this.auditLogRepo.create({
				userId: n,
				action: "UPDATE_USER",
				entity: "users",
				entity_id: e
			}), r;
		} catch (e) {
			throw D.error("Update user error:", e), e.code === "P2025" ? new k("Usuario") : e;
		}
	}
	async deleteUser(e, t) {
		try {
			if (!await this.userRepo.findById(e)) throw new k("Usuario");
			if (e === t) throw new M("No puedes eliminar tu propio usuario");
			return await this.userRepo.delete(e), await this.auditLogRepo.create({
				userId: t,
				action: "DELETE_USER",
				entity: "users",
				entity_id: e
			}), { success: !0 };
		} catch (e) {
			throw D.error("Delete user error:", e), e.code === "P2025" ? new k("Usuario") : e;
		}
	}
	async changePassword(e, t, n) {
		try {
			let r = z(t);
			if (!r.valid) throw new A(r.error);
			let i = await y.genSalt(10), a = await y.hash(t, i);
			return await this.userRepo.update(e, { password_hash: a }), await this.auditLogRepo.create({
				userId: n,
				action: "CHANGE_PASSWORD",
				entity: "users",
				entity_id: e
			}), { success: !0 };
		} catch (e) {
			throw D.error("Change password error:", e), e.code === "P2025" ? new k("Usuario") : e;
		}
	}
}, st = 5, ct = 900 * 1e3, lt = /* @__PURE__ */ new Map();
function ut(e) {
	let t = lt.get(e);
	return t || (t = {
		count: 0,
		firstAttempt: Date.now()
	}, lt.set(e, t)), t;
}
function dt(e, t = {}) {
	let n = t.maxAttempts ?? st, r = t.lockoutMs ?? ct, i = ut(e), a = Date.now() - i.firstAttempt;
	if (i.count >= n) {
		if (a < r) return {
			allowed: !1,
			remainingAttempts: 0,
			locked: !0,
			lockoutRemainingMs: r - a
		};
		i.count = 0, i.firstAttempt = Date.now();
	}
	return {
		allowed: !0,
		remainingAttempts: n - i.count,
		locked: !1,
		lockoutRemainingMs: 0
	};
}
function ft(e) {
	let t = ut(e);
	t.count += 1, t.count === 1 && (t.firstAttempt = Date.now());
}
function pt(e) {
	ft(e);
}
function mt(e) {
	lt.delete(e);
}
//#endregion
//#region src/backend/services/AuthService.ts
var ht = /* @__PURE__ */ new Map(), gt = "Ingresa la respuesta de seguridad que configuraste para tu cuenta.", _t = "No se pudo verificar la respuesta", vt = "No se pudo continuar con la recuperación", yt = {
	maxAttempts: 5,
	lockoutMs: 60 * 1e3
}, bt = y.hash(b.randomUUID(), 10), xt = (e) => `recovery:${typeof e == "string" ? e.trim().toLowerCase() : ""}`, St = class {
	userRepo;
	constructor(e) {
		this.userRepo = e;
	}
	async getSecurityQuestion(e) {
		let t = xt(e);
		return dt(t, yt).allowed ? (ft(t), {
			success: !0,
			question: gt
		}) : {
			success: !1,
			error: vt
		};
	}
	async verifySecurityAnswer(e, t) {
		let n = xt(e);
		if (!dt(n, yt).allowed) return {
			success: !1,
			error: _t
		};
		ft(n);
		try {
			let r = typeof e == "string" ? e : "", i = await this.userRepo.findByUsername(r), a = i?.security_answer_hash ?? await bt, o = await y.compare(String(t ?? "").toLowerCase().trim(), a);
			if (!i?.security_answer_hash || !o) return {
				success: !1,
				error: _t
			};
			mt(n);
			let s = b.randomUUID();
			return ht.set(s, {
				username: e,
				expiresAt: Date.now() + 600 * 1e3
			}), {
				success: !0,
				token: s
			};
		} catch (e) {
			return D.error({ err: e }, "Verify security answer error"), {
				success: !1,
				error: "Error interno del servidor"
			};
		}
	}
	async resetPassword(e, t) {
		let n = ht.get(e);
		if (!n || n.expiresAt < Date.now()) return ht.delete(e), {
			success: !1,
			error: "Token inválido o expirado"
		};
		let r = z(t);
		if (!r.valid) return {
			success: !1,
			error: r.error
		};
		try {
			let r = await y.genSalt(10), i = await y.hash(t, r);
			return await this.userRepo.updateByUsername(n.username, { password_hash: i }), ht.delete(e), { success: !0 };
		} catch (e) {
			return D.error({ err: e }, "Reset password error"), {
				success: !1,
				error: "Error interno del servidor"
			};
		}
	}
	async setSecurityQuestion(e, t, n) {
		try {
			let r = await y.genSalt(10), i = await y.hash(n.toLowerCase().trim(), r);
			return await this.userRepo.update(e, {
				security_question: t,
				security_answer_hash: i
			}), { success: !0 };
		} catch (e) {
			return D.error({ err: e }, "Set security question error"), {
				success: !1,
				error: "Error interno del servidor"
			};
		}
	}
	async login(e, t) {
		let n = dt(e);
		if (!n.allowed) {
			let e = Math.ceil(n.lockoutRemainingMs / 6e4);
			return {
				success: !1,
				error: `Demasiados intentos. Bloqueado por ${e} minuto${e > 1 ? "s" : ""}`,
				remainingAttempts: 0,
				locked: !0,
				lockoutRemainingMs: n.lockoutRemainingMs
			};
		}
		try {
			let r = await this.userRepo.findByUsername(e);
			if (!r) return pt(e), {
				success: !1,
				error: "Usuario no encontrado",
				remainingAttempts: n.remainingAttempts - 1
			};
			if (!await y.compare(t, r.password_hash)) {
				pt(e);
				let t = n.remainingAttempts - 1;
				return {
					success: !1,
					error: t > 0 ? `Contraseña incorrecta. Intentos restantes: ${t}` : "Contraseña incorrecta",
					remainingAttempts: t
				};
			}
			mt(e);
			let { password_hash: i, ...a } = r;
			return {
				success: !0,
				user: a
			};
		} catch (t) {
			return D.error({ err: t }, "Login error"), t.code === "P2025" ? (pt(e), {
				success: !1,
				error: "Usuario no encontrado",
				remainingAttempts: 0
			}) : {
				success: !1,
				error: "Error interno del servidor"
			};
		}
	}
	async registerInitialAdmin(e) {
		try {
			let t = z(e.password);
			if (!t.valid) return {
				success: !1,
				error: t.error
			};
			let n = await this.userRepo.createInitial(await this.prepareUserData(e));
			return n ? this.registrationSuccess(n) : {
				success: !1,
				error: "La configuración inicial ya fue completada"
			};
		} catch (e) {
			return D.error({ err: e }, "Initial admin registration error"), e.code === "P2002" ? {
				success: !1,
				error: "El nombre de usuario ya está en uso"
			} : {
				success: !1,
				error: "Error interno del servidor"
			};
		}
	}
	async prepareUserData(e) {
		let t = await y.genSalt(10), n = await y.hash(e.password, t), r;
		if (e.security_question && e.security_answer) {
			let t = await y.genSalt(10);
			r = await y.hash(e.security_answer.toLowerCase().trim(), t);
		}
		return {
			username: e.username,
			password_hash: n,
			role: e.role,
			security_question: e.security_question || null,
			security_answer_hash: r || null
		};
	}
	registrationSuccess(e) {
		return {
			success: !0,
			user: {
				id: e.id,
				username: e.username,
				role: e.role,
				created_at: e.created_at,
				updated_at: e.updated_at
			}
		};
	}
	async register(e) {
		try {
			if (await this.userRepo.exists(e.username)) return {
				success: !1,
				error: `El usuario '${e.username}' ya existe`
			};
			let t = z(e.password);
			if (!t.valid) return {
				success: !1,
				error: t.error
			};
			let n = await this.userRepo.create(await this.prepareUserData(e));
			return this.registrationSuccess(n);
		} catch (e) {
			return D.error({ err: e }, "Register error"), e.code === "P2002" ? {
				success: !1,
				error: "El nombre de usuario ya está en uso"
			} : {
				success: !1,
				error: "Error interno del servidor: " + (e.message || String(e))
			};
		}
	}
	async changePassword(e, t, n) {
		try {
			let r = await this.userRepo.findByIdWithPassword(e);
			if (!r) return {
				success: !1,
				error: "Usuario no encontrado"
			};
			if (!await y.compare(t, r.password_hash)) return {
				success: !1,
				error: "Contraseña actual incorrecta"
			};
			let i = z(n);
			if (!i.valid) return {
				success: !1,
				error: i.error
			};
			let a = await y.genSalt(10), o = await y.hash(n, a);
			return await this.userRepo.update(e, { password_hash: o }), { success: !0 };
		} catch (e) {
			return D.error({ err: e }, "Change password error"), {
				success: !1,
				error: "Error interno del servidor"
			};
		}
	}
}, Ct = class {
	categoryRepo;
	auditLogRepo;
	constructor(e, t) {
		this.categoryRepo = e, this.auditLogRepo = t;
	}
	async getAllCategories(e) {
		return await this.categoryRepo.findAll(e);
	}
	async getCategoryById(e) {
		return await R(() => this.categoryRepo.findById(e), "Categoría", e);
	}
	async createCategory(e, t) {
		if (await this.categoryRepo.findByName(e.name)) throw new j(`La categoría "${e.name}" ya existe.`);
		let n = await this.categoryRepo.create(e);
		return await this.auditLogRepo.create({
			userId: t,
			action: "CREATE_CATEGORY",
			entity: "categories",
			entity_id: n.id
		}), n;
	}
	async updateCategory(e, t, n) {
		await R(() => this.categoryRepo.findById(e), "Categoría", e);
		let r = await this.categoryRepo.findByName(t.name);
		if (r && r.id !== e) throw new j(`La categoría "${t.name}" ya existe.`);
		let i = await this.categoryRepo.update(e, t);
		return await this.auditLogRepo.create({
			userId: n,
			action: "UPDATE_CATEGORY",
			entity: "categories",
			entity_id: e
		}), i;
	}
	async deleteCategory(e, t) {
		await R(() => this.categoryRepo.findById(e), "Categoría", e);
		let n = await this.categoryRepo.getProductCount(e);
		if (n > 0) throw new M(`No se puede eliminar la categoría porque tiene ${n} producto(s) asociado(s).`);
		return await this.categoryRepo.delete(e), await this.auditLogRepo.create({
			userId: t,
			action: "DELETE_CATEGORY",
			entity: "categories",
			entity_id: e
		}), { success: !0 };
	}
}, wt = class {
	adapter;
	constructor(e) {
		this.adapter = e;
	}
	async createBackup(e) {
		return this.adapter.createBackup(e);
	}
	async listBackups() {
		return this.adapter.listBackups();
	}
	async restoreBackup(e) {
		return this.adapter.restoreBackup(e);
	}
	async deleteBackup(e) {
		return this.adapter.deleteBackup(e);
	}
	async createScheduledBackup() {
		return this.adapter.createScheduledBackup();
	}
	async cleanupOldBackups(e) {
		return this.adapter.cleanupOldBackups(e);
	}
}, Tt = "dashboard:stats", Et = class {
	repo;
	cache;
	constructor(e, t) {
		this.repo = e, this.cache = t;
	}
	async getStats(e, t) {
		return e || t ? this.repo.getStats(e, t) : this.cache.getOrSet(Tt, () => this.repo.getStats());
	}
	async getWeeklySales(e) {
		return this.repo.getWeeklySales(e);
	}
	async getLowStockProducts(e) {
		return this.repo.getLowStockProducts(e);
	}
	async getSalesByPaymentMethod(e, t) {
		return this.repo.getSalesByPaymentMethod(e, t);
	}
	async getTopProducts(e, t, n) {
		return this.repo.getTopProducts(e, t, n);
	}
	async getTopClients(e, t, n) {
		return this.repo.getTopClients(e, t, n);
	}
	async getSalesByHour(e, t) {
		return this.repo.getSalesByHour(e, t);
	}
	async getCashRegisterSummary(e, t) {
		return this.repo.getCashRegisterSummary(e, t);
	}
	async getInventoryMetrics() {
		return this.repo.getInventoryMetrics();
	}
	invalidateCache() {
		this.cache.invalidate();
	}
}, Dt = class {
	cache = /* @__PURE__ */ new Map();
	defaultTTL;
	constructor(e = 3e4) {
		this.defaultTTL = e;
	}
	async getOrSet(e, t, n) {
		let r = Date.now(), i = n ?? this.defaultTTL, a = this.cache.get(e);
		if (a && r - a.timestamp < i) return a.data;
		let o = await t();
		return this.cache.set(e, {
			data: o,
			timestamp: r
		}), o;
	}
	invalidate(e) {
		e ? this.cache.delete(e) : this.cache.clear();
	}
	clear() {
		this.cache.clear();
	}
	get size() {
		return this.cache.size;
	}
}, Ot = class {
	pdfGenerator;
	excelGenerator;
	dashboardService;
	saleService;
	productService;
	cashRegisterService;
	settingsService;
	purchaseService;
	supplierService;
	constructor(e, t, n, r, i, a, o, s, c) {
		this.pdfGenerator = e, this.excelGenerator = t, this.dashboardService = n, this.saleService = r, this.productService = i, this.cashRegisterService = a, this.settingsService = o, this.purchaseService = s, this.supplierService = c;
	}
	async generateReport(e) {
		let t = e.format === "pdf" ? this.pdfGenerator : this.excelGenerator, n = e.title ?? this.getDefaultTitle(e.type);
		switch (e.type) {
			case "daily_sales": return this.generateSalesReport(t, e, n, !0);
			case "sales_summary": return this.generateSalesReport(t, e, n, !1);
			case "profit_summary": return this.generateProfitReport(t, e, n);
			case "inventory": return this.generateInventoryReport(t, !1, n);
			case "low_stock": return this.generateInventoryReport(t, !0, n);
			case "top_products": return this.generateTopProductsReport(t, e, n);
			case "sale_receipt": return this.generateSaleReceipt(e);
			case "cash_close": return this.generateCashCloseReport(t, e, n);
			case "purchase_invoice": return this.generatePurchaseInvoice(e);
			case "payment_receipt": return this.generatePaymentReceipt(e);
		}
	}
	async generatePurchaseInvoice(e) {
		if (!this.purchaseService) throw new A("Servicio de compras no disponible");
		if (!e.purchaseId) throw new A("Se requiere purchaseId para generar la factura de compra");
		let t = await this.purchaseService.getPurchaseInvoiceData(e.purchaseId), n = await this.settingsService.getSettings(), r = {
			...t,
			businessName: n.business_name || "INVENTARIO-POS",
			businessAddress: n.business_address || void 0,
			businessPhone: n.business_phone || void 0,
			businessTaxId: n.business_tax_id || void 0
		};
		return this.pdfGenerator.generatePurchaseInvoice(r);
	}
	async generatePaymentReceipt(e) {
		if (!this.supplierService) throw new A("Servicio de proveedores no disponible");
		if (!e.paymentIds?.length) throw new A("Se requieren paymentIds para generar el recibo de pago");
		let t = await this.supplierService.getPaymentsByIds(e.paymentIds);
		if (t.length === 0) throw new A("No se encontraron los pagos indicados");
		let n = await this.settingsService.getSettings(), r = t[0], i = await this.supplierService.getSupplierRemainingDebt(r.supplier_id), a = {
			businessName: n.business_name || "INVENTARIO-POS",
			supplierName: r.supplier?.name ?? `Proveedor #${r.supplier_id}`,
			supplierRuc: r.supplier?.ruc ?? null,
			date: /* @__PURE__ */ new Date(),
			allocations: t.map((e) => ({
				paymentId: e.id,
				purchaseId: e.purchase_id ?? 0,
				purchaseDate: e.purchase?.created_at ?? e.created_at,
				amount: Number(e.amount),
				note: e.note
			})),
			totalPaid: t.reduce((e, t) => e + Number(t.amount), 0),
			remainingDebt: i
		};
		return this.pdfGenerator.generatePaymentReceipt(a);
	}
	async generateSalesReport(e, t, n, r = !0) {
		let i = await this.saleService.getAllSales(t.startDate, t.endDate), a = await this.saleService.getSalesStats(t.startDate, t.endDate), o = await this.dashboardService.getSalesByPaymentMethod(t.startDate, t.endDate), s = o.find((e) => e.payment_method === "CASH"), c = o.find((e) => e.payment_method === "CARD"), l = {
			totalSales: a.totalSales,
			totalRevenue: a.totalRevenue,
			averageSale: a.averageSale,
			cashSales: s?._count?.id ?? 0,
			cashRevenue: s?._sum?.total ?? 0,
			cardSales: c?._count?.id ?? 0,
			cardRevenue: c?._sum?.total ?? 0
		}, u = i.map((e) => {
			let t = e.created_at instanceof Date ? e.created_at : new Date(e.created_at), n = (e.items || []).map((e) => ({
				productName: e.product?.name ?? "Producto",
				quantity: e.quantity,
				unitPrice: Number(e.unit_price),
				totalPrice: Number(e.unit_price) * e.quantity
			}));
			return {
				date: t.toLocaleDateString("es-PE"),
				invoiceNumber: e.id,
				client: e.client?.name ?? "N/A",
				clientDni: e.client?.dni ?? "",
				itemsCount: n.length,
				items: n,
				subtotal: Number(e.subtotal),
				tax: Number(e.tax_amount),
				total: Number(e.total),
				paymentMethod: e.payment_method ?? "N/A"
			};
		});
		return e.generateSalesReport(u, l, n, r);
	}
	async generateProfitReport(e, t, n) {
		let r = await this.dashboardService.getStats(t.startDate, t.endDate), i = {
			totalSales: r.totalSales,
			totalRevenue: r.totalRevenue,
			averageSale: r.averageSale
		}, a = [{
			date: `${t.startDate?.toLocaleDateString("es-PE") ?? "Inicio"} - ${t.endDate?.toLocaleDateString("es-PE") ?? "Hoy"}`,
			invoiceNumber: 0,
			client: "-",
			clientDni: "",
			itemsCount: 0,
			items: [],
			subtotal: 0,
			tax: 0,
			total: r.totalRevenue,
			paymentMethod: "-"
		}];
		return e.generateSalesReport(a, i, n);
	}
	async generateInventoryReport(e, t, n) {
		let r = await this.productService.getAllProducts(), i = await this.dashboardService.getInventoryMetrics(), a = (t ? r.filter((e) => e.stock <= (e.min_stock ?? 5) || e.stock === 0) : r).map((e) => ({
			sku: e.sku,
			name: e.name,
			category: e.category?.name ?? "Sin categoría",
			stock: e.stock,
			minStock: e.min_stock,
			purchasePrice: Number(e.price_purchase),
			salePrice: Number(e.price_sale),
			status: e.stock === 0 ? "out" : e.min_stock !== null && e.stock <= e.min_stock ? "low" : "ok"
		}));
		return e.generateInventoryReport(a, i, n);
	}
	async generateTopProductsReport(e, t, n) {
		let r = await this.dashboardService.getTopProducts(50, t.startDate, t.endDate), i = await this.dashboardService.getInventoryMetrics(), a = r.map((e) => ({
			sku: e.product_sku,
			name: e.product_name,
			category: e.category,
			stock: e.total_quantity,
			minStock: null,
			purchasePrice: 0,
			salePrice: e.avg_price,
			status: "ok"
		}));
		return e.generateInventoryReport(a, i, n);
	}
	async generateSaleReceipt(e) {
		if (!e.saleId) throw new A("Se requiere saleId para generar un comprobante");
		let t = await this.saleService.getSaleDetails(e.saleId), n = await this.settingsService.getSettings(), r = (t.items || []).map((e) => ({
			quantity: e.quantity,
			productName: e.product?.name ?? "Producto",
			unitPrice: Number(e.unit_price),
			totalPrice: Number(e.unit_price) * e.quantity,
			discountName: e.discount_name ?? null,
			discountAmount: e.discount_amount == null ? null : Number(e.discount_amount),
			finalPrice: e.final_unit_price == null ? null : Number(e.final_unit_price) * e.quantity
		})), i = await this.settingsService.getTaxSettings(), a = {
			saleId: t.id,
			businessName: n.business_name || "INVENTARIO-POS",
			businessAddress: n.business_address || "",
			businessPhone: n.business_phone || "",
			businessTaxId: n.business_tax_id || "",
			ticketFooter: n.ticket_footer || "Gracias por su compra",
			logoBase64: n.business_logo || void 0,
			clientName: t.client?.name ?? "Cliente General",
			clientDni: t.client?.dni ?? "",
			clientTaxId: t.client?.tax_id ?? null,
			createdAt: t.created_at,
			paymentMethod: t.payment_method ?? "CASH",
			items: r,
			subtotal: Number(t.subtotal),
			discountTotal: t.discount_total == null ? void 0 : Number(t.discount_total),
			taxAmount: Number(t.tax_amount),
			taxType: i.taxType || "iva",
			taxRate: i.taxRate || 0,
			total: Number(t.total)
		};
		return this.pdfGenerator.generateSaleReceipt(a);
	}
	async generateCashCloseReport(e, t, n) {
		if (!t.registerId) throw new A("Se requiere registerId para generar reporte de cierre");
		let r = await this.cashRegisterService.getRegisterDetails(t.registerId), i = await this.settingsService.getSettings(), a = r.sales?.filter((e) => e.payment_method === "CASH").reduce((e, t) => e + Number(t.total), 0) ?? 0, o = r.sales?.filter((e) => e.payment_method === "CARD").reduce((e, t) => e + Number(t.total), 0) ?? 0, s = Number(r.opening_amount) + Number(r.total_sales), c = {
			registerId: r.id,
			openDate: r.opened_at,
			closeDate: r.closed_at || r.updated_at,
			openingAmount: Number(r.opening_amount),
			totalSales: Number(r.total_sales),
			cashSales: a,
			cardSales: o,
			salesCount: r.sales?.length ?? 0,
			expectedCash: s,
			realCash: Number(r.closing_amount) || s,
			difference: Number(r.difference) || 0,
			status: r.status || "PERFECT",
			businessName: i.business_name || "INVENTARIO-POS"
		};
		return e.generateCashCloseReport(c);
	}
	getDefaultTitle(e) {
		return {
			daily_sales: "Reporte de Ventas del Día",
			sales_summary: "Resumen de Ventas",
			profit_summary: "Reporte de Ganancias",
			inventory: "Reporte de Inventario",
			low_stock: "Productos con Stock Bajo",
			top_products: "Productos Más Vendidos",
			sale_receipt: "Comprobante de Venta",
			cash_close: "Reporte de Cierre de Caja",
			purchase_invoice: "Factura de Compra",
			payment_receipt: "Recibo de Pago a Proveedor"
		}[e] ?? "Reporte";
	}
}, kt = "scheduler_", At = class {
	reportService;
	backupService;
	dailyTimer = null;
	weeklyTimer = null;
	statePath;
	constructor(e, t) {
		this.reportService = e, this.backupService = t, this.statePath = w(process.cwd(), "scheduler-state.json");
	}
	start() {
		D.info("Starting scheduled tasks"), this.scheduleDailyReport(), this.scheduleWeeklyReport(), this.scheduleDailyBackup();
	}
	stop() {
		this.dailyTimer && clearInterval(this.dailyTimer), this.weeklyTimer && clearInterval(this.weeklyTimer), D.info("Stopped scheduled tasks");
	}
	getReportsDir() {
		let e = w(t.isPackaged ? t.getPath("userData") : process.cwd(), "reports");
		return x(e) || te(e, { recursive: !0 }), e;
	}
	saveReportPdf(e, t) {
		let n = w(this.getReportsDir(), e);
		return C(n, t), n;
	}
	scheduleDailyReport() {
		let e = async () => {
			try {
				let e = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
				if (this.getLastRun("daily_report") === e) return;
				D.info("Generating daily report");
				let t = /* @__PURE__ */ new Date();
				t.setHours(0, 0, 0, 0);
				let n = await this.reportService.generateReport({
					type: "daily_sales",
					format: "pdf",
					startDate: t,
					endDate: /* @__PURE__ */ new Date(),
					title: `Reporte Diario - ${(/* @__PURE__ */ new Date()).toLocaleDateString("es-PE")}`
				}), r = this.saveReportPdf(`reporte-diario-${e}.pdf`, n);
				this.setLastRun("daily_report", e), D.info({ filePath: r }, "Daily report saved");
			} catch (e) {
				D.error({ err: e }, "Error generating daily report");
			}
		};
		e(), this.dailyTimer = setInterval(e, 3600 * 1e3);
	}
	scheduleWeeklyReport() {
		let e = async () => {
			try {
				let e = /* @__PURE__ */ new Date(), t = this.getWeekNumber(e);
				if (this.getLastRun("weekly_report") === String(t)) return;
				let n = new Date(e);
				n.setDate(e.getDate() - e.getDay()), n.setHours(0, 0, 0, 0), D.info("Generating weekly report");
				let r = await this.reportService.generateReport({
					type: "sales_summary",
					format: "pdf",
					startDate: n,
					endDate: e,
					title: `Reporte Semanal - Semana ${t}`
				}), i = this.saveReportPdf(`reporte-semanal-semana-${t}.pdf`, r);
				this.setLastRun("weekly_report", String(t)), D.info({ filePath: i }, "Weekly report saved");
			} catch (e) {
				D.error({ err: e }, "Error generating weekly report");
			}
		};
		e(), this.weeklyTimer = setInterval(e, 360 * 60 * 1e3);
	}
	scheduleDailyBackup() {
		let e = async () => {
			try {
				let e = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
				if (this.getLastRun("daily_backup") === e) return;
				D.info("Creating daily backup"), await this.backupService.createBackup(`auto-${e}`), this.setLastRun("daily_backup", e), D.info("Daily backup created");
			} catch (e) {
				D.error({ err: e }, "Error creating daily backup");
			}
		};
		e(), setInterval(e, 3600 * 1e3);
	}
	getLastRun(e) {
		try {
			return x(this.statePath) ? JSON.parse(S(this.statePath, "utf-8"))[kt + e] ?? "" : "";
		} catch {
			return "";
		}
	}
	setLastRun(e, t) {
		try {
			let n = {};
			x(this.statePath) && (n = JSON.parse(S(this.statePath, "utf-8"))), n[kt + e] = t, C(this.statePath, JSON.stringify(n, null, 2));
		} catch {}
	}
	getWeekNumber(e) {
		let t = new Date(e.getFullYear(), 0, 1), n = e.getTime() - t.getTime();
		return Math.ceil((n / 864e5 + t.getDay() + 1) / 7);
	}
}, jt = class {
	discountRepo;
	constructor(e) {
		this.discountRepo = e;
	}
	async getAllDiscounts(e) {
		return this.discountRepo.findAll(e);
	}
	async getDiscountById(e) {
		let t = await this.discountRepo.findById(e);
		if (!t) throw new k("Descuento");
		return t;
	}
	async createDiscount(e, t = 1) {
		return {
			success: !0,
			id: (await this.discountRepo.create(e)).id
		};
	}
	async updateDiscount(e, t) {
		return await this.getDiscountById(e), {
			success: !0,
			discount: await this.discountRepo.update(e, t)
		};
	}
	async deleteDiscount(e) {
		return await this.getDiscountById(e), await this.discountRepo.delete(e), { success: !0 };
	}
	async getApplicableDiscounts(e, t) {
		return this.discountRepo.findApplicableToProduct(e, t);
	}
	calculateDiscount(e, t, n) {
		let r = N.create(e.price_sale).multiply(n), i;
		if (t.type === "PERCENTAGE") i = Je.create(t.value).apply(r);
		else {
			let e = N.create(t.value);
			i = e.isGreaterThan(r) ? r : e;
		}
		return {
			finalUnitPrice: r.subtract(i).multiply(1 / n).toNumber(),
			discountAmount: i.toNumber()
		};
	}
}, Mt = class {
	productRepo;
	supplierRepo;
	cashRegisterRepo;
	constructor(e, t, n) {
		this.productRepo = e, this.supplierRepo = t, this.cashRegisterRepo = n;
	}
	async getSummary() {
		try {
			let [e, t, n, r] = await Promise.all([
				this.cashRegisterRepo.getTotalInflow(),
				this.supplierRepo.getTotalPaid(),
				this.supplierRepo.getAccountsPayable(),
				this.productRepo.getInventoryValuation()
			]), i = (e) => Math.round(e * 100) / 100;
			return {
				cashPosition: {
					total_inflow: i(e),
					paid_to_suppliers: i(t),
					available: i(e - t)
				},
				total_debt: i(n.reduce((e, t) => e + t.total_owed, 0)),
				payables: n,
				projection: {
					units_in_stock: r.units_in_stock,
					inventory_cost_value: r.cost_value,
					potential_revenue: r.potential_revenue,
					projected_gross_profit: i(r.potential_revenue - r.cost_value)
				}
			};
		} catch (e) {
			throw D.error("Get accounting summary error:", e), e;
		}
	}
};
//#endregion
//#region src/backend/di/container.ts
function Nt(e) {
	let t = new ge(e), n = new _e(e), r = new ve(e), i = new ye(e), a = new be(e), o = new xe(e), s = new Pe(e), c = new Fe(e), l = new Ie(e), u = new Le(e), d = new Re(e), f = new ze(e), p = new Dt(), m = new Ue(), h = new We(), g = new Ge(), _ = new Et(d, p), v = new Ke(t, l, u, o), y = new qe(n, u), b = new Xe(i, u), ee = new $e(s), x = new ot(c, u), te = new St(c), S = new Ze(a, u, i), C = new Qe(o, a, t, u), ne = new jt(f), w = new Ye(r, t, n, i, s, u, f, _), T = new wt(m), E = new Ct(l, u), re = new Ot(h, g, _, w, v, b, ee, C, S);
	return {
		prisma: e,
		userRepo: c,
		productService: v,
		clientService: y,
		saleService: w,
		cashRegisterService: b,
		settingsService: ee,
		userService: x,
		authService: te,
		supplierService: S,
		purchaseService: C,
		categoryService: E,
		dashboardService: _,
		backupService: T,
		reportService: re,
		schedulerService: new At(re, T),
		discountService: ne,
		accountingService: new Mt(t, a, i),
		cacheService: p
	};
}
//#endregion
//#region src/backend/di/registry.ts
var Pt = null;
function Ft() {
	if (!Pt) throw Error("Container not initialized");
	return Pt;
}
function It(e) {
	Pt = e;
}
//#endregion
//#region src/backend/utils/ipcWrapper.ts
function Lt(e) {
	return e instanceof u ? {
		success: !1,
		message: "Error de validación: " + e.issues.map((e) => e.message).join(", "),
		errors: e.issues.map((e) => `${e.path.join(".")}: ${e.message}`),
		code: "VALIDATION"
	} : e instanceof O ? {
		success: !1,
		message: e.message,
		code: e.code,
		errors: e instanceof A ? e.errors : void 0
	} : (D.error({ err: e }, "Unhandled IPC Error"), {
		success: !1,
		message: "Ocurrió un error inesperado en el sistema",
		code: "INTERNAL"
	});
}
function B(e, t = "Error interno") {
	return D.error({ err: e }, `[SafeHandler] Error: ${t}`), {
		success: !1,
		message: t
	};
}
function V(e, t) {
	return async (n, ...r) => {
		try {
			if (t && r.length > 0) {
				let e = t.safeParse(r[0]);
				if (!e.success) return {
					success: !1,
					message: "Error de validación: " + e.error.issues.map((e) => e.message).join(", "),
					errors: e.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`),
					code: "VALIDATION"
				};
				r[0] = e.data;
			}
			let n = await e(...r);
			return n && typeof n == "object" && "success" in n ? n : {
				success: !0,
				data: n
			};
		} catch (e) {
			return Lt(e);
		}
	};
}
function Rt(e) {
	return Lt(e instanceof Error ? e : Error(String(e)));
}
//#endregion
//#region src/backend/auth/session.ts
var zt = null;
function Bt(e) {
	zt = e;
}
function H() {
	return zt;
}
function Vt() {
	zt = null;
}
//#endregion
//#region src/backend/auth/authorize.ts
var U = class extends O {
	code = "UNAUTHORIZED";
	constructor() {
		super("No autenticado");
	}
}, W = class extends O {
	code = "FORBIDDEN";
	constructor(e) {
		super(`Acceso denegado. Se requiere rol: ${e.join(" o ")}`);
	}
};
function G(...e) {
	return function(t) {
		return (async (...n) => {
			let r = H();
			if (!r) throw new U();
			if (!e.includes(r.role)) throw new W(e);
			return t(...n);
		});
	};
}
//#endregion
//#region src/backend/ipc/shared.ts
var K = new Proxy({}, { get(e, t) {
	return Ft()[t];
} });
function Ht(e, t) {
	let n = G(...e)(t);
	return (async (...e) => {
		try {
			return await n(...e);
		} catch (e) {
			return Rt(e);
		}
	});
}
var q = (e) => Ht(["ADMIN", "VENDEDOR"], e), J = (e) => Ht(["ADMIN"], e);
function Y() {
	let e = H();
	if (!e) throw new U();
	return e.id;
}
//#endregion
//#region src/backend/ipc/accountingHandlers.ts
function Ut() {
	r.handle("accounting:getSummary", q(async () => {
		try {
			let e = H();
			if (!e) throw new U();
			if (e.role !== "ADMIN") throw new W(["ADMIN"]);
			return await K.accountingService.getSummary();
		} catch (e) {
			return D.error("[Accounting] getSummary error:", e), B(e, "Error al obtener resumen contable");
		}
	}));
}
//#endregion
//#region src/backend/ipc/administrationHandlers.ts
function Wt() {
	r.handle("users:getAll", J(async () => {
		try {
			return await G("ADMIN")(async () => await K.userService.getAllUsers())();
		} catch (e) {
			return D.error("[Users] getAll error:", e), B(e, "Error al obtener usuarios");
		}
	})), r.handle("users:getById", J(async (e, t) => {
		try {
			return await G("ADMIN")(async () => await K.userService.getUserById(t))();
		} catch (e) {
			return D.error("[Users] getById error:", e), B(e, "Error al obtener usuario");
		}
	})), r.handle("users:create", V(G("ADMIN")((e) => K.userService.createUser(e, Y())), je)), r.handle("users:update", V(G("ADMIN")(async (e, t) => {
		let n = je.partial().parse(t);
		return await K.userService.updateUser(e, n, Y());
	}))), r.handle("users:delete", V(G("ADMIN")((e) => K.userService.deleteUser(e, Y())))), r.handle("users:changePassword", V(G("ADMIN")((e, t) => K.userService.changePassword(e, t, Y())))), r.handle("suppliers:getAll", q(async (e, t) => {
		try {
			return await K.supplierService.getAllSuppliers(t);
		} catch {
			return [];
		}
	})), r.handle("suppliers:getById", q(async (e, t) => {
		try {
			return await K.supplierService.getSupplierById(t);
		} catch {
			return null;
		}
	})), r.handle("suppliers:create", V(G("ADMIN")((e) => K.supplierService.createSupplier(e, Y())), Oe)), r.handle("suppliers:update", V(G("ADMIN")(async (e, t) => {
		let n = Oe.partial().parse(t);
		return await K.supplierService.updateSupplier(e, n, Y());
	}))), r.handle("suppliers:delete", V(G("ADMIN")((e) => K.supplierService.deleteSupplier(e, Y())))), r.handle("suppliers:getAccountsPayable", q(async () => {
		try {
			return await K.supplierService.getAccountsPayable();
		} catch (e) {
			return D.error("[Suppliers] getAccountsPayable error:", e), {
				payables: [],
				cashPosition: {
					total_inflow: 0,
					paid_to_suppliers: 0,
					available: 0
				}
			};
		}
	})), r.handle("suppliers:getDebt", q(async (e, t) => {
		try {
			return await K.supplierService.getSupplierDebt(t);
		} catch (e) {
			return D.error("[Suppliers] getDebt error:", e), null;
		}
	})), r.handle("suppliers:getPayments", q(async (e, t) => {
		try {
			return await K.supplierService.getSupplierPayments(t);
		} catch (e) {
			return D.error("[Suppliers] getPayments error:", e), [];
		}
	})), r.handle("suppliers:pay", V(G("ADMIN")((e, t, n) => K.supplierService.paySupplier(e, t, Y(), n)))), r.handle("purchases:getAll", J(async (e, t, n) => {
		try {
			return await K.purchaseService.getAllPurchases(t, n);
		} catch {
			return [];
		}
	})), r.handle("purchases:getById", J(async (e, t) => {
		try {
			return await K.purchaseService.getPurchaseById(t);
		} catch {
			return null;
		}
	})), r.handle("purchases:create", V(G("ADMIN")((e) => K.purchaseService.createPurchase(e, Y())), Ae)), r.handle("purchases:receive", V(G("ADMIN")((e) => K.purchaseService.receivePurchase(e, Y())))), r.handle("purchases:cancel", V(G("ADMIN")((e) => K.purchaseService.cancelPurchase(e, Y())))), r.handle("purchases:updatePaymentStatus", V(G("ADMIN")((e, t) => K.purchaseService.updatePaymentStatus(e, t)))), r.handle("backup:create", V(G("ADMIN")((e) => K.backupService.createBackup(e)))), r.handle("backup:list", J(async () => {
		try {
			return await K.backupService.listBackups();
		} catch (e) {
			return D.error("[IPC] Error listing backups:", e), [];
		}
	})), r.handle("backup:restore", V(G("ADMIN")((e) => K.backupService.restoreBackup(e)))), r.handle("backup:delete", V(G("ADMIN")((e) => K.backupService.deleteBackup(e))));
}
//#endregion
//#region src/backend/ipc/authSetupHandlers.ts
function Gt() {
	r.handle("auth:login", async (e, t, n) => {
		try {
			let e = await K.authService.login(t, n);
			return e.success && e.user && Bt({
				id: e.user.id,
				username: e.user.username,
				role: e.user.role
			}), e;
		} catch (e) {
			return D.error("[Auth] Login error:", e), B(e, "Error de autenticación");
		}
	}), r.handle("auth:logout", async () => (Vt(), { success: !0 })), r.handle("auth:checkSession", async () => {
		let e = H();
		return {
			authenticated: !!e,
			user: e
		};
	}), r.handle("auth:getSecurityQuestion", async (e, t) => {
		try {
			return await K.authService.getSecurityQuestion(t);
		} catch (e) {
			return B(e, "Error al obtener pregunta de seguridad");
		}
	}), r.handle("auth:verifySecurityAnswer", async (e, t, n) => {
		try {
			return await K.authService.verifySecurityAnswer(t, n);
		} catch (e) {
			return B(e, "Error al verificar respuesta");
		}
	}), r.handle("auth:resetPassword", async (e, t, n) => {
		try {
			return await K.authService.resetPassword(t, n);
		} catch (e) {
			return B(e, "Error al restablecer contraseña");
		}
	}), r.handle("auth:setSecurityQuestion", V(G("ADMIN")(async (e, t, n, r) => await K.authService.setSecurityQuestion(t, n, r)))), r.handle("setup:status", async () => {
		try {
			return { needsSetup: await K.userRepo.count() === 0 };
		} catch (e) {
			return D.error("[Setup] Status error:", e), { needsSetup: !0 };
		}
	}), r.handle("setup:complete", async (e, t) => {
		try {
			let e = await K.authService.registerInitialAdmin({
				username: t.user.username,
				password: t.user.password,
				role: "ADMIN",
				security_question: t.user.security_question,
				security_answer: t.user.security_answer
			});
			if (!e.success || !e.user) return {
				success: !1,
				message: e.error || "Error al crear el usuario"
			};
			let n = e.user;
			D.info({ userId: n.id }, "User created during setup"), Bt({
				id: n.id,
				username: n.username,
				role: n.role
			});
			try {
				await K.settingsService.updateSettings(t.settings), D.info({ settings: Object.keys(t.settings) }, "Settings saved during setup");
			} catch (e) {
				return D.error({
					err: e,
					settings: Object.keys(t.settings)
				}, "[Setup] Settings save error"), {
					success: !1,
					message: "Error al guardar la configuración del negocio: " + (e?.message || String(e))
				};
			}
			return {
				success: !0,
				user: n
			};
		} catch (e) {
			return D.error({ err: e }, "[Setup] Complete error"), B(e, "Error durante la configuración inicial");
		}
	});
}
//#endregion
//#region src/backend/ipc/catalogHandlers.ts
function Kt() {
	r.handle("clients:getAll", q(async (e, t) => {
		try {
			return await K.clientService.getAllClients(t);
		} catch (e) {
			return D.error("[Clients] getAll error:", e), B(e, "Error al obtener clientes");
		}
	})), r.handle("clients:getById", q(async (e, t) => {
		try {
			return await K.clientService.getClientById(t);
		} catch (e) {
			return D.error("[Clients] getById error:", e), B(e, "Error al obtener cliente");
		}
	})), r.handle("clients:create", V(q((e) => K.clientService.createClient(e, Y())), Ee)), r.handle("clients:update", V(q((e, t) => K.clientService.updateClient(e, t, Y())))), r.handle("clients:delete", J(async (e, t) => {
		try {
			return await K.clientService.deleteClient(t, Y());
		} catch (e) {
			return D.error("[Clients] delete error:", e), B(e, "Error al eliminar cliente");
		}
	})), r.handle("products:getAll", q(async (e, t, n) => {
		try {
			return await K.productService.getAllProducts(t, n);
		} catch (e) {
			return D.error("[Products] getAll error:", e), B(e, "Error al obtener productos");
		}
	})), r.handle("products:getById", q(async (e, t) => {
		try {
			return await K.productService.getProductById(t);
		} catch (e) {
			return D.error("[Products] getById error:", e), B(e, "Error al obtener producto");
		}
	})), r.handle("products:getLowStock", q(async () => {
		try {
			return await K.dashboardService.getLowStockProducts(50);
		} catch (e) {
			return D.error("Get low stock products error:", e), [];
		}
	})), r.handle("products:create", V(J((e) => K.productService.createProduct(e, Y())), Se)), r.handle("products:update", V(J((e, t) => K.productService.updateProduct(e, t, Y())))), r.handle("products:delete", J(async (e, t) => {
		try {
			return await K.productService.deleteProduct(t, Y());
		} catch (e) {
			return D.error("[Products] delete error:", e), B(e, "Error al eliminar producto");
		}
	})), r.handle("products:addStock", J(async (e, t, n, r, i) => {
		try {
			let e = i ?? (typeof r == "string" ? r : void 0);
			return await K.productService.addStock(t, n, Y(), e);
		} catch (e) {
			return D.error("[Products] addStock error:", e), B(e, "Error al añadir stock");
		}
	})), r.handle("products:removeStock", J(async (e, t, n, r, i) => {
		try {
			let e = i ?? (typeof r == "string" ? r : void 0);
			return await K.productService.removeStock(t, n, Y(), e);
		} catch (e) {
			return D.error("[Products] removeStock error:", e), B(e, "Error al reducir stock");
		}
	})), r.handle("products:getMovements", q(async (e, t, n) => {
		try {
			return await K.productService.getInventoryMovements(t, n);
		} catch (e) {
			return D.error("[Products] getMovements error:", e), B(e, "Error al obtener movimientos");
		}
	})), r.handle("discounts:getAll", q(async (e, t) => {
		try {
			if (!H()) throw new U();
			return await K.discountService.getAllDiscounts(t);
		} catch (e) {
			return D.error("[Discounts] getAll error:", e), B(e, "Error al obtener descuentos");
		}
	})), r.handle("discounts:getById", q(async (e, t) => {
		try {
			if (!H()) throw new U();
			return await K.discountService.getDiscountById(t);
		} catch (e) {
			return D.error("[Discounts] getById error:", e), B(e, "Error al obtener descuento");
		}
	})), r.handle("discounts:create", V(G("ADMIN")(async (e) => {
		let t = Me.parse(e);
		return await K.discountService.createDiscount(t);
	}))), r.handle("discounts:update", V(G("ADMIN")(async (e, t) => {
		let n = Me.partial().parse(t);
		return await K.discountService.updateDiscount(e, n);
	}))), r.handle("discounts:delete", V(G("ADMIN")(async (e) => await K.discountService.deleteDiscount(e)))), r.handle("discounts:getApplicable", q(async (e, t, n) => {
		try {
			if (!H()) throw new U();
			return await K.discountService.getApplicableDiscounts(t, n);
		} catch (e) {
			return D.error("[Discounts] getApplicable error:", e), [];
		}
	})), r.handle("categories:getAll", q(async (e, t) => await K.categoryService.getAllCategories(t))), r.handle("categories:getById", q(async (e, t) => {
		try {
			return await K.categoryService.getCategoryById(t);
		} catch (e) {
			return D.error("[Categories] getById error:", e), B(e, "Error al obtener categoría");
		}
	})), r.handle("categories:create", V(G("ADMIN")(async (e) => await K.categoryService.createCategory(e, Y())), De)), r.handle("categories:update", V(G("ADMIN")(async (e, t) => {
		let n = De.parse(t);
		return await K.categoryService.updateCategory(e, n, Y());
	}))), r.handle("categories:delete", V(G("ADMIN")(async (e) => await K.categoryService.deleteCategory(e, Y())))), r.handle("movements:getAll", J(async () => {
		try {
			let e = H();
			if (!e) throw new U();
			if (e.role !== "ADMIN") throw new W(["ADMIN"]);
			return await K.prisma.inventoryMovement.findMany({
				include: { product: { select: {
					id: !0,
					name: !0,
					sku: !0
				} } },
				orderBy: { created_at: "desc" },
				take: 500
			});
		} catch {
			return [];
		}
	}));
}
//#endregion
//#region src/backend/ipc/reportHandlers.ts
function qt() {
	r.handle("reports:generate", V(G("ADMIN")(async (e) => {
		let t = e.startDate ? new Date(e.startDate) : void 0, r;
		e.endDate ? (r = new Date(e.endDate), r.setHours(23, 59, 59, 999)) : t && (r = new Date(t), r.setHours(23, 59, 59, 999));
		let i = {
			...e,
			startDate: t,
			endDate: r
		}, a = await K.reportService.generateReport(i), o = i.format === "pdf" ? "pdf" : "xlsx", { filePath: s, canceled: c } = await n.showSaveDialog({
			defaultPath: `${i.type}-${Date.now()}.${o}`,
			filters: i.format === "pdf" ? [{
				name: "PDF",
				extensions: ["pdf"]
			}] : [{
				name: "Excel",
				extensions: ["xlsx"]
			}]
		});
		return c || !s ? {
			success: !1,
			message: "Cancelado por el usuario"
		} : (await E.writeFile(s, a), {
			success: !0,
			path: s
		});
	}))), r.handle("reports:generateReceipt", V(G("ADMIN")(async (e) => {
		let t = {
			type: "sale_receipt",
			format: "pdf",
			saleId: e
		}, r = await K.reportService.generateReport(t), { filePath: i, canceled: a } = await n.showSaveDialog({
			defaultPath: `comprobante-${e}-${Date.now()}.pdf`,
			filters: [{
				name: "PDF",
				extensions: ["pdf"]
			}]
		});
		return a || !i ? {
			success: !1,
			message: "Cancelado por el usuario"
		} : (await E.writeFile(i, r), {
			success: !0,
			path: i
		});
	}))), r.handle("reports:generateCashClose", V(G("ADMIN")(async (e) => {
		let t = {
			type: "cash_close",
			format: "pdf",
			registerId: e
		}, r = await K.reportService.generateReport(t), { filePath: i, canceled: a } = await n.showSaveDialog({
			defaultPath: `cierre-caja-${e}-${Date.now()}.pdf`,
			filters: [{
				name: "PDF",
				extensions: ["pdf"]
			}]
		});
		return a || !i ? {
			success: !1,
			message: "Cancelado por el usuario"
		} : (await E.writeFile(i, r), {
			success: !0,
			path: i
		});
	}))), r.handle("reports:generatePurchaseInvoice", V(G("ADMIN")(async (e) => {
		let t = {
			type: "purchase_invoice",
			format: "pdf",
			purchaseId: e
		}, r = await K.reportService.generateReport(t), { filePath: i, canceled: a } = await n.showSaveDialog({
			defaultPath: `factura-compra-${e}-${Date.now()}.pdf`,
			filters: [{
				name: "PDF",
				extensions: ["pdf"]
			}]
		});
		return a || !i ? {
			success: !1,
			message: "Cancelado por el usuario"
		} : (await E.writeFile(i, r), {
			success: !0,
			path: i
		});
	}))), r.handle("reports:generatePaymentReceipt", V(G("ADMIN")(async (e) => {
		let t = {
			type: "payment_receipt",
			format: "pdf",
			paymentIds: e
		}, r = await K.reportService.generateReport(t), { filePath: i, canceled: a } = await n.showSaveDialog({
			defaultPath: `recibo-pago-${Date.now()}.pdf`,
			filters: [{
				name: "PDF",
				extensions: ["pdf"]
			}]
		});
		return a || !i ? {
			success: !1,
			message: "Cancelado por el usuario"
		} : (await E.writeFile(i, r), {
			success: !0,
			path: i
		});
	})));
}
//#endregion
//#region src/backend/ipc/salesCashHandlers.ts
function Jt() {
	r.handle("cash:getOpen", q(async () => {
		try {
			return await K.cashRegisterService.getOpenRegister();
		} catch {
			return null;
		}
	})), r.handle("cash:getAll", J(async (e, t, n) => {
		try {
			let e = H();
			if (!e) throw new U();
			if (e.role !== "ADMIN") throw new W(["ADMIN"]);
			return await K.cashRegisterService.getAllRegisters(t, n);
		} catch (e) {
			return D.error("[Cash] getAll error:", e), B(e, "Error al obtener cajas");
		}
	})), r.handle("cash:getDetails", J(async (e, t) => {
		try {
			let e = H();
			if (!e) throw new U();
			if (e.role !== "ADMIN") throw new W(["ADMIN"]);
			return await K.cashRegisterService.getRegisterDetails(t);
		} catch (e) {
			return D.error("[Cash] getDetails error:", e), B(e, "Error al obtener detalles de caja");
		}
	})), r.handle("cash:getDailySummary", J(async (e, t) => {
		try {
			let e = H();
			if (!e) throw new U();
			if (e.role !== "ADMIN") throw new W(["ADMIN"]);
			return await K.cashRegisterService.getDailySummary(t);
		} catch (e) {
			return D.error("[Cash] getDailySummary error:", e), B(e, "Error al obtener resumen del día");
		}
	})), r.handle("cash:open", V(G("ADMIN")((e) => K.cashRegisterService.openRegister(e, Y())))), r.handle("cash:close", V(G("ADMIN")((e, t) => K.cashRegisterService.closeRegister(e, t, Y())))), r.handle("sales:getAll", q(async (e, t, n, r, i) => {
		try {
			return await K.saleService.getAllSales(t, n, r, i);
		} catch (e) {
			return D.error("[Sales] getAll error:", e), B(e, "Error al obtener ventas");
		}
	})), r.handle("sales:getToday", q(async () => {
		try {
			return await K.saleService.getTodaySales();
		} catch (e) {
			return D.error("[Sales] getToday error:", e), B(e, "Error al obtener ventas del día");
		}
	})), r.handle("sales:getLast", q(async () => {
		try {
			return await K.saleService.getLastSale();
		} catch (e) {
			return D.error("[Sales] getLast error:", e), null;
		}
	})), r.handle("sales:getStats", q(async (e, t, n) => {
		try {
			return await K.saleService.getSalesStats(t, n);
		} catch (e) {
			return D.error("[Sales] getStats error:", e), B(e, "Error al obtener estadísticas");
		}
	})), r.handle("sales:getDetails", q(async (e, t) => {
		try {
			return await K.saleService.getSaleDetails(t);
		} catch (e) {
			return D.error("[Sales] getDetails error:", e), B(e, "Error al obtener detalles de venta");
		}
	})), r.handle("sales:register", V(q(async (e, t) => K.saleService.registerSale(e, t, Y())), we.omit({ items: !0 }))), r.handle("sales:cancel", J(async (e, t) => {
		try {
			return await K.saleService.cancelSale(t, Y());
		} catch (e) {
			return D.error("[Sales] cancel error:", e), B(e, "Error al cancelar venta");
		}
	}));
}
//#endregion
//#region src/backend/ipc/settingsHandlers.ts
function Yt() {
	r.handle("settings:getAll", q(async () => {
		try {
			return await K.settingsService.getSettings();
		} catch (e) {
			return D.error("[Settings] getAll error:", e), B(e, "Error al obtener configuración");
		}
	})), r.handle("settings:update", J(async (e, t) => {
		try {
			let e = H();
			if (!e) throw new U();
			if (e.role !== "ADMIN") throw new W(["ADMIN"]);
			let n = Ne.safeParse(t);
			return n.success ? (await K.settingsService.updateSettings(n.data), D.info("Settings saved successfully"), { success: !0 }) : {
				success: !1,
				message: "Error de validación: " + n.error.issues.map((e) => e.message).join(", ")
			};
		} catch (e) {
			return D.error({
				err: e,
				settings: Object.keys(t)
			}, "[Settings] update error"), B(e, "Error al guardar configuración");
		}
	})), r.handle("settings:getTax", q(async () => {
		try {
			return await K.settingsService.getTaxSettings();
		} catch (e) {
			return D.error("[Settings] getTax error:", e), B(e, "Error al obtener configuración de impuestos");
		}
	})), r.handle("settings:updateTax", J(async (e, t, n, r) => {
		try {
			let e = H();
			if (!e) throw new U();
			if (e.role !== "ADMIN") throw new W(["ADMIN"]);
			return await K.settingsService.updateTaxSettings(t, n, r);
		} catch (e) {
			return D.error({ err: e }, "[Settings] updateTax error"), B(e, "Error al guardar configuración de impuestos");
		}
	}));
}
//#endregion
//#region src/backend/ipc/systemHandlers.ts
function Xt() {
	r.handle("dialog:showConfirm", async (e, t) => (await n.showMessageBox({
		type: "question",
		buttons: ["Sí", "No"],
		defaultId: 0,
		cancelId: 1,
		title: t.title || "Confirmación",
		message: t.message
	})).response === 0), r.handle("health:check", async () => {
		try {
			return await K.prisma.$queryRaw`SELECT 1`, {
				success: !0,
				database: "connected",
				timestamp: (/* @__PURE__ */ new Date()).toISOString()
			};
		} catch (e) {
			return D.error("[Health] Database check failed:", e), {
				success: !1,
				database: "disconnected",
				timestamp: (/* @__PURE__ */ new Date()).toISOString()
			};
		}
	}), r.handle("dashboard:getStats", J(async (e, t, n) => {
		try {
			return await K.dashboardService.getStats(t, n);
		} catch (e) {
			return D.error("[Dashboard] getStats error:", e), B(e, "Error al obtener estadísticas del dashboard");
		}
	})), r.handle("dashboard:getWeeklySales", J(async (e, t) => {
		try {
			return await K.dashboardService.getWeeklySales(t);
		} catch (e) {
			return D.error("[Dashboard] getWeeklySales error:", e), [];
		}
	})), r.handle("dashboard:getLowStock", q(async (e, t) => {
		try {
			return await K.dashboardService.getLowStockProducts(t || 50);
		} catch (e) {
			return D.error("[Dashboard] getLowStock error:", e), [];
		}
	})), r.handle("dashboard:getSalesByPayment", J(async (e, t, n) => {
		try {
			return await K.dashboardService.getSalesByPaymentMethod(t, n);
		} catch (e) {
			return D.error("[Dashboard] getSalesByPayment error:", e), [];
		}
	})), r.handle("dashboard:getTopProducts", J(async (e, t, n, r) => {
		try {
			return await K.dashboardService.getTopProducts(t, n, r);
		} catch (e) {
			return D.error("[Dashboard] getTopProducts error:", e), [];
		}
	})), r.handle("dashboard:getTopClients", J(async (e, t, n, r) => {
		try {
			return await K.dashboardService.getTopClients(t, n, r);
		} catch (e) {
			return D.error("[Dashboard] getTopClients error:", e), [];
		}
	})), r.handle("dashboard:getSalesByHour", J(async (e, t, n) => {
		try {
			return await K.dashboardService.getSalesByHour(t, n);
		} catch (e) {
			return D.error("[Dashboard] getSalesByHour error:", e), [];
		}
	})), r.handle("dashboard:getCashSummary", J(async (e, t, n) => {
		try {
			return await K.dashboardService.getCashRegisterSummary(t, n);
		} catch (e) {
			return D.error("[Dashboard] getCashSummary error:", e), B(e, "Error al obtener resumen de caja");
		}
	})), r.handle("dashboard:getInventoryMetrics", J(async () => {
		try {
			return await K.dashboardService.getInventoryMetrics();
		} catch (e) {
			return D.error("[Dashboard] getInventoryMetrics error:", e), B(e, "Error al obtener métricas de inventario");
		}
	})), r.handle("dashboard:invalidateCache", J(async () => {
		try {
			return K.dashboardService.invalidateCache(), { success: !0 };
		} catch (e) {
			return D.error("[Dashboard] invalidateCache error:", e), B(e, "Error al limpiar caché");
		}
	}));
}
//#endregion
//#region src/backend/ipc.ts
function Zt() {
	Xt(), Yt(), Jt(), Gt(), Kt(), Wt(), Ut(), qt();
}
//#endregion
//#region src/backend/utils/discountExpirationMigration.ts
async function Qt(e) {
	let t = await e.$queryRawUnsafe("PRAGMA table_info(\"discounts\")");
	return !Array.isArray(t) || t.length === 0 || t.some((e) => typeof e == "object" && !!e && "name" in e && e.name === "expires_at") ? !1 : (await e.$executeRawUnsafe("ALTER TABLE \"discounts\" ADD COLUMN \"expires_at\" DATETIME"), !0);
}
//#endregion
//#region src/backend/utils/exactMoneyMigration.ts
var $t = "20261222140000_exact_money", en = [
	{
		table: "products",
		column: "price_purchase",
		scale: "money"
	},
	{
		table: "products",
		column: "price_sale",
		scale: "money"
	},
	{
		table: "cash_registers",
		column: "opening_amount",
		scale: "money"
	},
	{
		table: "cash_registers",
		column: "total_sales",
		scale: "money"
	},
	{
		table: "cash_registers",
		column: "closing_amount",
		scale: "money"
	},
	{
		table: "cash_registers",
		column: "difference",
		scale: "money"
	},
	{
		table: "sales",
		column: "total",
		scale: "money"
	},
	{
		table: "sales",
		column: "subtotal",
		scale: "money"
	},
	{
		table: "sales",
		column: "tax_amount",
		scale: "money"
	},
	{
		table: "sales",
		column: "discount_total",
		scale: "money"
	},
	{
		table: "sale_items",
		column: "unit_price",
		scale: "money"
	},
	{
		table: "sale_items",
		column: "purchase_price",
		scale: "money"
	},
	{
		table: "sale_items",
		column: "discount_amount",
		scale: "money"
	},
	{
		table: "sale_items",
		column: "final_unit_price",
		scale: "money"
	},
	{
		table: "purchases",
		column: "total_amount",
		scale: "money"
	},
	{
		table: "purchases",
		column: "paid_amount",
		scale: "money"
	},
	{
		table: "purchase_items",
		column: "unit_cost",
		scale: "money"
	},
	{
		table: "supplier_payments",
		column: "amount",
		scale: "money"
	},
	{
		table: "discounts",
		column: "min_purchase_amount",
		scale: "money"
	},
	{
		table: "discounts",
		column: "value",
		scale: "discount",
		discriminator: "type"
	},
	{
		table: "sale_items",
		column: "discount_value",
		scale: "discount",
		discriminator: "discount_type"
	}
], tn = [...new Set(en.map(({ table: e }) => e))];
function X(e) {
	return `"${e.replaceAll("\"", "\"\"")}"`;
}
function nn(e) {
	let t = [], n = "", r = !1, i = "";
	for (let a = 0; a < e.length; a++) {
		let o = e[a], s = e[a + 1] ?? "";
		if (r) {
			n += o, o === i && e[a - 1] !== "\\" && (r = !1);
			continue;
		}
		if (o === "-" && s === "-") {
			for (; a < e.length && e[a] !== "\n";) a++;
			continue;
		}
		if (o === "'" || o === "\"") {
			r = !0, i = o, n += o;
			continue;
		}
		if (o === ";") {
			n.trim() && t.push(n.trim()), n = "";
			continue;
		}
		n += o;
	}
	return n.trim() && t.push(n.trim()), t;
}
async function Z(e, t) {
	let n = await e.$queryRawUnsafe(t);
	return Array.isArray(n) ? n : [];
}
async function rn(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of tn) {
		let r = await Z(e, `PRAGMA table_info(${X(n)})`);
		for (let e of r) typeof e.name == "string" && typeof e.type == "string" && t.set(`${n}.${e.name}`, e.type.toUpperCase());
	}
	return t;
}
function an(e, t, n) {
	return t === "percent" || t === "discount" && n === "PERCENTAGE" ? de(e) : P(e);
}
var on = /* @__PURE__ */ new Map([
	["__money_products", "products"],
	["__money_cash_registers", "cash_registers"],
	["__money_sales", "sales"],
	["__money_sale_items", "sale_items"],
	["__money_purchases", "purchases"],
	["__money_purchase_items", "purchase_items"],
	["__money_supplier_payments", "supplier_payments"],
	["__money_discounts", "discounts"]
]);
async function sn(e, t, n) {
	let r = await Z(e, `SELECT * FROM ${X(n)}`);
	if (r.length === 0) return;
	let i = (await Z(e, `PRAGMA table_info(${X(t)})`)).map((e) => e.name).filter((e) => typeof e == "string"), a = new Map(en.filter((e) => e.table === n).map((e) => [e.column, e])), o = `(${i.map(() => "?").join(", ")})`;
	for (let n = 0; n < r.length; n += 20) {
		let s = r.slice(n, n + 20), c = s.flatMap((e) => i.map((t) => {
			let n = e[t];
			if (n == null) return null;
			let r = a.get(t);
			if (r && typeof n == "number") {
				let t = r.discriminator ? e[r.discriminator] : void 0;
				return an(n, r.scale, t);
			}
			return n instanceof Date ? n.toISOString() : n;
		})), l = `INSERT INTO ${X(t)} (${i.map(X).join(", ")}) VALUES ${s.map(() => o).join(", ")}`;
		await e.$executeRawUnsafe(l, ...c);
	}
}
async function cn(e) {
	let t = 0, n = /* @__PURE__ */ new Map();
	for (let t of tn) {
		let r = await Z(e, `SELECT COUNT(*) AS count FROM ${X(t)}`);
		n.set(t, Number(r[0]?.count ?? 0));
	}
	for (let n of en) {
		let r = n.discriminator ? `, ${X(n.discriminator)} AS discriminator` : "", i = await Z(e, `SELECT ${X(n.column)} AS value${r} FROM ${X(n.table)} WHERE ${X(n.column)} IS NOT NULL`);
		for (let e of i) {
			let r = e.value;
			if (typeof r != "number" || !Number.isFinite(r)) throw Error(`El valor ${n.table}.${n.column} no es un número finito; la migración fue cancelada.`);
			let i = an(r, n.scale, e.discriminator);
			if (i > BigInt(2 ** 53 - 1) || i < BigInt(-(2 ** 53 - 1))) throw Error(`El valor ${n.table}.${n.column} excede el rango seguro; la migración fue cancelada.`);
			(n.scale === "percent" || n.scale === "discount" && e.discriminator === "PERCENTAGE" ? Number(i) / 1e6 : F(i)) !== r && t++;
		}
	}
	return {
		roundedValues: t,
		rowCounts: n
	};
}
async function ln(e) {
	let t = (await Z(e, "PRAGMA database_list")).find((e) => e.name === "main")?.file;
	if (typeof t != "string" || !t) throw Error("No se pudo determinar la ruta SQLite para crear una copia previa a la migración monetaria.");
	let n = ne.join(ne.dirname(t), `${ne.basename(t)}.pre-money-${Date.now()}.sqlite3`);
	if (ee.existsSync(n)) throw Error("Ya existe la ruta de respaldo previa a la migración monetaria.");
	let r = n.replaceAll("'", "''");
	return await e.$executeRawUnsafe(`VACUUM INTO '${r}'`), n;
}
async function un(e, t, n = ln) {
	if ((await Z(e, "SELECT name FROM sqlite_master WHERE type = 'table' AND name = '__app_migrations'")).length > 0 && (await Z(e, `SELECT version FROM "__app_migrations" WHERE version = '${$t}'`)).length > 0) return { applied: !1 };
	let r = await rn(e), i = en.map((e) => `${e.table}.${e.column}`), a = i.filter((e) => !r.has(e));
	if (a.length > 0) throw Error(`La base no tiene todas las columnas requeridas para C-17: ${a.join(", ")}.`);
	let o = i.filter((e) => /^(REAL|FLOAT|DOUBLE)/.test(r.get(e) ?? "")), s = i.filter((e) => /^(INTEGER|BIGINT)/.test(r.get(e) ?? ""));
	if (o.length === 0 && s.length === i.length) return await e.$executeRawUnsafe("CREATE TABLE IF NOT EXISTS \"__app_migrations\" (\"version\" TEXT NOT NULL PRIMARY KEY, \"applied_at\" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)"), await e.$executeRawUnsafe(`INSERT OR IGNORE INTO "__app_migrations" ("version") VALUES ('${$t}')`), { applied: !1 };
	if (o.length !== i.length) throw Error("La base tiene tipos monetarios mixtos o no reconocidos; C-17 no modificó los datos.");
	let c = await cn(e), l = await n(e), u = nn(t);
	if (u.length === 0) throw Error("La migración C-17 no contiene sentencias SQL.");
	let d = !1;
	await e.$executeRawUnsafe("PRAGMA foreign_keys = OFF");
	try {
		await e.$executeRawUnsafe("BEGIN IMMEDIATE"), d = !0;
		for (let t of u) {
			let n = /^INSERT INTO "([^"]+)"/i.exec(t)?.[1], r = n ? on.get(n) : void 0;
			if (n && r) {
				await sn(e, n, r);
				continue;
			}
			await e.$executeRawUnsafe(t);
		}
		let t = await Z(e, "PRAGMA foreign_key_check");
		if (t.length > 0) throw Error(`La migración produciría ${t.length} relaciones inválidas.`);
		let n = await rn(e), r = i.filter((e) => !/^INTEGER$/.test(n.get(e) ?? ""));
		if (r.length > 0) throw Error(`La migración no convirtió estas columnas a INTEGER: ${r.join(", ")}.`);
		for (let t of tn) {
			let n = await Z(e, `SELECT COUNT(*) AS count FROM ${X(t)}`);
			if (Number(n[0]?.count ?? 0) !== c.rowCounts.get(t)) throw Error(`Cambió el número de filas de ${t} durante la conversión.`);
		}
		return await e.$executeRawUnsafe("COMMIT"), d = !1, {
			applied: !0,
			backupPath: l,
			roundedValues: c.roundedValues
		};
	} catch (t) {
		throw d && await e.$executeRawUnsafe("ROLLBACK"), t;
	} finally {
		await e.$executeRawUnsafe("PRAGMA foreign_keys = ON");
	}
}
//#endregion
//#region src/backend/utils/migrationRunner.ts
var dn = "20261222140000_exact_money";
async function fn(e) {
	let t = await e.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'table' AND name = '__app_migrations'");
	if (!Array.isArray(t) || t.length === 0) return !1;
	let n = await e.$queryRawUnsafe(`SELECT version FROM "__app_migrations" WHERE version = '${dn}'`);
	return Array.isArray(n) && n.length > 0;
}
async function pn(e) {
	let t = await fn(e) ? "INTEGER" : "REAL", n = await e.$queryRawUnsafe("PRAGMA table_info(\"purchases\")");
	Array.isArray(n) && n.some((e) => e.name === "paid_amount") || await e.$executeRawUnsafe(`ALTER TABLE "purchases" ADD COLUMN "paid_amount" ${t} NOT NULL DEFAULT 0`), await e.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "supplier_payments" (
      "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      "supplier_id" INTEGER NOT NULL,
      "purchase_id" INTEGER,
      "amount" ${t} NOT NULL,
      "note" TEXT,
      "created_by" INTEGER,
      "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" DATETIME NOT NULL
    )
  `), await e.$executeRawUnsafe("CREATE INDEX IF NOT EXISTS \"supplier_payments_supplier_id_idx\" ON \"supplier_payments\" (\"supplier_id\")"), await e.$executeRawUnsafe("CREATE INDEX IF NOT EXISTS \"supplier_payments_purchase_id_idx\" ON \"supplier_payments\" (\"purchase_id\")"), await e.$executeRawUnsafe("CREATE INDEX IF NOT EXISTS \"supplier_payments_created_at_idx\" ON \"supplier_payments\" (\"created_at\")");
}
function mn(e) {
	let t = [], n = "", r = !1, i = "";
	for (let a = 0; a < e.length; a++) {
		let o = e[a], s = e[a + 1] || "";
		if (r) {
			n += o, o === i && e[a - 1] !== "\\" && (r = !1);
			continue;
		}
		if (o === "-" && s === "-") {
			for (; a < e.length && e[a] !== "\n";) a++;
			continue;
		}
		if (o === "/" && s === "*") {
			for (a += 2; a < e.length && !(e[a] === "*" && e[a + 1] === "/");) a++;
			a += 2;
			continue;
		}
		if (o === "'" || o === "\"") {
			r = !0, i = o, n += o;
			continue;
		}
		if (o === ";") {
			let e = n.trim();
			e && t.push(e), n = "";
			continue;
		}
		n += o;
	}
	let a = n.trim();
	return a && t.push(a), t;
}
function hn() {
	let e = [];
	t.isPackaged && (e.push(a.join(process.resourcesPath, "prisma", "schema.sql")), e.push(a.join(process.resourcesPath, "schema.sql")));
	try {
		let t = a.dirname(T(import.meta.url));
		e.push(a.join(t, "..", "..", "..", "prisma", "schema.sql")), e.push(a.join(process.cwd(), "prisma", "schema.sql"));
	} catch {}
	for (let t of e) if (o.existsSync(t)) return t;
	return null;
}
function gn() {
	let e = [];
	t.isPackaged && e.push(a.join(process.resourcesPath, "prisma", "migrations", dn, "migration.sql"));
	try {
		let t = a.dirname(T(import.meta.url));
		e.push(a.join(t, "..", "..", "..", "prisma", "migrations", dn, "migration.sql")), e.push(a.join(process.cwd(), "prisma", "migrations", dn, "migration.sql"));
	} catch {}
	return e.find((e) => o.existsSync(e)) ?? null;
}
async function _n(e) {
	try {
		let t = await e.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type='table' AND name='users'");
		return Array.isArray(t) && t.length > 0;
	} catch {
		return !1;
	}
}
async function vn(e) {
	if (await _n(e)) try {
		let t = await Qt(e);
		t && D.info("Applied discount expiration migration"), await pn(e);
		let n = gn();
		if (!n) throw Error("Exact-money migration SQL not found");
		let r = await un(e, o.readFileSync(n, "utf-8"));
		return r.applied && (t = !0, D.info({
			backupPath: r.backupPath,
			roundedValues: r.roundedValues
		}, "Applied exact-money migration")), { applied: t };
	} catch (e) {
		let t = `Incremental migration failed: ${e.message || e}`;
		return D.error(t), {
			applied: !1,
			error: t
		};
	}
	let t = hn();
	if (!t) {
		let e = "schema.sql not found in any expected location";
		return D.error(e), {
			applied: !1,
			error: e
		};
	}
	D.info(`Loading schema from ${t}`);
	let n = mn(o.readFileSync(t, "utf-8"));
	D.info(`Found ${n.length} SQL statements to execute`);
	for (let t = 0; t < n.length; t++) {
		let r = n[t];
		try {
			await e.$executeRawUnsafe(r);
		} catch (e) {
			if (e.message && e.message.includes("already exists")) {
				D.info(`Skipping statement ${t + 1} (already exists): ${r.slice(0, 60)}...`);
				continue;
			}
			let n = `Migration failed at statement ${t + 1}: ${e.message || e}`;
			return D.error(n), D.error(`SQL: ${r.slice(0, 200)}`), {
				applied: !1,
				error: n
			};
		}
	}
	D.info("Schema applied successfully!");
	try {
		await e.$disconnect(), await e.$connect(), D.info("Prisma connection refreshed");
	} catch (e) {
		return D.error({ err: e }, "Failed to refresh Prisma connection"), {
			applied: !0,
			error: "Migrations applied but failed to refresh connection"
		};
	}
	return { applied: !0 };
}
//#endregion
//#region src/backend/index.ts
var { PrismaClient: yn } = c, bn = a.dirname(T(import.meta.url)), Q = null;
process.env.DIST = a.join(bn, "../dist"), process.env.VITE_PUBLIC = t.isPackaged ? process.env.DIST : a.join(process.env.DIST, "../public");
var $ = null, xn = process.env.VITE_DEV_SERVER_URL;
async function Sn() {
	$ = new e({
		width: 1200,
		height: 800,
		minWidth: 900,
		minHeight: 600,
		icon: a.join(process.env.VITE_PUBLIC, "favicon.ico"),
		webPreferences: {
			preload: a.join(bn, "index.mjs"),
			contextIsolation: !0,
			nodeIntegration: !1
		},
		autoHideMenuBar: !0
	}), t.isPackaged && i.defaultSession.webRequest.onHeadersReceived((e, t) => {
		t({ responseHeaders: {
			...e.responseHeaders,
			"Content-Security-Policy": ["default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'"]
		} });
	}), xn ? ($.loadURL(xn), $.webContents.openDevTools()) : $.loadFile(a.join(process.env.DIST, "index.html")), $.on("blur", () => {
		setTimeout(() => {
			if ($ && !$.isDestroyed() && !$.isFocused()) {
				let t = e.getFocusedWindow();
				(!t || t === $) && $.focus();
			}
		}, 100);
	}), $.on("focus", () => {
		$ && $.webContents && $.webContents.focus();
	}), $.on("closed", () => {
		$ = null;
	});
}
r.handle("window:focus", () => $ && !$.isDestroyed() ? ($.focus(), $.webContents.focus(), !0) : !1), r.handle("window:is-ready", () => $ && !$.isDestroyed()), r.handle("dialog:showMessageBox", (t, r) => {
	let i = e.getFocusedWindow() || $;
	return n.showMessageBox(i, r);
}), r.handle("dialog:showOpenDialog", (t, r) => {
	let i = e.getFocusedWindow() || $;
	return n.showOpenDialog(i, r);
}), r.handle("dialog:showSaveDialog", (t, r) => {
	let i = e.getFocusedWindow() || $;
	return n.showSaveDialog(i, r);
}), t.on("window-all-closed", () => {
	process.platform !== "darwin" && (t.quit(), $ = null);
}), t.whenReady().then(async () => {
	oe(), Q = Nt(new yn({ adapter: new l({ url: process.env.DATABASE_URL }) })), It(Q);
	let r = !1;
	try {
		await Q.prisma.$connect(), await Q.prisma.$queryRaw`PRAGMA journal_mode=WAL`, await Q.prisma.$queryRaw`PRAGMA synchronous=NORMAL`, await Q.prisma.$queryRaw`PRAGMA cache_size=10000`, await Q.prisma.$queryRaw`PRAGMA temp_store=MEMORY`, D.info("Prisma connected to SQLite successfully"), r = !0;
	} catch (e) {
		let r = [
			`Error: ${e.message || String(e)}`,
			e.code ? `Code: ${e.code}` : "",
			`DATABASE_URL: ${process.env.DATABASE_URL || "(not set)"}`,
			`resourcesPath: ${process.resourcesPath || "(not set)"}`,
			`appPath: ${t.getAppPath()}`
		].filter(Boolean).join("\n");
		D.error({ err: e }, `Failed to connect to SQLite:\n${r}`);
		try {
			await n.showMessageBox({
				type: "error",
				title: "Error de Base de Datos",
				message: "No se pudo conectar a la base de datos SQLite.",
				detail: `${e.message || String(e)}\n\nDATABASE_URL: ${process.env.DATABASE_URL || "(not set)"}\n\nSi el problema persiste, contacta al administrador.`
			});
		} catch {}
	}
	if (r) {
		let e = await vn(Q.prisma);
		if (e.error) {
			D.error({ err: e.error }, "Migration error");
			try {
				await n.showMessageBox({
					type: "error",
					title: "Error de Migración",
					message: "No se pudieron aplicar las migraciones de la base de datos.",
					detail: e.error
				});
			} catch {}
		}
	}
	Zt(), Q.schedulerService.start(), Sn(), t.on("activate", () => {
		e.getAllWindows().length === 0 && Sn();
	});
});
//#endregion
