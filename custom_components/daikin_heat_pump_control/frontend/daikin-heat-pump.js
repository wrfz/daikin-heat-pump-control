// node_modules/@lit/reactive-element/css-tag.js
var e = globalThis, t = e.ShadowRoot && (e.ShadyCSS === void 0 || e.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, n = Symbol(), r = /* @__PURE__ */ new WeakMap(), i = class {
	constructor(e, t, r) {
		if (this._$cssResult$ = !0, r !== n) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
		this.cssText = e, this.t = t;
	}
	get styleSheet() {
		let e = this.o, n = this.t;
		if (t && e === void 0) {
			let t = n !== void 0 && n.length === 1;
			t && (e = r.get(n)), e === void 0 && ((this.o = e = new CSSStyleSheet()).replaceSync(this.cssText), t && r.set(n, e));
		}
		return e;
	}
	toString() {
		return this.cssText;
	}
}, a = (e) => new i(typeof e == "string" ? e : e + "", void 0, n), o = (e, ...t) => new i(e.length === 1 ? e[0] : t.reduce((t, n, r) => t + ((e) => {
	if (!0 === e._$cssResult$) return e.cssText;
	if (typeof e == "number") return e;
	throw Error("Value passed to 'css' function must be a 'css' function result: " + e + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
})(n) + e[r + 1], e[0]), e, n), s = (n, r) => {
	if (t) n.adoptedStyleSheets = r.map((e) => e instanceof CSSStyleSheet ? e : e.styleSheet);
	else for (let t of r) {
		let r = document.createElement("style"), i = e.litNonce;
		i !== void 0 && r.setAttribute("nonce", i), r.textContent = t.cssText, n.appendChild(r);
	}
}, c = t ? (e) => e : (e) => e instanceof CSSStyleSheet ? ((e) => {
	let t = "";
	for (let n of e.cssRules) t += n.cssText;
	return a(t);
})(e) : e, { is: l, defineProperty: u, getOwnPropertyDescriptor: d, getOwnPropertyNames: f, getOwnPropertySymbols: ee, getPrototypeOf: te } = Object, p = globalThis, ne = p.trustedTypes, m = ne ? ne.emptyScript : "", re = p.reactiveElementPolyfillSupport, h = (e, t) => e, ie = {
	toAttribute(e, t) {
		switch (t) {
			case Boolean:
				e = e ? m : null;
				break;
			case Object:
			case Array: e = e == null ? e : JSON.stringify(e);
		}
		return e;
	},
	fromAttribute(e, t) {
		let n = e;
		switch (t) {
			case Boolean:
				n = e !== null;
				break;
			case Number:
				n = e === null ? null : Number(e);
				break;
			case Object:
			case Array: try {
				n = JSON.parse(e);
			} catch {
				n = null;
			}
		}
		return n;
	}
}, ae = (e, t) => !l(e, t), oe = {
	attribute: !0,
	type: String,
	converter: ie,
	reflect: !1,
	useDefault: !1,
	hasChanged: ae
};
Symbol.metadata ??= Symbol("metadata"), p.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
var g = class extends HTMLElement {
	static addInitializer(e) {
		this._$Ei(), (this.l ??= []).push(e);
	}
	static get observedAttributes() {
		return this.finalize(), this._$Eh && [...this._$Eh.keys()];
	}
	static createProperty(e, t = oe) {
		if (t.state && (t.attribute = !1), this._$Ei(), this.prototype.hasOwnProperty(e) && ((t = Object.create(t)).wrapped = !0), this.elementProperties.set(e, t), !t.noAccessor) {
			let n = Symbol(), r = this.getPropertyDescriptor(e, n, t);
			r !== void 0 && u(this.prototype, e, r);
		}
	}
	static getPropertyDescriptor(e, t, n) {
		let { get: r, set: i } = d(this.prototype, e) ?? {
			get() {
				return this[t];
			},
			set(e) {
				this[t] = e;
			}
		};
		return {
			get: r,
			set(t) {
				let a = r?.call(this);
				i?.call(this, t), this.requestUpdate(e, a, n);
			},
			configurable: !0,
			enumerable: !0
		};
	}
	static getPropertyOptions(e) {
		return this.elementProperties.get(e) ?? oe;
	}
	static _$Ei() {
		if (this.hasOwnProperty(h("elementProperties"))) return;
		let e = te(this);
		e.finalize(), e.l !== void 0 && (this.l = [...e.l]), this.elementProperties = new Map(e.elementProperties);
	}
	static finalize() {
		if (this.hasOwnProperty(h("finalized"))) return;
		if (this.finalized = !0, this._$Ei(), this.hasOwnProperty(h("properties"))) {
			let e = this.properties, t = [...f(e), ...ee(e)];
			for (let n of t) this.createProperty(n, e[n]);
		}
		let e = this[Symbol.metadata];
		if (e !== null) {
			let t = litPropertyMetadata.get(e);
			if (t !== void 0) for (let [e, n] of t) this.elementProperties.set(e, n);
		}
		this._$Eh = /* @__PURE__ */ new Map();
		for (let [e, t] of this.elementProperties) {
			let n = this._$Eu(e, t);
			n !== void 0 && this._$Eh.set(n, e);
		}
		this.elementStyles = this.finalizeStyles(this.styles);
	}
	static finalizeStyles(e) {
		let t = [];
		if (Array.isArray(e)) {
			let n = new Set(e.flat(1 / 0).reverse());
			for (let e of n) t.unshift(c(e));
		} else e !== void 0 && t.push(c(e));
		return t;
	}
	static _$Eu(e, t) {
		let n = t.attribute;
		return !1 === n ? void 0 : typeof n == "string" ? n : typeof e == "string" ? e.toLowerCase() : void 0;
	}
	constructor() {
		super(), this._$Ep = void 0, this.isUpdatePending = !1, this.hasUpdated = !1, this._$Em = null, this._$Ev();
	}
	_$Ev() {
		this._$ES = new Promise((e) => this.enableUpdating = e), this._$AL = /* @__PURE__ */ new Map(), this._$E_(), this.requestUpdate(), this.constructor.l?.forEach((e) => e(this));
	}
	addController(e) {
		(this._$EO ??= /* @__PURE__ */ new Set()).add(e), this.renderRoot !== void 0 && this.isConnected && e.hostConnected?.();
	}
	removeController(e) {
		this._$EO?.delete(e);
	}
	_$E_() {
		let e = /* @__PURE__ */ new Map(), t = this.constructor.elementProperties;
		for (let n of t.keys()) this.hasOwnProperty(n) && (e.set(n, this[n]), delete this[n]);
		e.size > 0 && (this._$Ep = e);
	}
	createRenderRoot() {
		let e = this.shadowRoot ?? this.attachShadow(this.constructor.shadowRootOptions);
		return s(e, this.constructor.elementStyles), e;
	}
	connectedCallback() {
		this.renderRoot ??= this.createRenderRoot(), this.enableUpdating(!0), this._$EO?.forEach((e) => e.hostConnected?.());
	}
	enableUpdating(e) {}
	disconnectedCallback() {
		this._$EO?.forEach((e) => e.hostDisconnected?.());
	}
	attributeChangedCallback(e, t, n) {
		this._$AK(e, n);
	}
	_$ET(e, t) {
		let n = this.constructor.elementProperties.get(e), r = this.constructor._$Eu(e, n);
		if (r !== void 0 && !0 === n.reflect) {
			let i = (n.converter?.toAttribute === void 0 ? ie : n.converter).toAttribute(t, n.type);
			this._$Em = e, i == null ? this.removeAttribute(r) : this.setAttribute(r, i), this._$Em = null;
		}
	}
	_$AK(e, t) {
		let n = this.constructor, r = n._$Eh.get(e);
		if (r !== void 0 && this._$Em !== r) {
			let e = n.getPropertyOptions(r), i = typeof e.converter == "function" ? { fromAttribute: e.converter } : e.converter?.fromAttribute === void 0 ? ie : e.converter;
			this._$Em = r;
			let a = i.fromAttribute(t, e.type);
			this[r] = a ?? this._$Ej?.get(r) ?? a, this._$Em = null;
		}
	}
	requestUpdate(e, t, n, r = !1, i) {
		if (e !== void 0) {
			let a = this.constructor;
			if (!1 === r && (i = this[e]), n ??= a.getPropertyOptions(e), !((n.hasChanged ?? ae)(i, t) || n.useDefault && n.reflect && i === this._$Ej?.get(e) && !this.hasAttribute(a._$Eu(e, n)))) return;
			this.C(e, t, n);
		}
		!1 === this.isUpdatePending && (this._$ES = this._$EP());
	}
	C(e, t, { useDefault: n, reflect: r, wrapped: i }, a) {
		n && !(this._$Ej ??= /* @__PURE__ */ new Map()).has(e) && (this._$Ej.set(e, a ?? t ?? this[e]), !0 !== i || a !== void 0) || (this._$AL.has(e) || (this.hasUpdated || n || (t = void 0), this._$AL.set(e, t)), !0 === r && this._$Em !== e && (this._$Eq ??= /* @__PURE__ */ new Set()).add(e));
	}
	async _$EP() {
		this.isUpdatePending = !0;
		try {
			await this._$ES;
		} catch (e) {
			Promise.reject(e);
		}
		let e = this.scheduleUpdate();
		return e != null && await e, !this.isUpdatePending;
	}
	scheduleUpdate() {
		return this.performUpdate();
	}
	performUpdate() {
		if (!this.isUpdatePending) return;
		if (!this.hasUpdated) {
			if (this.renderRoot ??= this.createRenderRoot(), this._$Ep) {
				for (let [e, t] of this._$Ep) this[e] = t;
				this._$Ep = void 0;
			}
			let e = this.constructor.elementProperties;
			if (e.size > 0) for (let [t, n] of e) {
				let { wrapped: e } = n, r = this[t];
				!0 !== e || this._$AL.has(t) || r === void 0 || this.C(t, void 0, n, r);
			}
		}
		let e = !1, t = this._$AL;
		try {
			e = this.shouldUpdate(t), e ? (this.willUpdate(t), this._$EO?.forEach((e) => e.hostUpdate?.()), this.update(t)) : this._$EM();
		} catch (t) {
			throw e = !1, this._$EM(), t;
		}
		e && this._$AE(t);
	}
	willUpdate(e) {}
	_$AE(e) {
		this._$EO?.forEach((e) => e.hostUpdated?.()), this.hasUpdated || (this.hasUpdated = !0, this.firstUpdated(e)), this.updated(e);
	}
	_$EM() {
		this._$AL = /* @__PURE__ */ new Map(), this.isUpdatePending = !1;
	}
	get updateComplete() {
		return this.getUpdateComplete();
	}
	getUpdateComplete() {
		return this._$ES;
	}
	shouldUpdate(e) {
		return !0;
	}
	update(e) {
		this._$Eq &&= this._$Eq.forEach((e) => this._$ET(e, this[e])), this._$EM();
	}
	updated(e) {}
	firstUpdated(e) {}
};
g.elementStyles = [], g.shadowRootOptions = { mode: "open" }, g[h("elementProperties")] = /* @__PURE__ */ new Map(), g[h("finalized")] = /* @__PURE__ */ new Map(), re?.({ ReactiveElement: g }), (p.reactiveElementVersions ??= []).push("2.1.2");
// node_modules/lit-html/lit-html.js
var se = globalThis, ce = (e) => e, le = se.trustedTypes, ue = le ? le.createPolicy("lit-html", { createHTML: (e) => e }) : void 0, de = "$lit$", _ = `lit$${Math.random().toFixed(9).slice(2)}$`, fe = "?" + _, pe = `<${fe}>`, v = document, me = () => v.createComment(""), he = (e) => e === null || typeof e != "object" && typeof e != "function", ge = Array.isArray, _e = (e) => ge(e) || typeof e?.[Symbol.iterator] == "function", ve = "[ 	\n\f\r]", ye = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, be = /-->/g, xe = />/g, y = RegExp(`>|${ve}(?:([^\\s"'>=/]+)(${ve}*=${ve}*(?:[^ \t\n\f\r"'\`<>=]|("|')|))|$)`, "g"), Se = /'/g, Ce = /"/g, we = /^(?:script|style|textarea|title)$/i, Te = (e) => (t, ...n) => ({
	_$litType$: e,
	strings: t,
	values: n
}), b = Te(1), Ee = Te(2), x = Symbol.for("lit-noChange"), S = Symbol.for("lit-nothing"), De = /* @__PURE__ */ new WeakMap(), C = v.createTreeWalker(v, 129);
function Oe(e, t) {
	if (!ge(e) || !e.hasOwnProperty("raw")) throw Error("invalid template strings array");
	return ue === void 0 ? t : ue.createHTML(t);
}
var ke = (e, t) => {
	let n = e.length - 1, r = [], i, a = t === 2 ? "<svg>" : t === 3 ? "<math>" : "", o = ye;
	for (let t = 0; t < n; t++) {
		let n = e[t], s, c, l = -1, u = 0;
		for (; u < n.length && (o.lastIndex = u, c = o.exec(n), c !== null);) u = o.lastIndex, o === ye ? c[1] === "!--" ? o = be : c[1] === void 0 ? c[2] === void 0 ? c[3] !== void 0 && (o = y) : (we.test(c[2]) && (i = RegExp("</" + c[2], "g")), o = y) : o = xe : o === y ? c[0] === ">" ? (o = i ?? ye, l = -1) : c[1] === void 0 ? l = -2 : (l = o.lastIndex - c[2].length, s = c[1], o = c[3] === void 0 ? y : c[3] === "\"" ? Ce : Se) : o === Ce || o === Se ? o = y : o === be || o === xe ? o = ye : (o = y, i = void 0);
		let d = o === y && e[t + 1].startsWith("/>") ? " " : "";
		a += o === ye ? n + pe : l >= 0 ? (r.push(s), n.slice(0, l) + de + n.slice(l) + _ + d) : n + _ + (l === -2 ? t : d);
	}
	return [Oe(e, a + (e[n] || "<?>") + (t === 2 ? "</svg>" : t === 3 ? "</math>" : "")), r];
}, Ae = class e {
	constructor({ strings: t, _$litType$: n }, r) {
		let i;
		this.parts = [];
		let a = 0, o = 0, s = t.length - 1, c = this.parts, [l, u] = ke(t, n);
		if (this.el = e.createElement(l, r), C.currentNode = this.el.content, n === 2 || n === 3) {
			let e = this.el.content.firstChild;
			e.replaceWith(...e.childNodes);
		}
		for (; (i = C.nextNode()) !== null && c.length < s;) {
			if (i.nodeType === 1) {
				if (i.hasAttributes()) for (let e of i.getAttributeNames()) if (e.endsWith(de)) {
					let t = u[o++], n = i.getAttribute(e).split(_), r = /([.?@])?(.*)/.exec(t);
					c.push({
						type: 1,
						index: a,
						name: r[2],
						strings: n,
						ctor: r[1] === "." ? Pe : r[1] === "?" ? Fe : r[1] === "@" ? Ie : Ne
					}), i.removeAttribute(e);
				} else e.startsWith(_) && (c.push({
					type: 6,
					index: a
				}), i.removeAttribute(e));
				if (we.test(i.tagName)) {
					let e = i.textContent.split(_), t = e.length - 1;
					if (t > 0) {
						i.textContent = le ? le.emptyScript : "";
						for (let n = 0; n < t; n++) i.append(e[n], me()), C.nextNode(), c.push({
							type: 2,
							index: ++a
						});
						i.append(e[t], me());
					}
				}
			} else if (i.nodeType === 8) {
				if (i.data === fe) c.push({
					type: 2,
					index: a
				});
				else {
					let e = -1;
					for (; (e = i.data.indexOf(_, e + 1)) !== -1;) c.push({
						type: 7,
						index: a
					}), e += _.length - 1;
				}
			}
			a++;
		}
	}
	static createElement(e, t) {
		let n = v.createElement("template");
		return n.innerHTML = e, n;
	}
};
function w(e, t, n = e, r) {
	if (t === x) return t;
	let i = r === void 0 ? n._$Cl : n._$Co?.[r], a = he(t) ? void 0 : t._$litDirective$;
	return i?.constructor !== a && (i?._$AO?.(!1), a === void 0 ? i = void 0 : (i = new a(e), i._$AT(e, n, r)), r === void 0 ? n._$Cl = i : (n._$Co ??= [])[r] = i), i !== void 0 && (t = w(e, i._$AS(e, t.values), i, r)), t;
}
var je = class {
	constructor(e, t) {
		this._$AV = [], this._$AN = void 0, this._$AD = e, this._$AM = t;
	}
	get parentNode() {
		return this._$AM.parentNode;
	}
	get _$AU() {
		return this._$AM._$AU;
	}
	u(e) {
		let { el: { content: t }, parts: n } = this._$AD, r = (e?.creationScope ?? v).importNode(t, !0);
		C.currentNode = r;
		let i = C.nextNode(), a = 0, o = 0, s = n[0];
		for (; s !== void 0;) {
			if (a === s.index) {
				let t;
				s.type === 2 ? t = new Me(i, i.nextSibling, this, e) : s.type === 1 ? t = new s.ctor(i, s.name, s.strings, this, e) : s.type === 6 && (t = new Le(i, this, e)), this._$AV.push(t), s = n[++o];
			}
			a !== s?.index && (i = C.nextNode(), a++);
		}
		return C.currentNode = v, r;
	}
	p(e) {
		let t = 0;
		for (let n of this._$AV) n !== void 0 && (n.strings === void 0 ? n._$AI(e[t]) : (n._$AI(e, n, t), t += n.strings.length - 2)), t++;
	}
}, Me = class e {
	get _$AU() {
		return this._$AM?._$AU ?? this._$Cv;
	}
	constructor(e, t, n, r) {
		this.type = 2, this._$AH = S, this._$AN = void 0, this._$AA = e, this._$AB = t, this._$AM = n, this.options = r, this._$Cv = r?.isConnected ?? !0;
	}
	get parentNode() {
		let e = this._$AA.parentNode, t = this._$AM;
		return t !== void 0 && e?.nodeType === 11 && (e = t.parentNode), e;
	}
	get startNode() {
		return this._$AA;
	}
	get endNode() {
		return this._$AB;
	}
	_$AI(e, t = this) {
		e = w(this, e, t), he(e) ? e === S || e == null || e === "" ? (this._$AH !== S && this._$AR(), this._$AH = S) : e !== this._$AH && e !== x && this._(e) : e._$litType$ === void 0 ? e.nodeType === void 0 ? _e(e) ? this.k(e) : this._(e) : this.T(e) : this.$(e);
	}
	O(e) {
		return this._$AA.parentNode.insertBefore(e, this._$AB);
	}
	T(e) {
		this._$AH !== e && (this._$AR(), this._$AH = this.O(e));
	}
	_(e) {
		this._$AH !== S && he(this._$AH) ? this._$AA.nextSibling.data = e : this.T(v.createTextNode(e)), this._$AH = e;
	}
	$(e) {
		let { values: t, _$litType$: n } = e, r = typeof n == "number" ? this._$AC(e) : (n.el === void 0 && (n.el = Ae.createElement(Oe(n.h, n.h[0]), this.options)), n);
		if (this._$AH?._$AD === r) this._$AH.p(t);
		else {
			let e = new je(r, this), n = e.u(this.options);
			e.p(t), this.T(n), this._$AH = e;
		}
	}
	_$AC(e) {
		let t = De.get(e.strings);
		return t === void 0 && De.set(e.strings, t = new Ae(e)), t;
	}
	k(t) {
		ge(this._$AH) || (this._$AH = [], this._$AR());
		let n = this._$AH, r, i = 0;
		for (let a of t) i === n.length ? n.push(r = new e(this.O(me()), this.O(me()), this, this.options)) : r = n[i], r._$AI(a), i++;
		i < n.length && (this._$AR(r && r._$AB.nextSibling, i), n.length = i);
	}
	_$AR(e = this._$AA.nextSibling, t) {
		for (this._$AP?.(!1, !0, t); e !== this._$AB;) {
			let t = ce(e).nextSibling;
			ce(e).remove(), e = t;
		}
	}
	setConnected(e) {
		this._$AM === void 0 && (this._$Cv = e, this._$AP?.(e));
	}
}, Ne = class {
	get tagName() {
		return this.element.tagName;
	}
	get _$AU() {
		return this._$AM._$AU;
	}
	constructor(e, t, n, r, i) {
		this.type = 1, this._$AH = S, this._$AN = void 0, this.element = e, this.name = t, this._$AM = r, this.options = i, n.length > 2 || n[0] !== "" || n[1] !== "" ? (this._$AH = Array(n.length - 1).fill(/* @__PURE__ */ new String()), this.strings = n) : this._$AH = S;
	}
	_$AI(e, t = this, n, r) {
		let i = this.strings, a = !1;
		if (i === void 0) e = w(this, e, t, 0), a = !he(e) || e !== this._$AH && e !== x, a && (this._$AH = e);
		else {
			let r = e, o, s;
			for (e = i[0], o = 0; o < i.length - 1; o++) s = w(this, r[n + o], t, o), s === x && (s = this._$AH[o]), a ||= !he(s) || s !== this._$AH[o], s === S ? e = S : e !== S && (e += (s ?? "") + i[o + 1]), this._$AH[o] = s;
		}
		a && !r && this.j(e);
	}
	j(e) {
		e === S ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, e ?? "");
	}
}, Pe = class extends Ne {
	constructor() {
		super(...arguments), this.type = 3;
	}
	j(e) {
		this.element[this.name] = e === S ? void 0 : e;
	}
}, Fe = class extends Ne {
	constructor() {
		super(...arguments), this.type = 4;
	}
	j(e) {
		this.element.toggleAttribute(this.name, !!e && e !== S);
	}
}, Ie = class extends Ne {
	constructor(e, t, n, r, i) {
		super(e, t, n, r, i), this.type = 5;
	}
	_$AI(e, t = this) {
		if ((e = w(this, e, t, 0) ?? S) === x) return;
		let n = this._$AH, r = e === S && n !== S || e.capture !== n.capture || e.once !== n.once || e.passive !== n.passive, i = e !== S && (n === S || r);
		r && this.element.removeEventListener(this.name, this, n), i && this.element.addEventListener(this.name, this, e), this._$AH = e;
	}
	handleEvent(e) {
		typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, e) : this._$AH.handleEvent(e);
	}
}, Le = class {
	constructor(e, t, n) {
		this.element = e, this.type = 6, this._$AN = void 0, this._$AM = t, this.options = n;
	}
	get _$AU() {
		return this._$AM._$AU;
	}
	_$AI(e) {
		w(this, e);
	}
};
(0, se.litHtmlPolyfillSupport)?.(Ae, Me), (se.litHtmlVersions ??= []).push("3.3.3");
var Re = (e, t, n) => {
	let r = n?.renderBefore ?? t, i = r._$litPart$;
	if (i === void 0) {
		let e = n?.renderBefore ?? null;
		r._$litPart$ = i = new Me(t.insertBefore(me(), e), e, void 0, n ?? {});
	}
	return i._$AI(e), i;
}, ze = globalThis, T = class extends g {
	constructor() {
		super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
	}
	createRenderRoot() {
		let e = super.createRenderRoot();
		return this.renderOptions.renderBefore ??= e.firstChild, e;
	}
	update(e) {
		let t = this.render();
		this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(e), this._$Do = Re(t, this.renderRoot, this.renderOptions);
	}
	connectedCallback() {
		super.connectedCallback(), this._$Do?.setConnected(!0);
	}
	disconnectedCallback() {
		super.disconnectedCallback(), this._$Do?.setConnected(!1);
	}
	render() {
		return x;
	}
};
T._$litElement$ = !0, T.finalized = !0, ze.litElementHydrateSupport?.({ LitElement: T }), (0, ze.litElementPolyfillSupport)?.({ LitElement: T }), (ze.litElementVersions ??= []).push("4.2.2");
// node_modules/@lit/reactive-element/decorators/property.js
var Be = {
	attribute: !0,
	type: String,
	converter: ie,
	reflect: !1,
	hasChanged: ae
}, Ve = (e = Be, t, n) => {
	let { kind: r, metadata: i } = n, a = globalThis.litPropertyMetadata.get(i);
	if (a === void 0 && globalThis.litPropertyMetadata.set(i, a = /* @__PURE__ */ new Map()), r === "setter" && ((e = Object.create(e)).wrapped = !0), a.set(n.name, e), r === "accessor") {
		let { name: r } = n;
		return {
			set(n) {
				let i = t.get.call(this);
				t.set.call(this, n), this.requestUpdate(r, i, e, !0, n);
			},
			init(t) {
				return t !== void 0 && this.C(r, void 0, e, t), t;
			}
		};
	}
	if (r === "setter") {
		let { name: r } = n;
		return function(n) {
			let i = this[r];
			t.call(this, n), this.requestUpdate(r, i, e, !0, n);
		};
	}
	throw Error("Unsupported decorator location: " + r);
};
function E(e) {
	return (t, n) => typeof n == "object" ? Ve(e, t, n) : ((e, t, n) => {
		let r = t.hasOwnProperty(n);
		return t.constructor.createProperty(n, e), r ? Object.getOwnPropertyDescriptor(t, n) : void 0;
	})(e, t, n);
}
// node_modules/@lit/reactive-element/decorators/state.js
function D(e) {
	return E({
		...e,
		state: !0,
		attribute: !1
	});
}
// node_modules/@lit/reactive-element/decorators/base.js
var He = (e, t, n) => (n.configurable = !0, n.enumerable = !0, Reflect.decorate && typeof t != "object" && Object.defineProperty(e, t, n), n);
// node_modules/@lit/reactive-element/decorators/query.js
function Ue(e, t) {
	return (n, r, i) => {
		let a = (t) => t.renderRoot?.querySelector(e) ?? null;
		if (t) {
			let { get: e, set: t } = typeof r == "object" ? n : i ?? (() => {
				let e = Symbol();
				return {
					get() {
						return this[e];
					},
					set(t) {
						this[e] = t;
					}
				};
			})();
			return He(n, r, { get() {
				let n = e.call(this);
				return n === void 0 && (n = a(this), (n !== null || this.hasUpdated) && t.call(this, n)), n;
			} });
		}
		return He(n, r, { get() {
			return a(this);
		} });
	};
}
// src/appearance.ts
var We = [
	"auto",
	"light",
	"dark",
	"petrol"
];
function Ge(e, t) {
	return `daikin_glass_${e === void 0 || e === "auto" ? t ? "dark" : "light" : e}.svg`;
}
var Ke = (e) => Math.min(100, Math.max(0, Number(e)));
function qe(e) {
	if (!e) return;
	let t = e.trim().match(/^#([0-9a-f]{3,8})$/i);
	if (t?.[1]) {
		let e = t[1];
		(e.length === 3 || e.length === 4) && (e = [...e].map((e) => e + e).join(""));
		let n = parseInt(e.slice(0, 6), 16), r = e.length === 8 ? parseInt(e.slice(6, 8), 16) / 255 : 1;
		return [
			n >> 16 & 255,
			n >> 8 & 255,
			n & 255,
			r
		];
	}
	let n = e.match(/rgba?\(([^)]+)\)/);
	if (n?.[1]) {
		let [e = 0, t = 0, r = 0, i = 1] = n[1].split(",").map(parseFloat);
		return [
			e,
			t,
			r,
			i
		];
	}
}
function Je(e, t, n) {
	if (e === void 0 && t === void 0) return;
	let r = qe(n), i = e ?? r?.slice(0, 3);
	if (!i) return;
	let a = t === void 0 ? e ? 1 : r?.[3] ?? 1 : Ke(t) / 100, [o, s, c] = i;
	return a >= 1 ? `rgb(${o},${s},${c})` : `rgba(${o},${s},${c},${a})`;
}
var O = (e) => Array.isArray(e) && e.length === 3 && e.every((e) => Number.isInteger(e) && e >= 0 && e <= 255), Ye = (e) => typeof e == "number" && e >= 0 && e <= 100, Xe = {
	background: {
		show: (e) => typeof e == "boolean",
		color: O,
		opacity: Ye
	},
	box: {
		fill: O,
		fill_opacity: Ye,
		border: O,
		border_opacity: Ye
	},
	text: {
		value_color: O,
		label_color: O
	}
};
function Ze(e) {
	for (let [t, n] of Object.entries(e)) {
		if (t === "type" || t === "grid_options" || t === "view_layout") continue;
		if (t === "layout") {
			if (!We.includes(n)) throw Error(`Invalid layout: ${String(n)}`);
			continue;
		}
		if (t === "animations") {
			if (typeof n != "boolean") throw Error(`Invalid option: ${t}`);
			continue;
		}
		let e = Xe[t];
		if (!e) throw Error(`Unknown option: ${t}`);
		if (typeof n != "object" || !n || Array.isArray(n)) throw Error(`Invalid option: ${t}`);
		for (let [r, i] of Object.entries(n)) {
			let n = e[r];
			if (!n) throw Error(`Unknown option: ${t}.${r}`);
			if (!n(i)) throw Error(`Invalid option: ${t}.${r}`);
		}
	}
	return e;
}
function Qe(e) {
	let t = {};
	for (let [n, r] of Object.entries(e)) if (r != null && r !== "" && (n !== "layout" || r !== "auto") && (n !== "animations" || r !== !0)) {
		if (n in Xe && typeof r == "object") {
			let e = Object.fromEntries(Object.entries(r).filter(([e, t]) => t != null && t !== "" && (n !== "background" || e !== "show" || t !== !0)));
			Object.keys(e).length > 0 && (t[n] = e);
		} else t[n] = r;
	}
	return t;
}
// \0@oxc-project+runtime@0.160.0/helpers/esm/decorate.js
function k(e, t, n, r) {
	var i = arguments.length, a = i < 3 ? t : r === null ? r = Object.getOwnPropertyDescriptor(t, n) : r, o;
	if (typeof Reflect == "object" && typeof Reflect.decorate == "function") a = Reflect.decorate(e, t, n, r);
	else for (var s = e.length - 1; s >= 0; s--) (o = e[s]) && (a = (i < 3 ? o(a) : i > 3 ? o(t, n, a) : o(t, n)) || a);
	return i > 3 && a && Object.defineProperty(t, n, a), a;
}
// src/card.ts
var $e = "daikin-heat-pump-card", et = "daikin-heat-pump-card-editor", tt = class extends T {
	constructor(...e) {
		super(...e), this.inPanelView = !1;
	}
	connectedCallback() {
		super.connectedCallback(), this.inPanelView = nt(this);
	}
	setConfig(e) {
		Ze(e), this.config = e;
	}
	static getConfigElement() {
		return document.createElement(et);
	}
	static getStubConfig() {
		return {};
	}
	getCardSize() {
		return 12;
	}
	getGridOptions() {
		return {
			columns: "full",
			min_columns: 6,
			rows: "auto"
		};
	}
	render() {
		return b`<ha-card>
      <daikin-heat-pump-view
        ?fit=${this.inPanelView}
        .hass=${this.hass}
        .appearance=${this.config ?? {}}
      ></daikin-heat-pump-view>
    </ha-card>`;
	}
	static {
		this.styles = o`
    :host {
      --daikin-view-height: calc(100dvh - var(--header-height, 56px));
    }
    ha-card {
      overflow: hidden;
    }
  `;
	}
};
k([E({ attribute: !1 })], tt.prototype, "hass", void 0), k([D()], tt.prototype, "config", void 0), k([D()], tt.prototype, "inPanelView", void 0);
function nt(e) {
	let t = e;
	for (; t;) {
		if (t.tagName.toLowerCase() === "hui-panel-view") return !0;
		t = t.parentElement ?? (t.getRootNode() instanceof ShadowRoot ? t.getRootNode().host : null);
	}
	return !1;
}
var rt = {
	label: {
		temperature_outside: "TA",
		ta2: "TA2",
		expansion_valve: "EEV",
		circulation_pump: "Umwälzpumpe",
		flow_rate: "Durchfluss",
		return_flow: "Rücklauf",
		spread: "Spreizung",
		flow: "Vorlauf",
		flow_setpoint: "Vorlauf-Soll",
		pressure: "Druck",
		flow_bh: "Vorlauf BH",
		fan: "Lüfter",
		compressor: "Verdichter",
		storage: "Speicher",
		storage_setpoint: "Soll",
		backup_heater: "Heizstab"
	},
	info: {
		error_code: "Fehlercode:",
		system_diagnosis: "Diagnose:",
		operating_mode: "Modus:",
		mode_of_operating: "Betriebsart:",
		room_thermostat: "Raumthermostat:",
		thermal_power: "Therm. Leistung:",
		electric_power: "El. Leistung:",
		cop: "COP:",
		eer: "EER:",
		room_temperature: "Raum-Ist:",
		room_setpoint: "Raum-Soll:",
		status: "Status:",
		power: "Leistung:",
		room: "Raum:"
	},
	row: {
		liquid_temperature: "Kondensat",
		subcooling: "Unterkühlung",
		hot_gas_temperature: "Heißgas",
		discharge_superheat: "Überhitzung",
		hot_gas_condenser: "Heißgas",
		evaporator_temperature: "Wärmetauscher",
		evaporating_temperature: "Verdampfung",
		condensing_temperature: "Kondensation",
		refrigerant_high_pressure: "Hochdruck",
		refrigerant_low_pressure: "Niederdruck"
	},
	state: {
		unavailable: "n. v.",
		not_loaded: "Daikin Heat Pump Control ist nicht eingerichtet oder nicht geladen.",
		load_error: "Das Dashboard konnte nicht geladen werden.",
		on: "An",
		off: "Aus"
	},
	editor: {
		layout: "Layout",
		layout_auto: "Automatisch (Dark-Mode)",
		layout_light: "Glas, hell",
		layout_dark: "Glas, dunkel",
		layout_petrol: "Glas, Petrol",
		animations: "Animationen",
		background: "Hintergrund",
		show: "Hintergrund anzeigen",
		color: "Farbe",
		opacity: "Deckkraft",
		box: "Boxen",
		fill: "Füllung",
		fill_opacity: "Deckkraft Füllung",
		border: "Rahmen",
		border_opacity: "Deckkraft Rahmen",
		text: "Text",
		value_color: "Werte",
		label_color: "Beschriftungen",
		reset: "Auf das Layout zurücksetzen",
		hint: "Werte, externe Entities und die Info-Box werden in den Optionen der Integration eingestellt (Dashboard)."
	},
	panel: {
		title: "Wärmepumpe",
		settings: "Darstellung",
		save: "Speichern",
		cancel: "Abbrechen",
		save_error: "Die Darstellung konnte nicht gespeichert werden.",
		all_users: "Die Darstellung des Panels gilt für alle Nutzer.",
		tab_schema: "Schaubild",
		tab_programs: "Zeitprogramme",
		tab_defrost: "Abtauen"
	},
	card: {
		name: "Daikin Wärmepumpe",
		description: "Schema der Wärmepumpe mit allen Werten der Integration Daikin Heat Pump Control."
	},
	master: {
		claim: "Master werden",
		claim_error: "Diese Instanz konnte nicht Master werden."
	},
	debugger: {
		filter: "Filter (Text, Schlüssel, Frame)",
		clear: "Leeren",
		copy: "Kopieren",
		copied: "Kopiert",
		empty: "Keine Zeilen im Zeitraum.",
		not_loaded: "Daikin Heat Pump Control ist nicht eingerichtet oder nicht geladen.",
		event_unknown: "kein abgefragter Wert",
		event_implausible: "unplausibler Wert von {target}",
		event_no_answer: "keine Antwort: {target}",
		event_no_read_back: "kein Rücklesen nach dem Schreiben: {target}",
		event_checksum: "falsche Prüfsumme, trotzdem genutzt",
		event_dropped: "Bytes verworfen",
		event_nak: "abgelehnt (NAK): {target}",
		event_short_payload: "zu wenige Bytes für {target}",
		event_overflow: "Pufferüberlauf der Bridge: {count} verloren",
		event_detection: "Protokollerkennung",
		calc: "Berechnet",
		newest_first: "Neueste zuerst",
		export: "Exportieren",
		import: "Importieren…",
		device_indoor: "Innengerät",
		device_outdoor: "Außengerät",
		device_protocol: "Protokoll",
		device_detected: "erkannt",
		device_master: "Master",
		device_integration: "Integration",
		device_bridge: "Bridge",
		device_unknown: "–",
		device_survey: "Bestandsaufnahme vom {at}: {answer} Antworten, {nak} NAK, {none} ohne Antwort",
		device_no_survey: "Noch keine Bestandsaufnahme der UART-Register: sie läuft zu Beginn jeder Aufzeichnung.",
		yes: "ja",
		no: "nein",
		event_survey_answer: "Bestandsaufnahme {target}: Antwort",
		event_survey_nak: "Bestandsaufnahme {target}: NAK",
		event_survey_none: "Bestandsaufnahme {target}: keine Antwort",
		recording_title: "Aufzeichnungen",
		recording_start: "Aufzeichnung starten",
		recording_stop: "Aufzeichnung beenden",
		recording_duration: "Höchstdauer:",
		recording_goals: "Ziele:",
		recording_running: "läuft bis {end}",
		recording_survey: "Bestandsaufnahme der UART-Register {progress}/{total}",
		recording_not_master: "Nein: Diese Instanz war nicht die ganze Zeit Master, die Anfragen (TX) der anderen Instanz fehlen in der Aufzeichnung.",
		recording_list: "Aufzeichnungen ({count})",
		recording_empty: "Noch keine Aufzeichnungen.",
		recording_col_start: "Beginn",
		recording_col_duration: "Dauer",
		recording_col_lines: "Zeilen",
		recording_col_size: "Größe",
		recording_col_end: "Ende",
		recording_reason_done: "vollständig",
		recording_reason_stopped: "abgebrochen",
		recording_reason_restart: "unterbrochen",
		recording_reason_interrupted: "unterbrochen",
		recording_download: "Herunterladen",
		recording_delete: "Löschen",
		recording_delete_confirm: "Aufzeichnung vom {start} löschen?",
		recording_error_active: "Es läuft schon eine Aufzeichnung.",
		recording_error_not_found: "Die Aufzeichnung gibt es nicht mehr.",
		recording_error_not_loaded: "Daikin Heat Pump Control ist nicht geladen.",
		recording_error_failed: "Das hat nicht geklappt.",
		recording_error_minutes: "Diese Dauer ist nicht möglich.",
		recording_goal_hot_water: "Warmwasserbereitung",
		recording_goal_heating: "30 min Heizen",
		recording_goal_heating_progress: "30 min Heizen ({minutes} min)",
		recording_goal_defrost: "Abtauen",
		recording_goal_defrost_not_needed: "Abtauen (nicht nötig, ≥ 7 °C)",
		recording_goal_complete: "Ziele erreicht – endet in 20 min",
		recording_reason_complete: "Ziele erreicht",
		recording_reason_done_incomplete: "Höchstdauer erreicht, Ziele offen",
		recording_col_contents: "Inhalt",
		recording_contents_heating: "Heizen {duration}",
		recording_contents_hot_water: "WW {count}× ({duration})",
		recording_contents_defrost: "Abtauen {count}× ({duration})",
		recording_col_master: "TX / Master",
		can_send_title: "CAN-Nachricht senden",
		can_send_hint: "Nur in einer Entwicklungsinstanz. Erlaubt sind nur Leseanfragen; sie reihen sich in die CAN-Abfrage ein.",
		can_send_label: "Leseanfrage (Hex):",
		can_send_send: "Senden",
		can_send_preview: "Gesendet wird {frame}",
		can_send_fault_empty: "Bitte Hex-Bytes eingeben, z. B. 31 00 FA 01 99.",
		can_send_fault_character: "Nur Hex-Ziffern (0–9, A–F), Leerzeichen, Komma und 0x sind erlaubt.",
		can_send_fault_incomplete_byte: "Unvollständiges Byte: jedes Byte hat zwei Hex-Ziffern.",
		can_send_fault_not_read: "Nur Leseanfragen erlaubt: Byte 0 muss auf 1 enden (z. B. 31).",
		can_send_fault_too_long: "Zu lang: höchstens 7 Bytes.",
		can_send_fault_too_short: "Zu kurz: mindestens 3 Bytes.",
		can_send_fault_long_register_short: "Langes Register (FA): mindestens 5 Bytes.",
		can_send_no_answer: "keine Antwort (3 s)",
		can_send_word: "16 Bit: {unsigned} / mit Vorzeichen {signed}",
		can_send_empty: "Noch nichts gesendet.",
		can_send_col_time: "Zeit",
		can_send_col_sent: "Gesendet",
		can_send_col_answer: "Antwort",
		can_send_reuse: "Klicken übernimmt die Nachricht ins Textfeld",
		can_send_error_not_master: "Diese Instanz ist nicht Master.",
		can_send_error_unavailable: "Der CAN-Bus ist nicht verfügbar.",
		can_send_error_not_sent: "Nicht gesendet.",
		can_send_error_not_dev: "Nur in einer Entwicklungsinstanz.",
		can_send_error_no_can: "Kein CAN-Bus eingerichtet.",
		can_send_error_not_loaded: "Daikin Heat Pump Control ist nicht geladen.",
		can_send_error_invalid: "Keine gültige Leseanfrage.",
		can_send_error_failed: "Das hat nicht geklappt.",
		device_from_indoor: "laut Innengerät",
		device_controller: "Regler",
		recording_extra: "+ {count} Zusatzregister (1/min)",
		recording_load: "Laden",
		recording_load_title: "In den Datenbestand laden (ersetzt die Live-Daten)",
		source_live: "Quelle: Live",
		source_recording: "Quelle: Aufzeichnung vom {start}",
		source_import: "Quelle: Import „{file}“",
		source_lines: "Zeilen",
		recording_on: "Aufnahme läuft",
		recording_off: "Angehalten",
		recording_locked: "Aufzeichnung",
		recording_stop_button: "Stopp",
		recording_start_button: "Start",
		save: "Als Aufzeichnung speichern",
		save_title: "Den Live-Bestand in die Ablage der Aufzeichnungen übernehmen",
		saved: "Als Aufzeichnung gespeichert; sie steht in den Aufzeichnungen.",
		back_to_live: "Zurück zu Live",
		importing: "Import von „{file}“ wird hochgeladen und eingelesen …",
		import_failed: "Import von „{file}“ fehlgeschlagen: {reason}",
		time_span: "Zeitraum",
		time_whole: "Gesamt",
		time_live: "live",
		time_held: "angehalten · {count} neue Zeilen",
		time_newest: "Zu den neuesten",
		tab_charts: "Kennlinien",
		tab_log: "Log",
		lines_loaded: "{count} Zeilen im Zeitraum geladen",
		older: "ältere Zeilen im Zeitraum laden",
		start_of_span: "Anfang des Zeitraums – weiter zurück mit ◀",
		start_of_store: "Anfang des Bestands",
		loading: "Wird geladen …",
		recording_loaded: "Geladen",
		recording_reason_saved: "gespeichert",
		store_error_failed: "Das hat nicht geklappt ({code}).",
		store_error_no_store: "Der Datenbestand ist nicht verfügbar: das Debug-Panel ist ausgeschaltet.",
		store_error_locked: "Während einer Aufzeichnung läuft die Aufnahme immer.",
		store_error_not_live: "Nur bei Live-Daten möglich.",
		store_error_busy: "Während einer Aufzeichnung nicht möglich.",
		store_error_empty: "Der Bestand ist leer.",
		store_error_not_gzip: "keine gzip-Datei",
		store_error_unreadable: "die Datei ist nicht lesbar",
		store_error_no_lines: "keine Log-Zeilen gefunden; der Bestand ist unverändert",
		store_error_too_large: "die Datei ist zu groß (höchstens 64 MB gepackt)",
		store_error_not_found: "Die Aufzeichnung gibt es nicht mehr.",
		recording_load_error: "Laden fehlgeschlagen",
		recording_disk: "Platte: {free} frei von {total} · Aufzeichnungen: {recordings}",
		recording_disk_full: "Weniger als {min} frei: Aufzeichnen ist nicht möglich. Bitte alte Aufzeichnungen löschen oder Platz schaffen.",
		recording_reason_disk_full: "Platte voll",
		recording_error_disk_full: "Zu wenig Platz auf der Platte: Aufzeichnen ist nicht möglich.",
		store_error_disk_full: "Zu wenig Platz auf der Platte: Speichern ist nicht möglich."
	},
	short: { hot_water: "Warmwasser" },
	action: {
		dhw_run: "Warmwasser bereiten",
		dhw_run_started: "Warmwasser wird bereitet",
		dhw_run_failed: "Warmwasser bereiten fehlgeschlagen"
	},
	charts: {
		title: "Kennlinien",
		loading: "Wird geladen …",
		unavailable: "Die Diagramme von Home Assistant sind nicht verfügbar.",
		empty: "Noch keine Werte im Datenbestand.",
		no_store: "Der Datenbestand des Debuggers ist nicht verfügbar.",
		error: "Die Werte konnten nicht geladen werden.",
		choose: "Werte auswählen, um ihre Kennlinien zu sehen.",
		filter: "Werte filtern",
		none: "Auswahl leeren",
		count: "{chosen} von {count} Werten gewählt",
		unknown: "Unbekannt",
		group_dashboard: "Dashboard",
		group_measurement: "Messwerte",
		group_setting: "Einstellungen",
		remove: "Entfernen",
		no_match: "Keine Treffer",
		group_equipment: "Ausstattung",
		no_data: "Daten fehlen",
		entity_disabled: "Entity deaktiviert",
		registers: "Register",
		group_integration: "Integration"
	},
	registers: {
		loading: "Wird geladen …",
		error: "Die Register konnten nicht geladen werden.",
		unknown_only: "Nur unbekannte Bytes",
		changing_only: "Nur veränderliche",
		filter: "Register filtern",
		none: "Keine Register mit diesen Filtern.",
		register: "Register",
		changes: "Änderungen",
		bytes: "Bytes",
		choose: "Ein Register oder Byte wählen, um es zu dekodieren.",
		byte: "Byte",
		distinct: "Werte",
		min: "Min",
		max: "Max",
		known: "Bekannt",
		yes: "ja",
		format: "Format",
		divisor: "Teiler",
		mask: "Bitmaske",
		display: "Darstellung",
		display_auto: "Automatisch",
		display_line: "Kennlinie",
		display_timeline: "Zeitstrahl",
		format_u8: "8 Bit",
		format_s8: "8 Bit ±",
		format_u16be: "16 Bit BE",
		format_s16be: "16 Bit BE ±",
		format_u16le: "16 Bit LE",
		format_s16le: "16 Bit LE ±"
	},
	programs: {
		heating_1: "Heizkreis 1",
		heating_2: "Heizkreis 2",
		hot_water_1: "Warmwasser 1",
		hot_water_2: "Warmwasser 2",
		circulation: "Zirkulation",
		monday: "Montag",
		tuesday: "Dienstag",
		wednesday: "Mittwoch",
		thursday: "Donnerstag",
		friday: "Freitag",
		saturday: "Samstag",
		sunday: "Sonntag",
		short_monday: "Mo",
		short_tuesday: "Di",
		short_wednesday: "Mi",
		short_thursday: "Do",
		short_friday: "Fr",
		short_saturday: "Sa",
		short_sunday: "So",
		mon_fri: "Montag–Freitag",
		sat_sun: "Samstag–Sonntag",
		mon_sun: "Montag–Sonntag",
		loading: "Zeitprogramme werden geladen …",
		reading: "Wird gelesen …",
		none: "Die Regelung hat keine Zeitprogramme gemeldet.",
		not_master: "Diese Instanz ist nicht Master: Ändern ist nicht möglich.",
		unavailable: "Der CAN-Bus ist nicht verfügbar.",
		clock: "Uhr der RoCon: {time}",
		cycle: "Zyklus {n}",
		apply_to: "Gilt für",
		writes: "Speichern schreibt drei Werte in die Regelung (EEPROM).",
		save: "Speichern",
		cancel: "Abbrechen",
		incomplete: "Je Zyklus Start und Ende wählen oder beide leer lassen.",
		error: "Das hat nicht geklappt.",
		now: "Jetzt (Uhr der RoCon)"
	},
	defrost: {
		title_periods: "Abtauvorgänge",
		period_today: "Heute",
		period_month: "Diesen Monat",
		period_days_30: "Letzte 30 Tage",
		period_season: "Heizsaison seit {start}",
		period_total: "Gesamt",
		col_period: "Zeitraum",
		col_count: "Anzahl",
		col_time: "Zeit",
		col_average: "Mittel",
		title_days: "Abtauvorgänge je Tag (letzte 30 Tage)",
		title_events: "Letzte Abtauvorgänge",
		col_start: "Beginn",
		col_duration: "Dauer",
		col_outdoor: "Außen",
		col_return: "Rücklauf am Ende",
		col_optimized: "Optimiert",
		running: "Abtauen läuft seit {time}",
		empty: "Noch kein Abtauvorgang erfasst.",
		yes: "ja",
		no: "nein",
		unavailable: "Keine Abtau-Statistik: die Integration braucht CAN oder das Abtau-Bit des Außengeräts."
	},
	update: {
		text: "Daikin Heat Pump Control wurde aktualisiert. Bitte die Seite neu laden.",
		reload: "Neu laden"
	},
	own_values: {
		defrost_optimization: "Abtauoptimierung",
		defrost_optimization_active: "Abtauoptimierung wirksam",
		defrost_saved_mode: "Abtauoptimierung: gemerkter Modus",
		master: "Master",
		clients: "Verbundene Instanzen",
		cop_reason: "COP: Grund",
		eer_reason: "EER: Grund",
		external_electric_power: "El. Leistung (extern)",
		external_room_temperature: "Raum-Ist (extern)",
		external_room_setpoint: "Raum-Soll (extern)",
		external_hot_gas_condenser: "Heißgas am Kondensator (extern)",
		external_backup_heater_power: "Heizstab-Leistung (extern)",
		bridge: "Bridge {name}",
		option: "Option {name}"
	}
}, it = {
	label: {
		temperature_outside: "TA",
		ta2: "TA2",
		expansion_valve: "EEV",
		circulation_pump: "Circulation pump",
		flow_rate: "Flow rate",
		return_flow: "Return",
		spread: "Spread",
		flow: "Flow",
		flow_setpoint: "Setpoint",
		pressure: "Pressure",
		flow_bh: "Flow BH",
		fan: "Fan",
		compressor: "Compressor",
		storage: "Tank",
		storage_setpoint: "Setpoint",
		backup_heater: "Backup heater"
	},
	info: {
		error_code: "Error code:",
		system_diagnosis: "Diagnosis:",
		operating_mode: "Mode:",
		mode_of_operating: "Operation:",
		room_thermostat: "Room thermostat:",
		thermal_power: "Thermal power:",
		electric_power: "Electric power:",
		cop: "COP:",
		eer: "EER:",
		room_temperature: "Room:",
		room_setpoint: "Room setpoint:",
		status: "Status:",
		power: "Power:",
		room: "Room:"
	},
	row: {
		liquid_temperature: "Liquid",
		subcooling: "Subcooling",
		hot_gas_temperature: "Hot gas",
		discharge_superheat: "Superheat",
		hot_gas_condenser: "Hot gas",
		evaporator_temperature: "Heat exchanger",
		evaporating_temperature: "Evaporating",
		condensing_temperature: "Condensing",
		refrigerant_high_pressure: "High pressure",
		refrigerant_low_pressure: "Low pressure"
	},
	state: {
		unavailable: "N/A",
		not_loaded: "Daikin Heat Pump Control is not set up or not loaded.",
		load_error: "The dashboard could not be loaded.",
		on: "On",
		off: "Off"
	},
	editor: {
		layout: "Layout",
		layout_auto: "Automatic (dark mode)",
		layout_light: "Glass, light",
		layout_dark: "Glass, dark",
		layout_petrol: "Glass, petrol",
		animations: "Animations",
		background: "Background",
		show: "Show background",
		color: "Colour",
		opacity: "Opacity",
		box: "Boxes",
		fill: "Fill",
		fill_opacity: "Fill opacity",
		border: "Border",
		border_opacity: "Border opacity",
		text: "Text",
		value_color: "Values",
		label_color: "Labels",
		reset: "Reset to the layout",
		hint: "Values, external entities and the info box are set in the options of the integration (Dashboard)."
	},
	panel: {
		title: "Heat pump",
		settings: "Appearance",
		save: "Save",
		cancel: "Cancel",
		save_error: "The appearance could not be saved.",
		all_users: "The appearance of the panel applies to all users.",
		tab_schema: "Schematic",
		tab_programs: "Time programs",
		tab_defrost: "Defrost"
	},
	card: {
		name: "Daikin heat pump",
		description: "Schematic of the heat pump with all values of the Daikin Heat Pump Control integration."
	},
	master: {
		claim: "Become master",
		claim_error: "This instance could not become the master."
	},
	debugger: {
		filter: "Filter (text, key, frame)",
		clear: "Clear",
		copy: "Copy",
		copied: "Copied",
		empty: "No lines in the time span.",
		not_loaded: "Daikin Heat Pump Control is not set up or not loaded.",
		event_unknown: "no polled value",
		event_implausible: "implausible value of {target}",
		event_no_answer: "no answer: {target}",
		event_no_read_back: "no read-back of the write: {target}",
		event_checksum: "wrong checksum, used anyway",
		event_dropped: "bytes dropped",
		event_nak: "rejected (NAK): {target}",
		event_short_payload: "too few bytes for {target}",
		event_overflow: "bridge buffer overflow: {count} lost",
		event_detection: "protocol detection",
		calc: "Computed",
		newest_first: "Newest first",
		export: "Export",
		import: "Import…",
		device_indoor: "Indoor unit",
		device_outdoor: "Outdoor unit",
		device_protocol: "Protocol",
		device_detected: "detected",
		device_master: "Master",
		device_integration: "Integration",
		device_bridge: "Bridge",
		device_unknown: "–",
		device_survey: "Survey of {at}: {answer} answers, {nak} NAK, {none} without answer",
		device_no_survey: "No survey of the UART registers yet: it runs at the start of every recording.",
		yes: "yes",
		no: "no",
		event_survey_answer: "survey {target}: answer",
		event_survey_nak: "survey {target}: NAK",
		event_survey_none: "survey {target}: no answer",
		recording_title: "Recordings",
		recording_start: "Start recording",
		recording_stop: "Stop recording",
		recording_duration: "Maximum duration:",
		recording_goals: "Goals:",
		recording_running: "running until {end}",
		recording_survey: "Survey of the UART registers {progress}/{total}",
		recording_not_master: "No: this instance was not the master all the time; the requests (TX) of the other instance are missing from the recording.",
		recording_list: "Recordings ({count})",
		recording_empty: "No recordings yet.",
		recording_col_start: "Start",
		recording_col_duration: "Duration",
		recording_col_lines: "Lines",
		recording_col_size: "Size",
		recording_col_end: "End",
		recording_reason_done: "complete",
		recording_reason_stopped: "cancelled",
		recording_reason_restart: "interrupted",
		recording_reason_interrupted: "interrupted",
		recording_download: "Download",
		recording_delete: "Delete",
		recording_delete_confirm: "Delete the recording of {start}?",
		recording_error_active: "A recording is already running.",
		recording_error_not_found: "The recording no longer exists.",
		recording_error_not_loaded: "Daikin Heat Pump Control is not loaded.",
		recording_error_failed: "That did not work.",
		recording_error_minutes: "This duration is not possible.",
		recording_goal_hot_water: "Hot water run",
		recording_goal_heating: "30 min heating",
		recording_goal_heating_progress: "30 min heating ({minutes} min)",
		recording_goal_defrost: "Defrost",
		recording_goal_defrost_not_needed: "Defrost (not needed, ≥ 7 °C)",
		recording_goal_complete: "goals reached – ends in 20 min",
		recording_reason_complete: "goals reached",
		recording_reason_done_incomplete: "maximum duration reached, goals open",
		recording_col_contents: "Contents",
		recording_contents_heating: "Heating {duration}",
		recording_contents_hot_water: "DHW {count}× ({duration})",
		recording_contents_defrost: "Defrost {count}× ({duration})",
		recording_col_master: "TX / master",
		can_send_title: "Send CAN message",
		can_send_hint: "Development builds only. Only read requests are allowed; they queue up with the CAN polling.",
		can_send_label: "Read request (hex):",
		can_send_send: "Send",
		can_send_preview: "Sends {frame}",
		can_send_fault_empty: "Enter hex bytes, e.g. 31 00 FA 01 99.",
		can_send_fault_character: "Only hex digits (0–9, A–F), spaces, commas and 0x are allowed.",
		can_send_fault_incomplete_byte: "Incomplete byte: every byte has two hex digits.",
		can_send_fault_not_read: "Only read requests are allowed: byte 0 must end in 1 (e.g. 31).",
		can_send_fault_too_long: "Too long: at most 7 bytes.",
		can_send_fault_too_short: "Too short: at least 3 bytes.",
		can_send_fault_long_register_short: "Long register (FA): at least 5 bytes.",
		can_send_no_answer: "no answer (3 s)",
		can_send_word: "16 bit: {unsigned} / signed {signed}",
		can_send_empty: "Nothing sent yet.",
		can_send_col_time: "Time",
		can_send_col_sent: "Sent",
		can_send_col_answer: "Answer",
		can_send_reuse: "Click to put the message into the text field",
		can_send_error_not_master: "This instance is not the master.",
		can_send_error_unavailable: "The CAN bus is not available.",
		can_send_error_not_sent: "Not sent.",
		can_send_error_not_dev: "Development builds only.",
		can_send_error_no_can: "No CAN bus set up.",
		can_send_error_not_loaded: "Daikin Heat Pump Control is not loaded.",
		can_send_error_invalid: "Not a valid read request.",
		can_send_error_failed: "That did not work.",
		device_from_indoor: "from the indoor unit",
		device_controller: "Controller",
		recording_extra: "+ {count} extra registers (1/min)",
		recording_load: "Load",
		recording_load_title: "Load into the data (replaces the live data)",
		source_live: "Source: live",
		source_recording: "Source: recording of {start}",
		source_import: "Source: import “{file}”",
		source_lines: "lines",
		recording_on: "Recording",
		recording_off: "Stopped",
		recording_locked: "recording",
		recording_stop_button: "Stop",
		recording_start_button: "Start",
		save: "Save as recording",
		save_title: "Keep the live data as a recording in the archive",
		saved: "Saved as a recording; it is listed with the recordings.",
		back_to_live: "Back to live",
		importing: "Uploading and reading “{file}” …",
		import_failed: "Import of “{file}” failed: {reason}",
		time_span: "Time span",
		time_whole: "All",
		time_live: "live",
		time_held: "held · {count} new lines",
		time_newest: "To the newest",
		tab_charts: "Charts",
		tab_log: "Log",
		lines_loaded: "{count} lines of the time span loaded",
		older: "load older lines of the time span",
		start_of_span: "Start of the time span – further back with ◀",
		start_of_store: "Start of the data",
		loading: "Loading …",
		recording_loaded: "Loaded",
		recording_reason_saved: "saved",
		store_error_failed: "That did not work ({code}).",
		store_error_no_store: "The data store is not available: the debug panel is switched off.",
		store_error_locked: "During a recording the data is always recorded.",
		store_error_not_live: "Only with live data.",
		store_error_busy: "Not possible during a recording.",
		store_error_empty: "The data store is empty.",
		store_error_not_gzip: "not a gzip file",
		store_error_unreadable: "the file cannot be read",
		store_error_no_lines: "no log lines found; the data is unchanged",
		store_error_too_large: "the file is too large (at most 64 MB compressed)",
		store_error_not_found: "The recording no longer exists.",
		recording_load_error: "Loading failed",
		recording_disk: "Disk: {free} free of {total} · recordings: {recordings}",
		recording_disk_full: "Less than {min} free: recording is not possible. Please delete old recordings or free up space.",
		recording_reason_disk_full: "disk full",
		recording_error_disk_full: "Not enough space on the disk: recording is not possible.",
		store_error_disk_full: "Not enough space on the disk: saving is not possible."
	},
	short: { hot_water: "Hot water" },
	action: {
		dhw_run: "Make hot water",
		dhw_run_started: "Hot water is being made",
		dhw_run_failed: "Make hot water failed"
	},
	charts: {
		title: "Charts",
		loading: "Loading …",
		unavailable: "The charts of Home Assistant are not available.",
		empty: "No values in the data store yet.",
		no_store: "The data store of the debugger is not available.",
		error: "The values could not be loaded.",
		choose: "Choose values to see their charts.",
		filter: "Filter values",
		none: "Clear selection",
		count: "{chosen} of {count} values chosen",
		unknown: "Unknown",
		group_dashboard: "Dashboard",
		group_measurement: "Measurements",
		group_setting: "Settings",
		remove: "Remove",
		no_match: "No matches",
		group_equipment: "Equipment",
		no_data: "no data",
		entity_disabled: "entity disabled",
		registers: "Registers",
		group_integration: "Integration"
	},
	registers: {
		loading: "Loading …",
		error: "The registers could not be loaded.",
		unknown_only: "Only unknown bytes",
		changing_only: "Only changing",
		filter: "Filter registers",
		none: "No registers with these filters.",
		register: "Register",
		changes: "Changes",
		bytes: "Bytes",
		choose: "Choose a register or byte to decode it.",
		byte: "Byte",
		distinct: "Values",
		min: "Min",
		max: "Max",
		known: "Known",
		yes: "yes",
		format: "Format",
		divisor: "Divisor",
		mask: "Bit mask",
		display: "Display",
		display_auto: "Automatic",
		display_line: "Line",
		display_timeline: "Time line",
		format_u8: "8 Bit",
		format_s8: "8 Bit ±",
		format_u16be: "16 Bit BE",
		format_s16be: "16 Bit BE ±",
		format_u16le: "16 Bit LE",
		format_s16le: "16 Bit LE ±"
	},
	programs: {
		heating_1: "Heating 1",
		heating_2: "Heating 2",
		hot_water_1: "Hot water 1",
		hot_water_2: "Hot water 2",
		circulation: "Circulation",
		monday: "Monday",
		tuesday: "Tuesday",
		wednesday: "Wednesday",
		thursday: "Thursday",
		friday: "Friday",
		saturday: "Saturday",
		sunday: "Sunday",
		short_monday: "Mon",
		short_tuesday: "Tue",
		short_wednesday: "Wed",
		short_thursday: "Thu",
		short_friday: "Fri",
		short_saturday: "Sat",
		short_sunday: "Sun",
		mon_fri: "Monday–Friday",
		sat_sun: "Saturday–Sunday",
		mon_sun: "Monday–Sunday",
		loading: "Loading the time programs …",
		reading: "Reading …",
		none: "The controller reported no time programs.",
		not_master: "This instance is not the master: changes are not possible.",
		unavailable: "The CAN bus is not available.",
		clock: "Clock of the RoCon: {time}",
		cycle: "Cycle {n}",
		apply_to: "Applies to",
		writes: "Saving writes three values to the controller (EEPROM).",
		save: "Save",
		cancel: "Cancel",
		incomplete: "Choose start and end of each cycle or leave both empty.",
		error: "That did not work.",
		now: "Now (clock of the RoCon)"
	},
	defrost: {
		title_periods: "Defrosts",
		period_today: "Today",
		period_month: "This month",
		period_days_30: "Last 30 days",
		period_season: "Heating season since {start}",
		period_total: "Total",
		col_period: "Period",
		col_count: "Defrosts",
		col_time: "Time",
		col_average: "Average",
		title_days: "Defrosts per day (last 30 days)",
		title_events: "Last defrosts",
		col_start: "Start",
		col_duration: "Duration",
		col_outdoor: "Outside",
		col_return: "Return at the end",
		col_optimized: "Optimized",
		running: "Defrost running since {time}",
		empty: "No defrost recorded yet.",
		yes: "yes",
		no: "no",
		unavailable: "No defrost statistics: the integration needs CAN or the defrost flag of the outdoor unit."
	},
	update: {
		text: "Daikin Heat Pump Control was updated. Please reload the page.",
		reload: "Reload"
	},
	own_values: {
		defrost_optimization: "Defrost optimization",
		defrost_optimization_active: "Defrost optimization in effect",
		defrost_saved_mode: "Defrost optimization: saved mode",
		master: "Master",
		clients: "Connected instances",
		cop_reason: "COP: reason",
		eer_reason: "EER: reason",
		external_electric_power: "Electric power (external)",
		external_room_temperature: "Room temperature (external)",
		external_room_setpoint: "Room setpoint (external)",
		external_hot_gas_condenser: "Hot gas at the condenser (external)",
		external_backup_heater_power: "Backup heater power (external)",
		bridge: "Bridge {name}",
		option: "Option {name}"
	}
}, at = {
	de: rt,
	en: it,
	fr: {
		label: {
			temperature_outside: "TA",
			ta2: "TA2",
			expansion_valve: "EEV",
			circulation_pump: "Circulateur",
			flow_rate: "Débit",
			return_flow: "Retour",
			spread: "Écart",
			flow: "Départ",
			flow_setpoint: "Consigne",
			pressure: "Pression",
			flow_bh: "Départ BH",
			fan: "Ventilateur",
			compressor: "Compresseur",
			storage: "Ballon",
			storage_setpoint: "Consigne",
			backup_heater: "Appoint"
		},
		info: {
			error_code: "Code d'erreur :",
			system_diagnosis: "Diagnostic :",
			operating_mode: "Mode :",
			mode_of_operating: "Phase :",
			room_thermostat: "Thermostat :",
			thermal_power: "Puiss. thermique :",
			electric_power: "Puiss. électrique :",
			cop: "COP :",
			eer: "EER :",
			room_temperature: "Pièce :",
			room_setpoint: "Consigne pièce :",
			status: "État :",
			power: "Puissance :",
			room: "Pièce :"
		},
		row: {
			liquid_temperature: "Liquide",
			subcooling: "Sous-refroid.",
			hot_gas_temperature: "Gaz chaud",
			discharge_superheat: "Surchauffe",
			hot_gas_condenser: "Gaz chaud",
			evaporator_temperature: "Échangeur",
			evaporating_temperature: "Évaporation",
			condensing_temperature: "Condensation",
			refrigerant_high_pressure: "Haute pression",
			refrigerant_low_pressure: "Basse pression"
		},
		state: {
			unavailable: "N/D",
			not_loaded: "Daikin Heat Pump Control n'est pas configuré ou pas chargé.",
			load_error: "Le tableau de bord n'a pas pu être chargé.",
			on: "Marche",
			off: "Arrêt"
		},
		editor: {
			layout: "Disposition",
			layout_auto: "Automatique (mode sombre)",
			layout_light: "Verre, clair",
			layout_dark: "Verre, sombre",
			layout_petrol: "Verre, pétrole",
			animations: "Animations",
			background: "Arrière-plan",
			show: "Afficher l'arrière-plan",
			color: "Couleur",
			opacity: "Opacité",
			box: "Cadres",
			fill: "Remplissage",
			fill_opacity: "Opacité du remplissage",
			border: "Bordure",
			border_opacity: "Opacité de la bordure",
			text: "Texte",
			value_color: "Valeurs",
			label_color: "Libellés",
			reset: "Revenir à la disposition",
			hint: "Les valeurs, les entités externes et l'encadré d'informations se règlent dans les options de l'intégration (Tableau de bord)."
		},
		panel: {
			title: "Pompe à chaleur",
			settings: "Apparence",
			save: "Enregistrer",
			cancel: "Annuler",
			save_error: "L'apparence n'a pas pu être enregistrée.",
			all_users: "L'apparence du panneau s'applique à tous les utilisateurs.",
			tab_schema: "Schéma",
			tab_programs: "Programmes horaires",
			tab_defrost: "Dégivrage"
		},
		card: {
			name: "Pompe à chaleur Daikin",
			description: "Schéma de la pompe à chaleur avec toutes les valeurs de l'intégration Daikin Heat Pump Control."
		},
		master: {
			claim: "Devenir maître",
			claim_error: "Cette instance n'a pas pu devenir maître."
		},
		debugger: {
			filter: "Filtre (texte, clé, trame)",
			clear: "Vider",
			copy: "Copier",
			copied: "Copié",
			empty: "Aucune ligne dans la période.",
			not_loaded: "Daikin Heat Pump Control n'est pas configuré ou pas chargé.",
			event_unknown: "aucune valeur interrogée",
			event_implausible: "valeur non plausible de {target}",
			event_no_answer: "pas de réponse : {target}",
			event_no_read_back: "pas de relecture après l'écriture : {target}",
			event_checksum: "somme de contrôle incorrecte, utilisée quand même",
			event_dropped: "octets rejetés",
			event_nak: "refusé (NAK) : {target}",
			event_short_payload: "trop peu d'octets pour {target}",
			event_overflow: "dépassement du tampon du bridge : {count} perdus",
			event_detection: "détection du protocole",
			calc: "Calculé",
			newest_first: "Plus récentes en premier",
			export: "Exporter",
			import: "Importer…",
			device_indoor: "Unité intérieure",
			device_outdoor: "Unité extérieure",
			device_protocol: "Protocole",
			device_detected: "détecté",
			device_master: "Maître",
			device_integration: "Intégration",
			device_bridge: "Bridge",
			device_unknown: "–",
			device_survey: "Inventaire du {at} : {answer} réponses, {nak} NAK, {none} sans réponse",
			device_no_survey: "Pas encore d'inventaire des registres UART : il est fait au début de chaque enregistrement long.",
			yes: "oui",
			no: "non",
			event_survey_answer: "inventaire {target} : réponse",
			event_survey_nak: "inventaire {target} : NAK",
			event_survey_none: "inventaire {target} : pas de réponse",
			recording_title: "Enregistrements",
			recording_start: "Démarrer l'enregistrement",
			recording_stop: "Arrêter l'enregistrement",
			recording_duration: "Durée maximale :",
			recording_goals: "Objectifs :",
			recording_running: "en cours jusqu'à {end}",
			recording_survey: "Inventaire des registres UART {progress}/{total}",
			recording_not_master: "Non : cette instance n'était pas maître tout le temps ; les requêtes (TX) de l'autre instance manquent dans l'enregistrement.",
			recording_list: "Enregistrements ({count})",
			recording_empty: "Aucun enregistrement.",
			recording_col_start: "Début",
			recording_col_duration: "Durée",
			recording_col_lines: "Lignes",
			recording_col_size: "Taille",
			recording_col_end: "Fin",
			recording_reason_done: "complet",
			recording_reason_stopped: "annulé",
			recording_reason_restart: "interrompu",
			recording_reason_interrupted: "interrompu",
			recording_download: "Télécharger",
			recording_delete: "Supprimer",
			recording_delete_confirm: "Supprimer l'enregistrement du {start} ?",
			recording_error_active: "Un enregistrement est déjà en cours.",
			recording_error_not_found: "L'enregistrement n'existe plus.",
			recording_error_not_loaded: "Daikin Heat Pump Control n'est pas chargé.",
			recording_error_failed: "Cela n'a pas fonctionné.",
			recording_error_minutes: "Cette durée n'est pas possible.",
			recording_goal_hot_water: "Production d'eau chaude",
			recording_goal_heating: "30 min de chauffage",
			recording_goal_heating_progress: "30 min de chauffage ({minutes} min)",
			recording_goal_defrost: "Dégivrage",
			recording_goal_defrost_not_needed: "Dégivrage (inutile, ≥ 7 °C)",
			recording_goal_complete: "objectifs atteints – se termine dans 20 min",
			recording_reason_complete: "objectifs atteints",
			recording_reason_done_incomplete: "durée maximale atteinte, objectifs ouverts",
			recording_col_contents: "Contenu",
			recording_contents_heating: "Chauffage {duration}",
			recording_contents_hot_water: "ECS {count}× ({duration})",
			recording_contents_defrost: "Dégivrage {count}× ({duration})",
			recording_col_master: "TX / maître",
			can_send_title: "Envoyer un message CAN",
			can_send_hint: "Uniquement dans une instance de développement. Seules les requêtes de lecture sont permises ; elles prennent place dans l'interrogation CAN.",
			can_send_label: "Requête de lecture (hex) :",
			can_send_send: "Envoyer",
			can_send_preview: "Envoie {frame}",
			can_send_fault_empty: "Saisis des octets hex, p. ex. 31 00 FA 01 99.",
			can_send_fault_character: "Seuls les chiffres hex (0–9, A–F), les espaces, les virgules et 0x sont permis.",
			can_send_fault_incomplete_byte: "Octet incomplet : chaque octet a deux chiffres hex.",
			can_send_fault_not_read: "Seules les requêtes de lecture sont permises : l'octet 0 doit finir par 1 (p. ex. 31).",
			can_send_fault_too_long: "Trop long : 7 octets au plus.",
			can_send_fault_too_short: "Trop court : 3 octets au moins.",
			can_send_fault_long_register_short: "Registre long (FA) : 5 octets au moins.",
			can_send_no_answer: "pas de réponse (3 s)",
			can_send_word: "16 bits : {unsigned} / signé {signed}",
			can_send_empty: "Rien envoyé pour l'instant.",
			can_send_col_time: "Heure",
			can_send_col_sent: "Envoyé",
			can_send_col_answer: "Réponse",
			can_send_reuse: "Clique pour reprendre le message dans le champ",
			can_send_error_not_master: "Cette instance n'est pas maître.",
			can_send_error_unavailable: "Le bus CAN n'est pas disponible.",
			can_send_error_not_sent: "Non envoyé.",
			can_send_error_not_dev: "Uniquement dans une instance de développement.",
			can_send_error_no_can: "Aucun bus CAN configuré.",
			can_send_error_not_loaded: "Daikin Heat Pump Control n'est pas chargé.",
			can_send_error_invalid: "Requête de lecture non valide.",
			can_send_error_failed: "Cela n'a pas fonctionné.",
			device_from_indoor: "selon l'unité intérieure",
			device_controller: "Régulateur",
			recording_extra: "+ {count} registres supplémentaires (1/min)",
			recording_load: "Charger",
			recording_load_title: "Charger dans les données (remplace les données en direct)",
			source_live: "Source : direct",
			source_recording: "Source : enregistrement du {start}",
			source_import: "Source : import « {file} »",
			source_lines: "lignes",
			recording_on: "Enregistrement en cours",
			recording_off: "Arrêté",
			recording_locked: "enregistrement",
			recording_stop_button: "Arrêter",
			recording_start_button: "Démarrer",
			save: "Enregistrer comme enregistrement",
			save_title: "Conserver les données en direct comme enregistrement",
			saved: "Enregistré ; il figure parmi les enregistrements.",
			back_to_live: "Retour au direct",
			importing: "Envoi et lecture de « {file} » …",
			import_failed: "Échec de l'import de « {file} » : {reason}",
			time_span: "Période",
			time_whole: "Tout",
			time_live: "direct",
			time_held: "en pause · {count} nouvelles lignes",
			time_newest: "Aux plus récentes",
			tab_charts: "Courbes",
			tab_log: "Journal",
			lines_loaded: "{count} lignes de la période chargées",
			older: "charger des lignes plus anciennes de la période",
			start_of_span: "Début de la période – plus loin avec ◀",
			start_of_store: "Début des données",
			loading: "Chargement …",
			recording_loaded: "Chargé",
			recording_reason_saved: "enregistré",
			store_error_failed: "Cela n'a pas fonctionné ({code}).",
			store_error_no_store: "Les données ne sont pas disponibles : le panneau de débogage est désactivé.",
			store_error_locked: "Pendant un enregistrement, les données sont toujours enregistrées.",
			store_error_not_live: "Uniquement avec les données en direct.",
			store_error_busy: "Impossible pendant un enregistrement.",
			store_error_empty: "Les données sont vides.",
			store_error_not_gzip: "pas un fichier gzip",
			store_error_unreadable: "le fichier est illisible",
			store_error_no_lines: "aucune ligne trouvée ; les données sont inchangées",
			store_error_too_large: "le fichier est trop grand (64 Mo compressés au plus)",
			store_error_not_found: "L'enregistrement n'existe plus.",
			recording_load_error: "Échec du chargement",
			recording_disk: "Disque : {free} libres sur {total} · enregistrements : {recordings}",
			recording_disk_full: "Moins de {min} libres : l'enregistrement n'est pas possible. Veuillez supprimer d'anciens enregistrements ou libérer de l'espace.",
			recording_reason_disk_full: "disque plein",
			recording_error_disk_full: "Pas assez d'espace sur le disque : l'enregistrement n'est pas possible.",
			store_error_disk_full: "Pas assez d'espace sur le disque : l'enregistrement du jeu de données n'est pas possible."
		},
		short: { hot_water: "Eau chaude" },
		action: {
			dhw_run: "Préparer l'eau chaude",
			dhw_run_started: "Eau chaude en préparation",
			dhw_run_failed: "Échec de la préparation de l'eau chaude"
		},
		charts: {
			title: "Courbes",
			loading: "Chargement …",
			unavailable: "Les graphiques de Home Assistant ne sont pas disponibles.",
			empty: "Pas encore de valeurs dans les données.",
			no_store: "Les données du débogueur ne sont pas disponibles.",
			error: "Les valeurs n'ont pas pu être chargées.",
			choose: "Choisir des valeurs pour voir leurs courbes.",
			filter: "Filtrer les valeurs",
			none: "Vider la sélection",
			count: "{chosen} sur {count} valeurs choisies",
			unknown: "Inconnu",
			group_dashboard: "Tableau de bord",
			group_measurement: "Mesures",
			group_setting: "Réglages",
			remove: "Retirer",
			no_match: "Aucun résultat",
			group_equipment: "Équipement",
			no_data: "pas de données",
			entity_disabled: "entité désactivée",
			registers: "Registres",
			group_integration: "Intégration"
		},
		registers: {
			loading: "Chargement …",
			error: "Les registres n'ont pas pu être chargés.",
			unknown_only: "Octets inconnus seulement",
			changing_only: "Variables seulement",
			filter: "Filtrer les registres",
			none: "Aucun registre avec ces filtres.",
			register: "Registre",
			changes: "Changements",
			bytes: "Octets",
			choose: "Choisir un registre ou un octet pour le décoder.",
			byte: "Octet",
			distinct: "Valeurs",
			min: "Min",
			max: "Max",
			known: "Connu",
			yes: "oui",
			format: "Format",
			divisor: "Diviseur",
			mask: "Masque",
			display: "Affichage",
			display_auto: "Automatique",
			display_line: "Courbe",
			display_timeline: "Chronologie",
			format_u8: "8 Bit",
			format_s8: "8 Bit ±",
			format_u16be: "16 Bit BE",
			format_s16be: "16 Bit BE ±",
			format_u16le: "16 Bit LE",
			format_s16le: "16 Bit LE ±"
		},
		programs: {
			heating_1: "Chauffage 1",
			heating_2: "Chauffage 2",
			hot_water_1: "ECS 1",
			hot_water_2: "ECS 2",
			circulation: "Circulation",
			monday: "Lundi",
			tuesday: "Mardi",
			wednesday: "Mercredi",
			thursday: "Jeudi",
			friday: "Vendredi",
			saturday: "Samedi",
			sunday: "Dimanche",
			short_monday: "Lu",
			short_tuesday: "Ma",
			short_wednesday: "Me",
			short_thursday: "Je",
			short_friday: "Ve",
			short_saturday: "Sa",
			short_sunday: "Di",
			mon_fri: "Lundi–vendredi",
			sat_sun: "Samedi–dimanche",
			mon_sun: "Lundi–dimanche",
			loading: "Chargement des programmes horaires …",
			reading: "Lecture …",
			none: "Le régulateur n'a signalé aucun programme horaire.",
			not_master: "Cette instance n'est pas maître : modification impossible.",
			unavailable: "Le bus CAN n'est pas disponible.",
			clock: "Horloge du RoCon : {time}",
			cycle: "Plage {n}",
			apply_to: "S'applique à",
			writes: "L'enregistrement écrit trois valeurs dans le régulateur (EEPROM).",
			save: "Enregistrer",
			cancel: "Annuler",
			incomplete: "Choisir début et fin de chaque plage ou laisser les deux vides.",
			error: "Cela n'a pas fonctionné.",
			now: "Maintenant (horloge du RoCon)"
		},
		defrost: {
			title_periods: "Dégivrages",
			period_today: "Aujourd'hui",
			period_month: "Ce mois-ci",
			period_days_30: "30 derniers jours",
			period_season: "Saison de chauffe depuis le {start}",
			period_total: "Total",
			col_period: "Période",
			col_count: "Nombre",
			col_time: "Durée",
			col_average: "Moyenne",
			title_days: "Dégivrages par jour (30 derniers jours)",
			title_events: "Derniers dégivrages",
			col_start: "Début",
			col_duration: "Durée",
			col_outdoor: "Extérieur",
			col_return: "Retour à la fin",
			col_optimized: "Optimisé",
			running: "Dégivrage en cours depuis {time}",
			empty: "Aucun dégivrage enregistré.",
			yes: "oui",
			no: "non",
			unavailable: "Pas de statistiques de dégivrage : l'intégration a besoin du CAN ou du signal de dégivrage de l'unité extérieure."
		},
		update: {
			text: "Daikin Heat Pump Control a été mis à jour. Veuillez recharger la page.",
			reload: "Recharger"
		},
		own_values: {
			defrost_optimization: "Optimisation du dégivrage",
			defrost_optimization_active: "Optimisation du dégivrage active",
			defrost_saved_mode: "Optimisation du dégivrage : mode mémorisé",
			master: "Maître",
			clients: "Instances connectées",
			cop_reason: "COP : raison",
			eer_reason: "EER : raison",
			external_electric_power: "Puissance électrique (externe)",
			external_room_temperature: "Température ambiante (externe)",
			external_room_setpoint: "Consigne ambiante (externe)",
			external_hot_gas_condenser: "Gaz chaud au condenseur (externe)",
			external_backup_heater_power: "Puissance de l'appoint (externe)",
			bridge: "Bridge {name}",
			option: "Option {name}"
		}
	},
	it: {
		label: {
			temperature_outside: "TA",
			ta2: "TA2",
			expansion_valve: "EEV",
			circulation_pump: "Pompa circ.",
			flow_rate: "Portata",
			return_flow: "Ritorno",
			spread: "ΔT",
			flow: "Mandata",
			flow_setpoint: "Impostata",
			pressure: "Pressione",
			flow_bh: "Mandata BH",
			fan: "Ventilatore",
			compressor: "Compressore",
			storage: "Serbatoio",
			storage_setpoint: "Impostata",
			backup_heater: "Resistenza"
		},
		info: {
			error_code: "Codice errore:",
			system_diagnosis: "Diagnosi:",
			operating_mode: "Modo:",
			mode_of_operating: "Fase:",
			room_thermostat: "Termostato:",
			thermal_power: "Potenza termica:",
			electric_power: "Potenza elettrica:",
			cop: "COP:",
			eer: "EER:",
			room_temperature: "Ambiente:",
			room_setpoint: "Ambiente impostata:",
			status: "Stato:",
			power: "Potenza:",
			room: "Ambiente:"
		},
		row: {
			liquid_temperature: "Condensato",
			subcooling: "Sottoraffr.",
			hot_gas_temperature: "Gas caldo",
			discharge_superheat: "Surriscald.",
			hot_gas_condenser: "Gas caldo",
			evaporator_temperature: "Scambiatore",
			evaporating_temperature: "Evaporazione",
			condensing_temperature: "Condensazione",
			refrigerant_high_pressure: "Alta pressione",
			refrigerant_low_pressure: "Bassa pressione"
		},
		state: {
			unavailable: "N/D",
			not_loaded: "Daikin Heat Pump Control non è configurato o non è caricato.",
			load_error: "Impossibile caricare la dashboard.",
			on: "Acceso",
			off: "Spento"
		},
		editor: {
			layout: "Layout",
			layout_auto: "Automatico (modalità scura)",
			layout_light: "Vetro, chiaro",
			layout_dark: "Vetro, scuro",
			layout_petrol: "Vetro, petrolio",
			animations: "Animazioni",
			background: "Sfondo",
			show: "Mostra sfondo",
			color: "Colore",
			opacity: "Opacità",
			box: "Riquadri",
			fill: "Riempimento",
			fill_opacity: "Opacità riempimento",
			border: "Bordo",
			border_opacity: "Opacità bordo",
			text: "Testo",
			value_color: "Valori",
			label_color: "Etichette",
			reset: "Ripristina il layout",
			hint: "Valori, entità esterne e riquadro informazioni si impostano nelle opzioni dell'integrazione (Dashboard)."
		},
		panel: {
			title: "Pompa di calore",
			settings: "Aspetto",
			save: "Salva",
			cancel: "Annulla",
			save_error: "Impossibile salvare l'aspetto.",
			all_users: "L'aspetto del pannello vale per tutti gli utenti.",
			tab_schema: "Schema",
			tab_programs: "Programmi orari",
			tab_defrost: "Sbrinamento"
		},
		card: {
			name: "Pompa di calore Daikin",
			description: "Schema della pompa di calore con tutti i valori dell'integrazione Daikin Heat Pump Control."
		},
		master: {
			claim: "Diventa master",
			claim_error: "Questa istanza non è potuta diventare master."
		},
		debugger: {
			filter: "Filtro (testo, chiave, frame)",
			clear: "Svuota",
			copy: "Copia",
			copied: "Copiato",
			empty: "Nessuna riga nel periodo.",
			not_loaded: "Daikin Heat Pump Control non è configurato o non è caricato.",
			event_unknown: "nessun valore interrogato",
			event_implausible: "valore non plausibile di {target}",
			event_no_answer: "nessuna risposta: {target}",
			event_no_read_back: "nessuna rilettura dopo la scrittura: {target}",
			event_checksum: "checksum errato, usato comunque",
			event_dropped: "byte scartati",
			event_nak: "rifiutato (NAK): {target}",
			event_short_payload: "troppo pochi byte per {target}",
			event_overflow: "overflow del buffer del bridge: {count} persi",
			event_detection: "rilevamento del protocollo",
			calc: "Calcolato",
			newest_first: "Più recenti prima",
			export: "Esporta",
			import: "Importa…",
			device_indoor: "Unità interna",
			device_outdoor: "Unità esterna",
			device_protocol: "Protocollo",
			device_detected: "rilevato",
			device_master: "Master",
			device_integration: "Integrazione",
			device_bridge: "Bridge",
			device_unknown: "–",
			device_survey: "Rilevamento del {at}: {answer} risposte, {nak} NAK, {none} senza risposta",
			device_no_survey: "Nessun rilevamento dei registri UART: viene eseguito all'inizio di ogni registrazione.",
			yes: "sì",
			no: "no",
			event_survey_answer: "rilevamento {target}: risposta",
			event_survey_nak: "rilevamento {target}: NAK",
			event_survey_none: "rilevamento {target}: nessuna risposta",
			recording_title: "Registrazioni",
			recording_start: "Avvia registrazione",
			recording_stop: "Termina registrazione",
			recording_duration: "Durata massima:",
			recording_goals: "Obiettivi:",
			recording_running: "in corso fino a {end}",
			recording_survey: "Rilevamento dei registri UART {progress}/{total}",
			recording_not_master: "No: questa istanza non è stata master per tutto il tempo; le richieste (TX) dell'altra istanza mancano nella registrazione.",
			recording_list: "Registrazioni ({count})",
			recording_empty: "Ancora nessuna registrazione.",
			recording_col_start: "Inizio",
			recording_col_duration: "Durata",
			recording_col_lines: "Righe",
			recording_col_size: "Dimensione",
			recording_col_end: "Fine",
			recording_reason_done: "completa",
			recording_reason_stopped: "annullata",
			recording_reason_restart: "interrotta",
			recording_reason_interrupted: "interrotta",
			recording_download: "Scarica",
			recording_delete: "Elimina",
			recording_delete_confirm: "Eliminare la registrazione del {start}?",
			recording_error_active: "Una registrazione è già in corso.",
			recording_error_not_found: "La registrazione non esiste più.",
			recording_error_not_loaded: "Daikin Heat Pump Control non è caricato.",
			recording_error_failed: "Non ha funzionato.",
			recording_error_minutes: "Questa durata non è possibile.",
			recording_goal_hot_water: "Produzione di acqua calda",
			recording_goal_heating: "30 min di riscaldamento",
			recording_goal_heating_progress: "30 min di riscaldamento ({minutes} min)",
			recording_goal_defrost: "Sbrinamento",
			recording_goal_defrost_not_needed: "Sbrinamento (non necessario, ≥ 7 °C)",
			recording_goal_complete: "obiettivi raggiunti – termina tra 20 min",
			recording_reason_complete: "obiettivi raggiunti",
			recording_reason_done_incomplete: "durata massima raggiunta, obiettivi aperti",
			recording_col_contents: "Contenuto",
			recording_contents_heating: "Riscaldamento {duration}",
			recording_contents_hot_water: "ACS {count}× ({duration})",
			recording_contents_defrost: "Sbrinamento {count}× ({duration})",
			recording_col_master: "TX / master",
			can_send_title: "Invia messaggio CAN",
			can_send_hint: "Solo in un'istanza di sviluppo. Sono ammesse solo richieste di lettura; si mettono in coda con l'interrogazione CAN.",
			can_send_label: "Richiesta di lettura (hex):",
			can_send_send: "Invia",
			can_send_preview: "Invia {frame}",
			can_send_fault_empty: "Inserisci byte hex, p. es. 31 00 FA 01 99.",
			can_send_fault_character: "Sono ammesse solo cifre hex (0–9, A–F), spazi, virgole e 0x.",
			can_send_fault_incomplete_byte: "Byte incompleto: ogni byte ha due cifre hex.",
			can_send_fault_not_read: "Sono ammesse solo richieste di lettura: il byte 0 deve finire con 1 (p. es. 31).",
			can_send_fault_too_long: "Troppo lungo: al massimo 7 byte.",
			can_send_fault_too_short: "Troppo corto: almeno 3 byte.",
			can_send_fault_long_register_short: "Registro lungo (FA): almeno 5 byte.",
			can_send_no_answer: "nessuna risposta (3 s)",
			can_send_word: "16 bit: {unsigned} / con segno {signed}",
			can_send_empty: "Ancora niente inviato.",
			can_send_col_time: "Ora",
			can_send_col_sent: "Inviato",
			can_send_col_answer: "Risposta",
			can_send_reuse: "Clicca per riprendere il messaggio nel campo",
			can_send_error_not_master: "Questa istanza non è master.",
			can_send_error_unavailable: "Il bus CAN non è disponibile.",
			can_send_error_not_sent: "Non inviato.",
			can_send_error_not_dev: "Solo in un'istanza di sviluppo.",
			can_send_error_no_can: "Nessun bus CAN configurato.",
			can_send_error_not_loaded: "Daikin Heat Pump Control non è caricato.",
			can_send_error_invalid: "Richiesta di lettura non valida.",
			can_send_error_failed: "Non ha funzionato.",
			device_from_indoor: "secondo l'unità interna",
			device_controller: "Regolatore",
			recording_extra: "+ {count} registri aggiuntivi (1/min)",
			recording_load: "Carica",
			recording_load_title: "Carica nei dati (sostituisce i dati live)",
			source_live: "Fonte: live",
			source_recording: "Fonte: registrazione del {start}",
			source_import: "Fonte: import “{file}”",
			source_lines: "righe",
			recording_on: "Registrazione in corso",
			recording_off: "Fermato",
			recording_locked: "registrazione",
			recording_stop_button: "Ferma",
			recording_start_button: "Avvia",
			save: "Salva come registrazione",
			save_title: "Conserva i dati live come registrazione nell'archivio",
			saved: "Salvato come registrazione; è elencato tra le registrazioni.",
			back_to_live: "Torna al live",
			importing: "Caricamento e lettura di “{file}” …",
			import_failed: "Import di “{file}” non riuscito: {reason}",
			time_span: "Periodo",
			time_whole: "Tutto",
			time_live: "live",
			time_held: "in pausa · {count} nuove righe",
			time_newest: "Alle più recenti",
			tab_charts: "Curve",
			tab_log: "Log",
			lines_loaded: "{count} righe del periodo caricate",
			older: "carica righe più vecchie del periodo",
			start_of_span: "Inizio del periodo – più indietro con ◀",
			start_of_store: "Inizio dei dati",
			loading: "Caricamento …",
			recording_loaded: "Caricato",
			recording_reason_saved: "salvato",
			store_error_failed: "Non ha funzionato ({code}).",
			store_error_no_store: "I dati non sono disponibili: il pannello di debug è disattivato.",
			store_error_locked: "Durante una registrazione i dati vengono sempre registrati.",
			store_error_not_live: "Solo con i dati live.",
			store_error_busy: "Non possibile durante una registrazione.",
			store_error_empty: "I dati sono vuoti.",
			store_error_not_gzip: "non è un file gzip",
			store_error_unreadable: "il file non è leggibile",
			store_error_no_lines: "nessuna riga trovata; i dati sono invariati",
			store_error_too_large: "il file è troppo grande (al massimo 64 MB compresso)",
			store_error_not_found: "La registrazione non esiste più.",
			recording_load_error: "Caricamento non riuscito",
			recording_disk: "Disco: {free} liberi su {total} · registrazioni: {recordings}",
			recording_disk_full: "Meno di {min} liberi: la registrazione non è possibile. Eliminare vecchie registrazioni o liberare spazio.",
			recording_reason_disk_full: "disco pieno",
			recording_error_disk_full: "Spazio insufficiente sul disco: la registrazione non è possibile.",
			store_error_disk_full: "Spazio insufficiente sul disco: il salvataggio non è possibile."
		},
		short: { hot_water: "Acqua calda" },
		action: {
			dhw_run: "Prepara acqua calda",
			dhw_run_started: "Preparazione dell'acqua calda avviata",
			dhw_run_failed: "Preparazione dell'acqua calda non riuscita"
		},
		charts: {
			title: "Curve",
			loading: "Caricamento …",
			unavailable: "I grafici di Home Assistant non sono disponibili.",
			empty: "Ancora nessun valore nei dati.",
			no_store: "I dati del debugger non sono disponibili.",
			error: "Impossibile caricare i valori.",
			choose: "Scegliere i valori per vederne le curve.",
			filter: "Filtra valori",
			none: "Svuota selezione",
			count: "{chosen} di {count} valori scelti",
			unknown: "Sconosciuto",
			group_dashboard: "Dashboard",
			group_measurement: "Misure",
			group_setting: "Impostazioni",
			remove: "Rimuovi",
			no_match: "Nessun risultato",
			group_equipment: "Dotazione",
			no_data: "dati mancanti",
			entity_disabled: "entità disattivata",
			registers: "Registri",
			group_integration: "Integrazione"
		},
		registers: {
			loading: "Caricamento …",
			error: "Impossibile caricare i registri.",
			unknown_only: "Solo byte sconosciuti",
			changing_only: "Solo variabili",
			filter: "Filtra registri",
			none: "Nessun registro con questi filtri.",
			register: "Registro",
			changes: "Modifiche",
			bytes: "Byte",
			choose: "Scegli un registro o un byte da decodificare.",
			byte: "Byte",
			distinct: "Valori",
			min: "Min",
			max: "Max",
			known: "Noto",
			yes: "sì",
			format: "Formato",
			divisor: "Divisore",
			mask: "Maschera",
			display: "Visualizzazione",
			display_auto: "Automatica",
			display_line: "Curva",
			display_timeline: "Linea temporale",
			format_u8: "8 Bit",
			format_s8: "8 Bit ±",
			format_u16be: "16 Bit BE",
			format_s16be: "16 Bit BE ±",
			format_u16le: "16 Bit LE",
			format_s16le: "16 Bit LE ±"
		},
		programs: {
			heating_1: "Riscaldamento 1",
			heating_2: "Riscaldamento 2",
			hot_water_1: "ACS 1",
			hot_water_2: "ACS 2",
			circulation: "Ricircolo",
			monday: "Lunedì",
			tuesday: "Martedì",
			wednesday: "Mercoledì",
			thursday: "Giovedì",
			friday: "Venerdì",
			saturday: "Sabato",
			sunday: "Domenica",
			short_monday: "Lu",
			short_tuesday: "Ma",
			short_wednesday: "Me",
			short_thursday: "Gi",
			short_friday: "Ve",
			short_saturday: "Sa",
			short_sunday: "Do",
			mon_fri: "Lunedì–venerdì",
			sat_sun: "Sabato–domenica",
			mon_sun: "Lunedì–domenica",
			loading: "Caricamento dei programmi orari …",
			reading: "Lettura …",
			none: "Il regolatore non ha segnalato programmi orari.",
			not_master: "Questa istanza non è master: modifiche non possibili.",
			unavailable: "Il bus CAN non è disponibile.",
			clock: "Orologio del RoCon: {time}",
			cycle: "Fascia {n}",
			apply_to: "Vale per",
			writes: "Il salvataggio scrive tre valori nel regolatore (EEPROM).",
			save: "Salva",
			cancel: "Annulla",
			incomplete: "Scegliere inizio e fine di ogni fascia o lasciare entrambi vuoti.",
			error: "Non ha funzionato.",
			now: "Adesso (orologio del RoCon)"
		},
		defrost: {
			title_periods: "Sbrinamenti",
			period_today: "Oggi",
			period_month: "Questo mese",
			period_days_30: "Ultimi 30 giorni",
			period_season: "Stagione di riscaldamento dal {start}",
			period_total: "Totale",
			col_period: "Periodo",
			col_count: "Numero",
			col_time: "Tempo",
			col_average: "Media",
			title_days: "Sbrinamenti al giorno (ultimi 30 giorni)",
			title_events: "Ultimi sbrinamenti",
			col_start: "Inizio",
			col_duration: "Durata",
			col_outdoor: "Esterno",
			col_return: "Ritorno alla fine",
			col_optimized: "Ottimizzato",
			running: "Sbrinamento in corso dalle {time}",
			empty: "Nessuno sbrinamento registrato.",
			yes: "sì",
			no: "no",
			unavailable: "Nessuna statistica di sbrinamento: l'integrazione richiede il CAN o il flag di sbrinamento dell'unità esterna."
		},
		update: {
			text: "Daikin Heat Pump Control è stato aggiornato. Ricarica la pagina.",
			reload: "Ricarica"
		},
		own_values: {
			defrost_optimization: "Ottimizzazione sbrinamento",
			defrost_optimization_active: "Ottimizzazione sbrinamento attiva",
			defrost_saved_mode: "Ottimizzazione sbrinamento: modo memorizzato",
			master: "Master",
			clients: "Istanze collegate",
			cop_reason: "COP: motivo",
			eer_reason: "EER: motivo",
			external_electric_power: "Potenza elettrica (esterna)",
			external_room_temperature: "Temperatura ambiente (esterna)",
			external_room_setpoint: "Setpoint ambiente (esterno)",
			external_hot_gas_condenser: "Gas caldo al condensatore (esterno)",
			external_backup_heater_power: "Potenza resistenza (esterna)",
			bridge: "Bridge {name}",
			option: "Opzione {name}"
		}
	}
};
function A(e) {
	let t = (e ?? "").split("-")[0]?.toLowerCase() ?? "";
	return t in at ? t : "en";
}
function j(e, t) {
	let [n, r] = t.split(".", 2), i = (e) => e[n]?.[r];
	return i(at[A(e)] ?? it) ?? i(it) ?? t;
}
function ot(e, t) {
	let n = (t) => {
		let n = j(e, `own_values.${t}`);
		return n === `own_values.${t}` ? void 0 : n;
	};
	for (let e of ["bridge", "option"]) if (t.startsWith(`${e}_`)) return n(e)?.replace("{name}", t.slice(e.length + 1));
	return n(t);
}
// src/editor.ts
var st = { number: {
	min: 0,
	max: 100,
	step: 1,
	mode: "slider",
	unit_of_measurement: "%"
} }, ct = { color_rgb: {} };
function lt(e) {
	let t = (t) => j(e, `editor.${t}`);
	return [
		{
			name: "layout",
			selector: { select: {
				mode: "dropdown",
				options: We.map((e) => ({
					value: e,
					label: t(`layout_${e}`)
				}))
			} }
		},
		{
			name: "animations",
			selector: { boolean: {} }
		},
		{
			name: "background",
			type: "expandable",
			title: t("background"),
			schema: [
				{
					name: "show",
					selector: { boolean: {} }
				},
				{
					name: "color",
					selector: ct
				},
				{
					name: "opacity",
					selector: st
				}
			]
		},
		{
			name: "box",
			type: "expandable",
			title: t("box"),
			schema: [
				{
					name: "fill",
					selector: ct
				},
				{
					name: "fill_opacity",
					selector: st
				},
				{
					name: "border",
					selector: ct
				},
				{
					name: "border_opacity",
					selector: st
				}
			]
		},
		{
			name: "text",
			type: "expandable",
			title: t("text"),
			schema: [{
				name: "value_color",
				selector: ct
			}, {
				name: "label_color",
				selector: ct
			}]
		}
	];
}
function ut(e) {
	return {
		...e,
		layout: e.layout ?? "auto",
		animations: e.animations !== !1,
		background: {
			show: !0,
			...e.background
		}
	};
}
async function dt() {
	customElements.get("ha-form") || await ((await window.loadCardHelpers?.())?.createCardElement({
		type: "entities",
		entities: []
	}))?.constructor.getConfigElement?.();
}
var ft = class extends T {
	constructor(...e) {
		super(...e), this.config = {}, this.formReady = !1;
	}
	setConfig(e) {
		this.config = e;
	}
	connectedCallback() {
		super.connectedCallback(), dt().then(() => this.formReady = !0);
	}
	get language() {
		return A(this.hass?.locale?.language ?? this.hass?.language);
	}
	render() {
		let e = this.language;
		return b`
      ${this.formReady ? b`<ha-form
              .hass=${this.hass}
              .data=${ut(this.config)}
              .schema=${lt(e)}
              .computeLabel=${(t) => j(e, `editor.${t.name}`)}
              @value-changed=${this.valueChanged}
            ></ha-form>` : ""}
      <div class="actions">
        <button type="button" @click=${this.reset}>
          ${j(e, "editor.reset")}
        </button>
      </div>
      <p class="hint">${j(e, "editor.hint")}</p>
    `;
	}
	valueChanged(e) {
		e.stopPropagation(), this.changed({
			...this.config,
			...e.detail.value
		});
	}
	reset() {
		let e = this.config.type;
		this.changed(e === void 0 ? {} : { type: e });
	}
	changed(e) {
		this.config = Qe(e), this.dispatchEvent(new CustomEvent("config-changed", {
			detail: { config: this.config },
			bubbles: !0,
			composed: !0
		}));
	}
	static {
		this.styles = o`
    .actions {
      display: flex;
      justify-content: flex-end;
      margin-top: 12px;
    }
    button {
      font: inherit;
      color: var(--primary-color);
      background: none;
      border: 1px solid var(--divider-color);
      border-radius: 18px;
      padding: 6px 14px;
      cursor: pointer;
    }
    .hint {
      color: var(--secondary-text-color);
      font-size: 0.9em;
    }
  `;
	}
};
k([E({ attribute: !1 })], ft.prototype, "hass", void 0), k([E({ attribute: !1 })], ft.prototype, "config", void 0), k([D()], ft.prototype, "formReady", void 0);
// src/format.ts
var pt = /* @__PURE__ */ new Set([
	"sensor",
	"number",
	"input_number"
]), mt = {
	mW: 1e-6,
	W: .001,
	kW: 1,
	MW: 1e3,
	GW: 1e6
}, ht = (e) => e === "unknown" || e === "unavailable";
function gt(e) {
	if (!e || ht(e.state) || e.state.trim() === "") return;
	let t = Number(e.state);
	return Number.isFinite(t) ? t : void 0;
}
function _t(e, t, n) {
	let r = e.locale?.language ?? e.language;
	if (ht(t.state)) return n.dashUnknown ? {
		text: "---",
		state: "normal"
	} : {
		text: j(r, "state.unavailable"),
		state: "unavailable"
	};
	let i = t.entity_id.split(".")[0] ?? "";
	if (i === "climate" && n.climate) return vt(e, t, n, r);
	let a = gt(t);
	if (a !== void 0 && pt.has(i)) {
		let e = a, i = t.attributes.unit_of_measurement, o = typeof i == "string" ? mt[i] : void 0;
		n.kilowatts && o !== void 0 && (e = a * o, i = "kW");
		let s = new Intl.NumberFormat(r, {
			minimumFractionDigits: n.digits,
			maximumFractionDigits: n.digits
		}).format(e);
		return {
			text: typeof i == "string" && i ? `${s} ${i}` : s,
			state: "normal"
		};
	}
	if ((i === "switch" || i === "input_boolean" || i === "binary_sensor" && n.onOff) && (t.state === "on" || t.state === "off")) return {
		text: j(r, `state.${t.state}`),
		state: "normal"
	};
	let o = n.short?.[t.state];
	return o ? {
		text: j(r, `short.${o}`),
		state: "normal"
	} : {
		text: e.formatEntityState?.(t) ?? t.state,
		state: "normal"
	};
}
function vt(e, t, n, r) {
	let i = (e) => typeof e == "number" && Number.isFinite(e) ? new Intl.NumberFormat(r, {
		minimumFractionDigits: n.digits,
		maximumFractionDigits: n.digits
	}).format(e) : void 0, a = t.attributes, o;
	if (n.climate === "current") o = i(a.current_temperature);
	else {
		o = i(a.temperature);
		let e = i(a.target_temp_low), t = i(a.target_temp_high);
		o === void 0 && e !== void 0 && t !== void 0 && (o = `${e}–${t}`);
	}
	if (o === void 0) return {
		text: "---",
		state: "normal"
	};
	let s = e.config?.unit_system?.temperature ?? "°C";
	return {
		text: `${o} ${s}`,
		state: "normal"
	};
}
function yt(e) {
	return e.search(/[,.]\d/);
}
// src/matrix.ts
var bt = [
	1,
	0,
	0,
	1,
	0,
	0
];
function xt(e, t) {
	return [
		e[0] * t[0] + e[2] * t[1],
		e[1] * t[0] + e[3] * t[1],
		e[0] * t[2] + e[2] * t[3],
		e[1] * t[2] + e[3] * t[3],
		e[0] * t[4] + e[2] * t[5] + e[4],
		e[1] * t[4] + e[3] * t[5] + e[5]
	];
}
function St(e) {
	let t = e[0] * e[3] - e[1] * e[2];
	return [
		e[3] / t,
		-e[1] / t,
		-e[2] / t,
		e[0] / t,
		(e[2] * e[5] - e[3] * e[4]) / t,
		(e[1] * e[4] - e[0] * e[5]) / t
	];
}
function Ct(e, t, n) {
	return [e[0] * t + e[2] * n + e[4], e[1] * t + e[3] * n + e[5]];
}
function wt(e) {
	let t = bt;
	if (!e) return t;
	for (let [, n, r] of e.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
		let e = (r ?? "").split(/[\s,]+/).filter((e) => e !== "").map(Number), i = bt;
		switch (n) {
			case "translate":
				i = [
					1,
					0,
					0,
					1,
					e[0] ?? 0,
					e[1] ?? 0
				];
				break;
			case "scale":
				i = [
					e[0] ?? 1,
					0,
					0,
					e[1] ?? e[0] ?? 1,
					0,
					0
				];
				break;
			case "rotate": {
				let t = (e[0] ?? 0) * Math.PI / 180, n = Math.cos(t), r = Math.sin(t), [a = 0, o = 0] = [e[1], e[2]];
				i = xt(xt([
					1,
					0,
					0,
					1,
					a,
					o
				], [
					n,
					r,
					-r,
					n,
					0,
					0
				]), [
					1,
					0,
					0,
					1,
					-a,
					-o
				]);
				break;
			}
			case "matrix": e.length === 6 && (i = e);
		}
		t = xt(t, i);
	}
	return t;
}
function Tt(e, t) {
	let n = [];
	for (let r = e; r && r !== t;) n.unshift(r), r = r.parentElement;
	return n.reduce((e, t) => xt(e, wt(t.getAttribute("transform"))), bt);
}
// src/values.ts
var M = { framed: !0 }, Et = [
	{
		id: "TA",
		...M
	},
	{
		id: "TA2",
		...M
	},
	{
		id: "EEV",
		...M
	},
	{
		id: "Kondensat",
		...M
	},
	{
		id: "Umwaelzpumpe",
		...M
	},
	{
		id: "Durchfluss",
		...M
	},
	{
		id: "Ruecklauf",
		...M
	},
	{
		id: "Verdampfer",
		...M
	},
	{
		id: "hot_gas",
		...M
	},
	{
		id: "Kondensation",
		...M
	},
	{
		id: "hot_gas_condenser",
		...M
	},
	{
		id: "Spreizung",
		...M
	},
	{
		id: "Vorlauf",
		...M
	},
	{
		id: "Vorlauf-Soll",
		...M
	},
	{
		id: "Druck",
		...M
	},
	{
		id: "Vorlauf-BH",
		...M
	},
	{
		id: "Luefter",
		...M
	},
	{
		id: "Verdichter",
		...M
	},
	{
		id: "Speicher",
		...M
	},
	{
		id: "Speicher-Soll",
		...M
	},
	{
		id: "buh",
		...M
	},
	{
		id: "dhw_run",
		...M,
		fontSize: 46
	},
	{
		id: "DHW-Valve",
		fontSize: 40
	},
	{
		id: "BPV-Valve",
		fontSize: 40
	},
	{
		id: "Info",
		...M,
		fontSize: 40,
		alignLeft: !0,
		info: !0
	}
], Dt = {
	error_code: ["system_diagnosis", "status"],
	thermal_power: ["electric_power", "power"],
	room_temperature: ["room_setpoint", "room"]
}, N = { digits: 1 }, P = { digits: 0 }, Ot = {
	digits: 1,
	dashUnknown: !0
}, kt = {
	digits: 1,
	hideUnknown: !0
}, At = {
	digits: 1,
	kilowatts: !0
}, jt = {
	temperature_outside: N,
	ta2: N,
	expansion_valve: P,
	liquid_temperature: N,
	subcooling: Ot,
	circulation_pump: {
		digits: 0,
		onOff: !0
	},
	flow_rate: P,
	tr: N,
	evaporator_temperature: N,
	hot_gas_temperature: N,
	discharge_superheat: Ot,
	evaporating_temperature: kt,
	refrigerant_low_pressure: kt,
	hot_gas_condenser: N,
	condensing_temperature: kt,
	refrigerant_high_pressure: kt,
	temperature_spread: N,
	tv: N,
	target_supply_temperature: N,
	water_pressure: N,
	tvbh: N,
	tv_uart: N,
	tr_uart: N,
	tvbh_uart: N,
	fan_speed: P,
	compressor_speed: P,
	hot_water_temperature: N,
	hot_water_setpoint: N,
	backup_heater_power: At,
	dhw_mixer_position: P,
	bypass_valve: P,
	error_code: N,
	system_diagnosis: N,
	room_thermostat: N,
	operating_mode: N,
	mode_of_operating: {
		...N,
		short: { hot_water: "hot_water" }
	},
	thermal_power: At,
	electric_power: At,
	cop: {
		digits: 1,
		dashUnknown: !0
	},
	room_temperature: {
		...N,
		climate: "current"
	},
	room_setpoint: {
		...N,
		climate: "target"
	},
	dhw_run: {
		digits: 0,
		press: !0
	}
}, Mt = [
	"temperature_spread",
	"thermal_power",
	"cop",
	"eer"
], Nt = "http://www.w3.org/2000/svg", F = (e, t) => parseFloat(e.getAttribute(t) ?? "0") || 0, Pt = (e, t = {}) => {
	let n = document.createElementNS(Nt, e);
	for (let [e, r] of Object.entries(t)) n.setAttribute(e, r);
	return n;
}, I = (e, t, n) => {
	e.getAttribute(t) !== n && e.setAttribute(t, n);
}, L = (e, t) => {
	e.hasAttribute(t) && e.removeAttribute(t);
}, Ft = (e, t, n) => {
	e.style.getPropertyValue(t) !== n && e.style.setProperty(t, n);
}, It = (e, t) => {
	e.style.getPropertyValue(t) !== "" && e.style.removeProperty(t);
}, R = (e, t) => {
	e && Ft(e, "display", t ? "" : "none");
}, Lt = /* @__PURE__ */ new WeakMap(), Rt = (e, t) => {
	try {
		return JSON.parse(e.getAttribute(t) ?? "{}");
	} catch {
		return {};
	}
}, zt = (e, t) => {
	try {
		return JSON.parse(e.getAttribute(t) ?? "null") ?? void 0;
	} catch {
		return;
	}
}, Bt = (e, t) => {
	let n = t(e.id)?.state;
	if (n === void 0 || n === "unknown" || n === "unavailable") return "unknown";
	let r = Array.isArray(e.value) ? e.value : [e.value];
	return (e.mode === "gt0" ? parseFloat(n) > 0 : e.mode === "ge" ? parseFloat(n) >= parseFloat(String(r[0])) : e.mode === "eq" ? r.includes(n) : n === "on" || parseFloat(n) > 0) ? "on" : "off";
}, Vt = (e) => (e.match(/-?[\d.]+/g) ?? []).map(Number), Ht = class {
	constructor(e, t, n) {
		this.language = n, this.groups = [], this.cooling = !1, this.entityState = () => void 0;
		let r = new DOMParser().parseFromString(e, "image/svg+xml").documentElement;
		if (r.tagName.toLowerCase() !== "svg") throw Error("Not an SVG layout");
		this.svg = document.importNode(r, !0), this.svg.setAttribute("preserveAspectRatio", "xMidYMid meet"), this.svg.setAttribute("data-animations", t.animations === !1 ? "off" : "on"), this.style = this.layoutStyle(t), this.runMap = Rt(this.svg, "data-run-map"), this.tempVars = Rt(this.svg, "data-temp-vars"), this.reverse = zt(this.svg, "data-reverse");
		for (let e of Et) {
			let t = this.find(e.id);
			t && this.groups.push(this.buildGroup(e, t));
		}
	}
	find(e) {
		return this.svg.querySelector(`[id="${e}"]`);
	}
	layoutStyle(e) {
		let t = (e) => this.svg.getAttribute(e) ?? void 0, n = {
			radius: t("data-box-radius"),
			fill: t("data-box-fill"),
			stroke: t("data-box-stroke"),
			strokeWidth: t("data-box-stroke-width"),
			text: t("data-text-color"),
			label: t("data-label-color"),
			ownStates: this.svg.hasAttribute("data-own-state-style")
		}, { box: r, text: i, background: a } = e;
		if (n.fill = Je(r?.fill, r?.fill_opacity, n.fill) ?? n.fill, n.stroke = Je(r?.border, r?.border_opacity, n.stroke) ?? n.stroke, n.text = Je(i?.value_color, void 0, void 0) ?? n.text, n.label = Je(i?.label_color, void 0, void 0) ?? n.label, a?.show === !1) this.svg.setAttribute("data-bg", "off");
		else {
			let e = Je(a?.color, void 0, void 0);
			if (e && this.svg.style.setProperty("--bg-color", e), a?.opacity !== void 0) {
				let e = Math.min(100, Math.max(0, a.opacity)) / 100;
				this.svg.style.setProperty("--bg-opacity", String(e));
			}
		}
		return n;
	}
	boxStyle(e, t) {
		e.setAttribute("fill", t), e.setAttribute("stroke", this.style.stroke ?? "#000000"), e.setAttribute("stroke-width", this.style.strokeWidth ?? "2px"), this.style.radius !== void 0 && (e.setAttribute("rx", this.style.radius), e.setAttribute("ry", this.style.radius));
	}
	buildGroup(e, t) {
		let n = [...t.querySelectorAll("rect")], r = t.querySelector("rect[data-label]"), i = n.filter((e) => e.hasAttribute("data-value") || /_val(ue)?$/.test(e.id)).sort((e, t) => F(e, "y") - F(t, "y")), a = Math.min(...n.map((e) => F(e, "y"))), o = parseFloat(this.style.radius ?? "0") > 0, s = this.style.fill ?? "none", c = {
			spec: e,
			element: t,
			top: a,
			slots: i.map((e) => F(e, "y")),
			rows: [],
			hasLabel: r !== null,
			anchorRight: t.getAttribute("data-anchor") === "right",
			left: Math.min(...n.map((e) => F(e, "x"))),
			width: Math.max(...n.map((e) => F(e, "x") + F(e, "width"))) - Math.min(...n.map((e) => F(e, "x"))),
			leaders: [...this.svg.querySelectorAll(`path[data-box="${e.id}"]`)],
			bottomLeaders: [],
			shift: 0,
			tagY: F(t, "data-tag-y")
		}, l = parseFloat(t.getAttribute("data-sep") ?? "");
		Number.isFinite(l) && (c.separator = l);
		let u = parseFloat(t.getAttribute("data-words") ?? "");
		Number.isFinite(u) && (c.words = u);
		let d = parseFloat(t.getAttribute("data-word-gap") ?? "");
		Number.isFinite(d) && (c.wordGap = d);
		let f = parseFloat(t.getAttribute("data-tag-x") ?? "");
		Number.isFinite(f) && (c.tagX = f);
		let ee = parseFloat(t.getAttribute("data-tag-shift") ?? "");
		if (Number.isFinite(ee) && (c.tagShift = ee), e.framed && o) {
			let r = Math.min(...n.map((e) => F(e, "x"))), i = Math.max(...n.map((e) => F(e, "x") + F(e, "width"))), o = Math.max(...n.map((e) => F(e, "y") + F(e, "height"))), l = Pt("rect", {
				id: `${e.id}_rect`,
				x: String(r),
				y: String(a),
				width: String(i - r),
				height: String(o - a)
			});
			this.boxStyle(l, s), t.insertBefore(l, t.firstChild), c.frame = l;
		}
		if (r) {
			let e = this.createText(r, 35);
			e.setAttribute("fill", this.style.label ?? "#808080"), e.setAttribute("x", String(F(r, "x") + F(r, "width") / 2)), e.setAttribute("y", String(F(r, "y") + F(r, "height") / 2 + 3)), e.setAttribute("text-anchor", "middle"), e.textContent = j(this.language, `label.${r.getAttribute("data-label") ?? ""}`), t.appendChild(e), c.labelText = e, c.frame ? r.remove() : (this.boxStyle(r, s), c.labelRect = r);
		}
		return i.forEach((n, i) => {
			let a = {
				value: n.getAttribute("data-value"),
				reversed: n.getAttribute("data-value-reversed"),
				rect: n,
				height: F(n, "height")
			};
			e.framed && (c.frame ? (n.setAttribute("fill", "none"), n.setAttribute("stroke", "none"), (r || e.info || i > 0) && (a.divider = Pt("line", {
				x1: String(F(n, "x")),
				x2: String(F(n, "x") + F(n, "width")),
				stroke: this.style.stroke ?? "#000000",
				"stroke-width": "1.5",
				"stroke-opacity": "0.6"
			}), t.appendChild(a.divider))) : this.boxStyle(n, s)), a.value && (a.text = this.createText(n, e.fontSize ?? 56), a.text.id = `${n.id}_text`, t.appendChild(a.text), c.words !== void 0 && (a.word = this.createText(n, 35), a.word.id = `${n.id}_word`, a.word.setAttribute("fill", this.style.label ?? "#808080"), a.word.setAttribute("x", String(c.words)), t.appendChild(a.word)), n.hasAttribute("data-tag") && c.tagX !== void 0 && (a.tag = this.createText(n, 17.5), a.tag.id = `${n.id}_tag`, a.tag.setAttribute("fill", this.style.label ?? "#808080"), a.tag.setAttribute("x", String(c.tagX)), t.appendChild(a.tag))), c.rows.push(a);
		}), c.bottomLeaders = this.bottomLeaders(c), c;
	}
	bottomLeaders(e) {
		let t = [...e.element.querySelectorAll("path[data-edge=\"bottom\"]")], n = e.leaders.filter((e) => e.getAttribute("data-edge") === "bottom"), r = Tt(e.element, this.svg);
		return [...t, ...n].map((e) => {
			let [n = 0, i = 0, a = 0, o = 0] = Vt(e.getAttribute("d") ?? ""), s = t.includes(e) ? [
				1,
				0,
				0,
				1,
				0,
				0
			] : xt(St(Tt(e, this.svg)), r);
			return {
				path: e,
				start: Ct(St(s), n, i),
				end: `${a} ${o}`,
				toPath: s
			};
		});
	}
	createText(e, t) {
		let n = Pt("text", {
			dy: Gt,
			"stroke-width": "1",
			"font-size": String(t)
		}), r = e.getAttribute("transform");
		return r && n.setAttribute("transform", r), n;
	}
	update(e, t) {
		let n = (e) => t.entities[e], r = (t) => {
			let r = n(t);
			return r ? e.states[r] : void 0;
		}, i = this.reverse !== void 0 && Bt(this.reverse, r) === "on";
		this.cooling = r("mode_of_operating")?.state === "cooling" && r(z) !== void 0, this.entityState = r;
		let a = (e) => Xt(e, r, this.cooling);
		for (let n of this.groups) this.updateGroup(n, e, t, a, i);
		this.updateRunMap(a), this.updateTempVars(a), this.updateValves(a), this.updateDefrostBadge(a);
		for (let t of this.svg.querySelectorAll("[data-more-info]")) {
			let r = n(t.getAttribute("data-more-info") ?? "");
			r && e.states[r] ? (I(t, "data-entity", r), I(t, "cursor", "pointer")) : (L(t, "data-entity"), L(t, "cursor"));
		}
	}
	updateGroup(e, t, n, r, i) {
		let a = [];
		for (let t of e.rows) {
			let e = i && t.reversed ? t.reversed : t.value, n = e === null ? void 0 : r(e), o = n?.state === "unknown" && jt[e ?? ""]?.hideUnknown === !0;
			e !== null && n && !o && a.push({
				row: t,
				value: e,
				entity: n
			});
		}
		if (e.spec.info) {
			let e = n.info, t = (t) => jt[t]?.press ? e.length : e.indexOf(t);
			a = $t(a.filter((e) => t(e.value) >= 0).sort((e, n) => t(e.value) - t(n.value)));
		}
		R(e.element, a.length > 0);
		for (let t of e.leaders) R(t, a.length > 0);
		for (let t of e.rows) {
			let e = a.some((e) => e.row === t);
			R(t.rect, e), R(t.text, e), R(t.word, e), R(t.divider, e);
			let r = e && t.value ? n.buses?.[t.value] ?? "" : "";
			if (t.tag) {
				let e = r.toUpperCase();
				t.tag.textContent !== e && (t.tag.textContent = e), R(t.tag, e !== "");
			}
		}
		if (a.length === 0) return;
		e.shift = a.some(({ row: e }) => e.tag?.textContent) ? 0 : e.tagShift ?? 0;
		let o = e.top;
		if (a.forEach(({ row: n, value: r, entity: i, partner: a }, s) => {
			let c = e.slots[s] ?? F(n.rect, "y");
			if (I(n.rect, "y", String(c)), n.divider && (I(n.divider, "y1", String(c)), I(n.divider, "y2", String(c)), R(n.divider, s > 0 || e.hasLabel)), n.text && this.updateText(e, n, n.text, r, c, t, i, { partner: a }), n.tag && I(n.tag, "y", String(c + n.height / 2 + (e.spec.offset ?? 6) + e.tagY)), n.word) {
				let t = j(this.language, `row.${r}`);
				n.word.textContent !== t && (n.word.textContent = t), I(n.word, "y", String(c + n.height / 2 + (e.spec.offset ?? 6)));
			}
			o = c + n.height;
		}), this.fitWords(e, a), e.frame) {
			I(e.frame, "height", String(o - e.top));
			for (let t of e.bottomLeaders) {
				let [e, n] = Ct(t.toPath, t.start[0], o);
				I(t.path, "d", `M${e.toFixed(2)} ${n.toFixed(2)} L${t.end}`);
			}
		}
	}
	fitWords(e, t) {
		if (e.words === void 0 || e.wordGap === void 0) return;
		let n = JSON.stringify(t.map(({ row: e }) => [e.word?.textContent, e.text?.textContent]));
		if (e.fit?.texts !== n) {
			let r = this.measureWords(e, t);
			if (!r) return;
			e.fit = {
				texts: n,
				...r
			};
		}
		let { left: r, width: i, separator: a } = e.fit, o = e.words - e.left;
		e.frame && (I(e.frame, "x", String(r)), I(e.frame, "width", String(i))), e.labelRect && (I(e.labelRect, "x", String(r)), I(e.labelRect, "width", String(i))), e.labelText && I(e.labelText, "x", String(r + i / 2));
		for (let t of e.rows) {
			if (I(t.rect, "x", String(r)), I(t.rect, "width", String(i)), t.divider && (I(t.divider, "x1", String(r)), I(t.divider, "x2", String(r + i))), t.word && I(t.word, "x", String(r + o)), !t.text) continue;
			let e = [...t.text.children];
			if (e.length === 2) for (let t of e) I(t, "x", a);
			else I(t.text, "x", a);
		}
	}
	measureWords(e, t) {
		if (e.words === void 0 || e.wordGap === void 0) return;
		let n = (e) => {
			let t = e;
			return typeof t?.getComputedTextLength == "function" ? t.getComputedTextLength() : 0;
		}, r = 0, i = 0, a = 0;
		for (let { row: e } of t) {
			r = Math.max(r, n(e.word));
			let t = e.text?.children ?? [];
			t.length === 2 ? (i = Math.max(i, n(t[0])), a = Math.max(a, n(t[1]))) : a = Math.max(a, n(e.text));
		}
		if (r === 0) return;
		let o = e.words - e.left, s = Math.ceil(Math.max(o + r + e.wordGap + i + a + o, o + n(e.labelText) + o)), c = e.left + (e.anchorRight ? e.width - s : 0);
		return {
			left: c,
			width: s,
			separator: String(c + o + r + e.wordGap + i)
		};
	}
	updateText(e, t, n, r, i, a, o, { partner: s } = {}) {
		if (e.spec.info && s) {
			this.updatePair(e, t, n, i, a, {
				value: r,
				entity: o
			}, s);
			return;
		}
		let c = jt[r] ?? { digits: 1 }, l = _t(a, o, c), u = l.state;
		c.press && o.state !== "unavailable" && (l.text = j(this.language, `action.${r}`), u = "action"), u = this.valueState(r, o, u), l.text = this.marked(r, o, l.text), e.spec.info && (l.text += Qt(r, o));
		let d = r === Yt && this.cooling ? z : r, f = e.spec.info && !c.press ? `${j(this.language, `info.${d}`)} ${l.text}` : c.press && u !== "action" ? `${j(this.language, `action.${r}`)}: ${l.text}` : l.text, ee = e.shift - (e.tagShift ?? 0), te = e.separator === void 0 ? void 0 : e.separator + e.shift, p = u === "normal" ? te : void 0;
		this.setText(n, f, p);
		let ne = e.words !== void 0 && e.separator !== void 0 && (p === void 0 || yt(f) < 0), m = t.rect, re = e.spec.alignLeft || m.getAttribute("data-align") === "left";
		I(n, "x", String(ne ? te : re ? F(m, "x") : F(m, "x") + F(m, "width") / 2 + ee)), I(n, "text-anchor", re || ne ? "start" : "middle"), I(n, "y", String(i + t.height / 2 + (e.spec.offset ?? 6))), c.press ? (L(n, "data-entity"), u === "action" ? (I(n, "data-press", o.entity_id), I(n, "data-action", r)) : L(n, "data-press")) : I(n, "data-entity", this.opens(r, o).entity_id), I(n, "cursor", "pointer"), I(n, "data-state", u);
		let h = u === "normal" || u === "action";
		u === "normal" || !this.style.ownStates ? I(n, "fill", h ? this.style.text ?? "currentColor" : u === "error" ? "red" : "orange") : L(n, "fill"), e.spec.info && this.ellipsis(e, t, n);
	}
	opens(e, t) {
		return Zt(e, this.entityState, this.cooling) ?? t;
	}
	marked(e, t, n) {
		let r = this.cooling && e === Yt ? z : e;
		return Mt.includes(r) && this.entityState(`${r}_raw`) === void 0 && gt(t) !== void 0 ? `~${n}` : n;
	}
	updatePair(e, t, n, r, i, a, o) {
		let s = [a, o].map(({ value: e, entity: t }) => {
			let n = _t(i, t, jt[e] ?? { digits: 1 });
			return {
				entity: this.opens(e, t),
				text: this.marked(e, t, n.text),
				state: this.valueState(e, t, n.state)
			};
		}), [c, l] = s, u = l.text.match(/ \S+$/)?.[0];
		u && c.text.endsWith(u) && c.state === "normal" && (c.text = c.text.slice(0, -u.length));
		let d = j(this.language, `info.${o.label}`), f = JSON.stringify([d, ...s.map((e) => [e.text, e.state])]);
		Lt.get(n) !== f && (Lt.set(n, f), n.textContent = "", n.append(`${d} `), s.forEach((e, t) => {
			t > 0 && n.append(" / ");
			let r = Pt("tspan", {
				"data-entity": e.entity.entity_id,
				"data-state": e.state
			});
			r.textContent = e.text, e.state === "normal" && this.style.ownStates || r.setAttribute("fill", this.stateFill(e.state)), n.appendChild(r);
		})), L(n, "data-entity"), L(n, "data-press"), I(n, "cursor", "pointer"), I(n, "data-state", "normal"), I(n, "fill", this.style.text ?? "currentColor"), I(n, "x", String(F(t.rect, "x"))), I(n, "text-anchor", "start"), I(n, "y", String(r + t.height / 2 + (e.spec.offset ?? 6))), this.ellipsis(e, t, n);
	}
	valueState(e, t, n) {
		return n === "normal" && (e === Ut && t.state !== "no_error" || e === Wt && t.state !== "ok") ? "error" : n;
	}
	stateFill(e) {
		return e === "normal" || e === "action" ? this.style.text ?? "currentColor" : e === "error" ? "red" : "orange";
	}
	ellipsis(e, t, n) {
		if (typeof n.getComputedTextLength != "function") return;
		let r = F(t.rect, "x") - e.left, i = F(t.rect, "x") + F(t.rect, "width") - r, a = F(t.rect, "x"), o = () => n.getComputedTextLength();
		if (a + o() <= i) return;
		let s = [], c = (e) => {
			for (let t of e.childNodes) t.nodeType === 3 ? s.push(t) : c(t);
		};
		c(n);
		for (let e of s.reverse()) {
			let t = (e.textContent ?? "").replace(/…$/, "");
			for (; t.length > 0 && a + o() > i;) t = t.slice(0, -1).trimEnd(), e.textContent = `${t}…`;
			if (a + o() <= i) return;
			e.textContent = "";
		}
	}
	setText(e, t, n) {
		let r = n === void 0 ? -1 : yt(t), i = JSON.stringify([
			t,
			r,
			n
		]);
		if (Lt.get(e) === i) return;
		if (Lt.set(e, i), e.textContent = "", r < 0) {
			e.textContent = t;
			return;
		}
		let a = (t, n) => {
			let r = Pt("tspan", n);
			r.textContent = t, e.appendChild(r);
		};
		a(t.slice(0, r), {
			x: String(n),
			"text-anchor": "end"
		}), a(t.slice(r), {
			x: String(n),
			"text-anchor": "start"
		});
	}
	updateRunMap(e) {
		for (let [t, n] of Object.entries(this.runMap)) {
			let r = this.find(t);
			r && I(r, "data-state", Bt(n, e));
		}
	}
	updateTempVars(e) {
		for (let [t, n] of Object.entries(this.tempVars)) {
			let r = (Array.isArray(n.id) ? n.id : [n.id]).map((t) => gt(e(t))).find((e) => e !== void 0);
			if (r !== void 0 && n.max !== n.min) {
				let e = Math.min(1, Math.max(0, (r - n.min) / (n.max - n.min)));
				Ft(this.svg, t, e.toFixed(3));
			} else It(this.svg, t);
		}
	}
	updateDefrostBadge(e) {
		let t = this.find("defrost-badge");
		if (!t) return;
		let n = gt(e(Kt)), r = e(qt), i = r === void 0 || Jt.includes(r.state);
		if (R(t, n !== void 0 && i), n === void 0) return;
		let a = String(Math.round(n)), o = F(t, "data-cx") - (23 + 11.2 * a.length) / 2, s = this.find("defrost-badge-flake");
		s && I(s, "transform", `translate(${o} ${F(t, "data-cy") - 9}) scale(0.75)`);
		let c = this.find("defrost-badge-text");
		c && (I(c, "x", String(o + 23)), c.textContent !== a && (c.textContent = a));
	}
	updateValves(e) {
		let t = (t) => Math.min(1, Math.max(0, (gt(e(t)) ?? 0) / 100));
		for (let [e, n, r, i] of [[
			"dhw-flap",
			"dhw-open-arrows",
			"dhw-closed-arrows",
			"dhw_mixer_position"
		], [
			"bpv-flap",
			"bpv-open-arrows",
			"bpv-closed-arrows",
			"bypass_valve"
		]]) {
			let a = t(i), o = this.find(e);
			if (o) {
				let [e = "0", t = "0"] = (o.getAttribute("data-pivot") ?? "0 0").split(" "), n = F(o, "data-a0");
				I(o, "transform", `rotate(${n + (F(o, "data-a1") - n) * a} ${e} ${t})`);
			}
			let s = this.find(n), c = this.find(r);
			s && Ft(s, "opacity", String(a)), c && Ft(c, "opacity", String(1 - a));
		}
	}
}, Ut = "error_code", Wt = "system_diagnosis", Gt = "0.264em", Kt = "defrost_count_today", qt = "operating_mode", Jt = [
	"heating",
	"automatic_1",
	"automatic_2"
], Yt = "cop", z = "eer";
function Xt(e, t, n) {
	let r = n && e === Yt ? z : e;
	return Mt.includes(r) ? t(`${r}_raw`) ?? t(r) : t(r);
}
function Zt(e, t, n) {
	let r = n && e === Yt ? z : e;
	return Mt.includes(r) ? t(r) : void 0;
}
function Qt(e, t, n = Date.now()) {
	if (e !== Yt && e !== z || t.state !== "unknown") return "";
	let r = t.attributes.valid_at;
	if (typeof r != "string") return "";
	let i = Math.ceil((Date.parse(r) - n) / 6e4);
	return Number.isFinite(i) && i > 0 ? ` · ${i} min` : "";
}
function $t(e) {
	let t = new Map(e.map((e) => [e.value, e])), n = /* @__PURE__ */ new Set(), r = [];
	for (let i of e) {
		if (n.has(i.value)) continue;
		let e = Object.entries(Dt).find(([e, [t]]) => i.value === e || i.value === t), a = e && t.get(e[0]), o = e && t.get(e[1][0]);
		e && a && o ? (n.add(a.value).add(o.value), r.push({
			...a,
			partner: {
				value: o.value,
				entity: o.entity,
				label: e[1][1]
			}
		})) : r.push({
			...i,
			partner: void 0
		});
	}
	return r;
}
// src/visible.ts
var en = class {
	constructor(e, t) {
		this.open = e, this.keyOf = t, this.listening = !1, this.onVisibility = () => this.update();
	}
	update() {
		this.listening ||= (document.addEventListener("visibilitychange", this.onVisibility), !0);
		let e = document.visibilityState === "hidden" ? void 0 : this.keyOf();
		if (e === this.key || (this.close(), e === void 0)) return;
		let t = this.open();
		t && (this.key = e, this.current = t.catch(() => void 0));
	}
	stop() {
		document.removeEventListener("visibilitychange", this.onVisibility), this.listening = !1, this.close();
	}
	close() {
		this.current?.then((e) => e?.()), this.current = void 0, this.key = void 0;
	}
};
// src/update.ts
function tn(e = import.meta.url) {
	try {
		return new URL(e).searchParams.get("v");
	} catch {
		return null;
	}
}
function nn(e, t = tn()) {
	return !!e && !!t && e !== t;
}
function rn(e, t, n = tn()) {
	return nn(t, n) ? b`<div class="update-notice" role="alert">
    <span>${j(e, "update.text")}</span>
    <button type="button" @click=${() => location.reload()}>
      ${j(e, "update.reload")}
    </button>
  </div>` : S;
}
var an = o`
  .update-notice {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin: 8px;
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--warning-color, #ffa600);
    color: var(--text-primary-color, #fff);
  }
  .update-notice button {
    margin-left: auto;
    padding: 4px 12px;
    border: 1px solid currentColor;
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
`, on = .03, sn = (e, t) => Math.hypot(e.x - t.x, e.y - t.y), cn = (e, t) => ({
	x: (e.x + t.x) / 2,
	y: (e.y + t.y) / 2
}), ln = (e) => {
	let [t, n] = [e.touches[0], e.touches[1]];
	return e.touches.length === 2 && t && n ? [{
		x: t.clientX,
		y: t.clientY
	}, {
		x: n.clientX,
		y: n.clientY
	}] : void 0;
}, un = class {
	constructor(e, t, n) {
		this.container = e, this.drawing = t, this.changed = n, this.zoom = 1, this.min = 1, this.prevent = (e) => e.preventDefault(), this.onStart = (e) => {
			let t = ln(e);
			if (!t) return;
			e.preventDefault();
			let [n, r] = t;
			if (this.zoom === 1) {
				let e = this.drawing()?.getBoundingClientRect();
				if (!e || e.width === 0) return;
				this.base = {
					width: e.width,
					height: e.height
				};
				let t = this.container.getBoundingClientRect().width;
				this.min = t > 0 ? Math.min(1, t / e.width) : 1;
			}
			this.start = {
				distance: sn(n, r),
				zoom: this.zoom
			};
		}, this.onMove = (e) => {
			let t = ln(e);
			if (!t || !this.start) return;
			e.preventDefault();
			let [n, r] = t, i = Math.min(4, Math.max(this.min, this.start.zoom * sn(n, r) / Math.max(1, this.start.distance)));
			this.apply(Math.abs(i - 1) < on ? 1 : i, cn(n, r));
		}, this.onEnd = (e) => {
			e.touches.length < 2 && (this.start = void 0);
		};
		let r = { passive: !1 };
		e.addEventListener("touchstart", this.onStart, r), e.addEventListener("touchmove", this.onMove, r), e.addEventListener("touchend", this.onEnd), e.addEventListener("touchcancel", this.onEnd), e.addEventListener("gesturestart", this.prevent, r), e.addEventListener("gesturechange", this.prevent, r);
	}
	reset() {
		this.start = void 0, this.apply(1);
	}
	apply(e, t) {
		let n = this.drawing(), r = this.zoom;
		if (this.zoom = e, !n) return;
		let i = n.style;
		if (e === 1 || !this.base) for (let e of [
			"width",
			"height",
			"max-width",
			"max-height",
			"margin"
		]) i.removeProperty(e);
		else i.setProperty("width", `${this.base.width * e}px`), i.setProperty("height", `${this.base.height * e}px`), i.setProperty("max-width", "none"), i.setProperty("max-height", "none"), e < 1 ? i.setProperty("margin", "0 auto") : i.removeProperty("margin");
		if (t && r !== e) {
			let n = this.container.getBoundingClientRect(), i = t.x - n.left, a = t.y - n.top, o = e / r;
			this.container.scrollLeft = (this.container.scrollLeft + i) * o - i, this.container.scrollTop = (this.container.scrollTop + a) * o - a;
		}
		r === 1 != (e === 1) && this.changed(e !== 1);
	}
}, B = "daikin_heat_pump_control", dn = /* @__PURE__ */ new Map();
function fn(e, t = import.meta.url) {
	let n = new URL(e, t);
	return n.search = new URL(t).search, n.href;
}
function pn(e) {
	let t = dn.get(e);
	return t || (t = fetch(fn(e)).then((t) => {
		if (!t.ok) throw Error(`${e}: ${t.status}`);
		return t.text();
	}), t.catch(() => dn.delete(e)), dn.set(e, t)), t;
}
var mn = 500, hn = "bpv-flap", V = (e) => e === void 0 ? "–" : `${Math.round(e * 10) / 10} px`;
function gn(e, t) {
	let n = document.createElement("div");
	n.style.cssText = `position:absolute;visibility:hidden;height:${t}`, (e.shadowRoot ?? e).appendChild(n);
	let r = n.getBoundingClientRect().height;
	return n.remove(), Number.isFinite(r) ? r : void 0;
}
function _n(e) {
	let t = getComputedStyle(e), n = e.shadowRoot?.querySelector(".schema"), r = n?.querySelector("svg");
	return [
		["screen", `${screen.width} × ${screen.height}, dpr ${devicePixelRatio}`],
		["window", `${innerWidth} × ${innerHeight}`],
		["visual viewport", V(window.visualViewport?.height)],
		["100dvh", V(gn(e, "100dvh"))],
		["header", t.getPropertyValue("--header-height").trim() || "–"],
		["safe top (HA)", t.getPropertyValue("--safe-area-inset-top").trim() || "–"],
		["safe bottom (HA)", t.getPropertyValue("--safe-area-inset-bottom").trim() || "–"],
		["safe top (env)", V(gn(e, "env(safe-area-inset-top, 0px)"))],
		["safe bottom (env)", V(gn(e, "env(safe-area-inset-bottom, 0px)"))],
		["view height", V(gn(e, "var(--daikin-view-height, 0px)"))],
		["schema top", V(n?.getBoundingClientRect().top)],
		["schema height", V(n?.getBoundingClientRect().height)],
		["drawing height", V(r?.getBoundingClientRect().height)],
		["app", navigator.userAgent.match(/Home ?Assistant\S*/i)?.[0] ?? "browser"]
	];
}
var H = class e extends T {
	constructor(...e) {
		super(...e), this.appearance = {}, this.claimError = !1, this.zoomed = !1, this.shown = new en(() => this.hass?.connection.subscribeMessage(() => void 0, { type: `${B}/dashboard/subscribe` }), () => this.hass && this.isConnected ? "dashboard" : void 0), this.width = window.innerWidth, this.onResize = () => {
			window.innerWidth !== this.width && (this.width = window.innerWidth, this.zoom?.reset());
		};
	}
	connectedCallback() {
		super.connectedCallback(), this.hass && this.subscribe(), this.shown.update(), window.addEventListener("resize", this.onResize);
	}
	disconnectedCallback() {
		super.disconnectedCallback(), window.removeEventListener("resize", this.onResize), this.shown.stop(), clearTimeout(this.refreshTimer), this.unsubscribe?.then((e) => e?.()), this.unsubscribe = void 0, this.unsubscribeMaster?.then((e) => e?.()), this.unsubscribeMaster = void 0;
	}
	get language() {
		return A(this.hass?.locale?.language ?? this.hass?.language);
	}
	get file() {
		return Ge(this.appearance.layout, this.hass?.themes?.darkMode ?? !1);
	}
	subscribe() {
		!this.unsubscribe && this.hass && (this.fetchData(), this.unsubscribe = this.hass.connection.subscribeEvents(() => {
			clearTimeout(this.refreshTimer), this.refreshTimer = setTimeout(() => void this.fetchData(), mn);
		}, "entity_registry_updated").catch(() => void 0), this.unsubscribeMaster = this.hass.connection.subscribeMessage((e) => {
			this.master = e;
		}, { type: `${B}/master/subscribe` }).catch(() => void 0));
	}
	get listening() {
		return this.master !== void 0 && this.master.master === !1 && this.master.clients > 1;
	}
	async claim() {
		if (this.hass) try {
			await this.hass.callWS({ type: `${B}/master/claim` }), this.claimError = !1;
		} catch {
			this.claimError = !0;
		}
	}
	async fetchData() {
		if (this.hass) try {
			this.data = await this.hass.callWS({ type: `${B}/entities` }), this.error = void 0;
		} catch (e) {
			let t = e?.code;
			this.error = t === "not_loaded" ? "state.not_loaded" : "state.load_error";
		}
	}
	willUpdate(e) {
		e.has("hass") && this.hass && this.isConnected && this.subscribe(), e.has("hass") && this.shown.update();
		let t = this.file;
		this.source?.file !== t && this.loading !== t && (this.loading = t, pn(t).then((e) => {
			this.loading === t && (this.source = {
				file: t,
				text: e
			});
		}, () => {
			this.loading === t && (this.error = "state.load_error");
		}));
	}
	render() {
		if (this.error) return b`<div class="message">
        ${j(this.language, this.error)}
      </div>`;
		let e = (e) => j(this.language, e);
		return b`${rn(this.language, this.data?.frontend)}
      <div class="frame">
        ${this.listening && this.hass?.user?.is_admin ? b`<div class="master">
                ${this.claimError ? b`<span class="error"
                        >${e("master.claim_error")}</span
                      >` : ""}
                <button type="button" @click=${this.claim}>
                  ${e("master.claim")}
                </button>
              </div>` : ""}
        ${this.sizes ? b`<pre class="sizes" @click=${() => this.sizes = void 0}>
${this.sizes.map(([e, t]) => `${e}: ${t}`).join("\n")}</pre>` : ""}
        <div class="schema" @click=${this.onClick}></div>
      </div>
      ${this.zoomed ? b`<button
              type="button"
              class="unzoom"
              @click=${() => this.zoom?.reset()}
            >
              1:1
            </button>` : ""}`;
	}
	updated() {
		let e = this.renderRoot.querySelector(".schema");
		if (this.toggleAttribute("zoomed", this.zoomed), e && this.hasAttribute("fit") && !this.zoom && (this.zoom = new un(e, () => e.querySelector("svg"), (e) => this.zoomed = e)), !e || !this.source || !this.hass || !this.data) return;
		let t = JSON.stringify([
			this.source.file,
			this.appearance,
			this.language
		]);
		this.schema && this.schemaKey === t || (this.zoom?.reset(), this.schema = new Ht(this.source.text, this.appearance, this.language), this.schemaKey = t, e.replaceChildren(this.schema.svg)), this.schema.update(this.hass, this.data);
	}
	onClick(e) {
		if ((e.target?.closest?.("g"))?.querySelector(`:scope > [id="${hn}"]`)) {
			this.onPressClick(hn, "", () => this.toggleSizes());
			return;
		}
		let t = e.target?.closest?.("[data-press]");
		if (t) {
			this.onPressClick(t.getAttribute("data-press") ?? "", t.getAttribute("data-action") ?? "");
			return;
		}
		let n = (e.target?.closest?.("[data-entity]"))?.getAttribute("data-entity");
		n && this.dispatchEvent(new CustomEvent("hass-more-info", {
			detail: { entityId: n },
			bubbles: !0,
			composed: !0
		}));
	}
	static {
		this.DOUBLE_CLICK_MS = 400;
	}
	toggleSizes() {
		this.sizes = this.sizes ? void 0 : _n(this);
	}
	onPressClick(t, n, r = () => void this.press(t, n)) {
		let i = Date.now(), a = this.lastPress;
		!a || a.entityId !== t || i - a.at > e.DOUBLE_CLICK_MS ? this.lastPress = {
			entityId: t,
			at: i
		} : (this.lastPress = void 0, r());
	}
	async press(e, t) {
		if (!this.hass) return;
		let n = (e) => j(this.language, e), r;
		try {
			await this.hass.callWS({
				type: "call_service",
				domain: "button",
				service: "press",
				target: { entity_id: e }
			}), r = n(`action.${t}_started`);
		} catch (e) {
			let i = await this.errorText(e), a = n(`action.${t}_failed`);
			r = i ? `${a}: ${i}` : a;
		}
		this.dispatchEvent(new CustomEvent("hass-notification", {
			detail: { message: r },
			bubbles: !0,
			composed: !0
		}));
	}
	async errorText(e) {
		let t = e, n = t?.translation_domain, r = t?.translation_key;
		if (n && r && this.hass?.loadBackendTranslation) try {
			let e = await this.hass.loadBackendTranslation("exceptions", n), i = (typeof e == "function" ? e : this.hass.localize?.bind(this.hass))?.(`component.${n}.exceptions.${r}.message`, t.translation_placeholders ?? {});
			if (i) return i;
		} catch {}
		return t?.message;
	}
	static {
		this.styles = [an, o`
      :host {
        display: block;
        position: relative;
      }
      .schema {
        /* a double tap presses a button instead of zooming */
        touch-action: manipulation;
      }
      .schema svg {
        display: block;
        width: 100%;
        height: auto;
      }
      /* Panel and card in a panel view: in landscape the full width, at most
       the visible height (then centred); in portrait the full visible height,
       so every value stays readable without zooming, and the sides can be
       scrolled. */
      :host([fit]) .schema {
        max-height: var(--daikin-view-height, none);
        overflow: auto;
        overscroll-behavior: contain;
        /* two fingers zoom the schematic (zoom.ts), not the page */
        touch-action: pan-x pan-y;
      }
      :host([zoomed]) .schema {
        overflow: auto;
      }
      .sizes {
        position: absolute;
        left: 8px;
        top: 8px;
        z-index: 2;
        margin: 0;
        padding: 8px 10px;
        border-radius: 8px;
        background: rgba(0, 0, 0, 0.8);
        color: #fff;
        font-size: 12px;
        line-height: 1.4;
        white-space: pre;
      }
      .unzoom {
        position: absolute;
        right: 12px;
        bottom: 12px;
        z-index: 1;
        font: inherit;
        padding: 6px 14px;
        border-radius: 16px;
        border: none;
        background: var(--primary-color, #03a9f4);
        color: var(--text-primary-color, #fff);
        cursor: pointer;
        opacity: 0.9;
      }
      :host([fit]) .schema svg {
        max-height: var(--daikin-view-height, none);
      }
      @media (orientation: portrait) {
        /* exactly the visible height: only sideways, unless zoomed */
        :host([fit]:not([zoomed])) .schema {
          overflow-y: hidden;
        }
        :host([fit]) .schema svg {
          width: auto;
          max-width: none;
          height: var(--daikin-view-height, auto);
          max-height: none;
        }
      }
      .message {
        padding: 16px;
        color: var(--secondary-text-color);
      }
      /* Over the top right corner of the drawing (empty there), so that showing
       it does not move the schema; only the button takes clicks. */
      .frame {
        position: relative;
      }
      .master {
        position: absolute;
        top: 4px;
        right: 8px;
        z-index: 1;
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 8px;
        pointer-events: none;
      }
      .master > * {
        pointer-events: auto;
      }
      .master .error {
        color: var(--error-color, #db4437);
        font-size: 0.875em;
        padding: 2px 8px;
        border-radius: 12px;
        background: var(--card-background-color, #fff);
      }
      .master button {
        font: inherit;
        font-size: 0.875em;
        padding: 4px 12px;
        border-radius: 16px;
        border: none;
        background: var(--warning-color, #ffa600);
        color: var(--text-primary-color, #fff);
        cursor: pointer;
      }
      .master button:hover {
        filter: brightness(1.1);
      }
    `];
	}
};
k([E({ attribute: !1 })], H.prototype, "hass", void 0), k([E({ attribute: !1 })], H.prototype, "appearance", void 0), k([D()], H.prototype, "data", void 0), k([D()], H.prototype, "error", void 0), k([D()], H.prototype, "source", void 0), k([D()], H.prototype, "master", void 0), k([D()], H.prototype, "claimError", void 0), k([D()], H.prototype, "zoomed", void 0), k([D()], H.prototype, "sizes", void 0);
// src/can-send.ts
var vn = 7, yn = 250, bn = 1;
function xn(e) {
	let t = e.replace(/,/g, " ").split(/\s+/).filter(Boolean);
	if (t.length === 0) return { fault: "empty" };
	let n = "";
	for (let e of t) {
		let t = e.slice(0, 2).toLowerCase() === "0x" ? e.slice(2) : e;
		if (!/^[0-9a-fA-F]*$/.test(t)) return { fault: "character" };
		if (t.length === 0 || t.length % 2) return { fault: "incomplete_byte" };
		n += t;
	}
	let r = [];
	for (let e = 0; e < n.length; e += 2) r.push(parseInt(n.slice(e, e + 2), 16));
	if (((r[0] ?? 0) & 15) !== bn) return { fault: "not_read" };
	if (r.length > vn) return { fault: "too_long" };
	if (r.length < 3) return { fault: "too_short" };
	if (r[2] === yn && r.length < 5) return { fault: "long_register_short" };
	for (; r.length < vn;) r.push(0);
	return { frame: r };
}
function Sn(e) {
	return e.map((e) => e.toString(16).toUpperCase().padStart(2, "0")).join(" ");
}
function Cn(e) {
	let t = e.split(/\s+/).map((e) => parseInt(e, 16)), n = t[2] === yn ? 5 : 3, r = t[n], i = t[n + 1];
	if (r === void 0 || i === void 0) return;
	let a = r << 8 | i;
	return {
		unsigned: a,
		signed: a & 32768 ? a - 65536 : a
	};
}
var wn = "daikin_heat_pump_control.can_send";
function Tn(e = localStorage) {
	let t = {};
	try {
		let n = JSON.parse(e.getItem("daikin_heat_pump_control.can_send") ?? "{}");
		n && typeof n == "object" && (t = n);
	} catch {}
	return {
		open: t.open === !0,
		text: typeof t.text == "string" ? t.text : ""
	};
}
function En(e) {
	try {
		localStorage.setItem(wn, JSON.stringify(e));
	} catch {}
}
var U = class extends T {
	constructor(...e) {
		super(...e), this.open = Tn().open, this.text = Tn().text, this.sending = !1, this.results = [];
	}
	get language() {
		return A(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return j(this.language, `debugger.can_send_${e}`);
	}
	save() {
		En({
			open: this.open,
			text: this.text
		});
	}
	get parsed() {
		return xn(this.text);
	}
	async send() {
		let e = this.parsed;
		if (!this.hass || this.sending || !("frame" in e)) return;
		this.sending = !0;
		let t = Sn(e.frame), n;
		try {
			let e = await this.hass.callWS({
				type: `${B}/debug/can/send`,
				data: t
			});
			n = {
				time: Date.now(),
				...e
			};
		} catch (e) {
			let r = e.code ?? "failed";
			n = {
				time: Date.now(),
				sent: `680#${t}`,
				error: this.t(`error_${[
					"not_master",
					"unavailable",
					"not_sent",
					"not_dev",
					"no_can",
					"not_loaded",
					"invalid"
				].includes(r) ? r : "failed"}`)
			};
		}
		this.results = [n, ...this.results].slice(0, 50), this.sending = !1;
	}
	valueName(e) {
		return e.name && this.hass?.localize?.(e.name) || e.key;
	}
	renderAnswer(e) {
		if (e.error) return b`<span class="warning">${e.error}</span>`;
		let t = e.answer;
		if (!t) return b`<span class="muted">${this.t("no_answer")}</span>`;
		let n = Cn(t.data);
		return b`${t.can_id}#${t.data}
    ${n ? b`<br /><span class="muted"
              >${this.t("word").replace("{unsigned}", String(n.unsigned)).replace("{signed}", String(n.signed))}</span
            >` : S}
    ${t.values.map((e) => b`<br /><span class="value"
            >${this.valueName(e)}: ${e.value}</span
          >`)}`;
	}
	renderResults() {
		return this.results.length === 0 ? b`<p class="empty">${this.t("empty")}</p>` : b`<table>
      <thead>
        <tr>
          <th>${this.t("col_time")}</th>
          <th>${this.t("col_sent")}</th>
          <th>${this.t("col_answer")}</th>
        </tr>
      </thead>
      <tbody>
        ${this.results.map((e) => b`<tr
              class="result"
              title=${this.t("reuse")}
              @click=${() => {
			this.text = e.sent.replace(/^[0-9A-F]{3}#/, ""), this.save();
		}}
            >
              <td>
                ${new Date(e.time).toLocaleTimeString(this.language)}
              </td>
              <td class="frame">${e.sent}</td>
              <td class="frame">${this.renderAnswer(e)}</td>
            </tr>`)}
      </tbody>
    </table>`;
	}
	render() {
		let e = this.parsed, t = "fault" in e && this.text.trim() ? e.fault : void 0;
		return b`
      <button
        type="button"
        class="section"
        @click=${() => {
			this.open = !this.open, this.save();
		}}
      >
        ${this.open ? "▾" : "▸"} ${this.t("title")}
      </button>
      ${this.open ? b`<fieldset>
              <legend>${this.t("title")}</legend>
              <p class="hint">${this.t("hint")}</p>
              <div class="row">
                <label>
                  ${this.t("label")}
                  <input
                    class="frame-input ${t ? "invalid" : ""}"
                    type="text"
                    spellcheck="false"
                    autocomplete="off"
                    placeholder="31 00 FA 01 99"
                    .value=${this.text}
                    @input=${(e) => {
			this.text = e.target.value, this.save();
		}}
                    @keydown=${(e) => {
			e.key === "Enter" && this.send();
		}}
                  />
                </label>
                <button
                  type="button"
                  class="send"
                  ?disabled=${!("frame" in e) || this.sending}
                  @click=${this.send}
                >
                  ${this.t("send")}
                </button>
              </div>
              ${t ? b`<p class="warning fault">
                      ${this.t(`fault_${t}`)}
                    </p>` : "frame" in e ? b`<p class="preview">
                        ${this.t("preview").replace("{frame}", `680#${Sn(e.frame)}`)}
                      </p>` : S}
              ${this.renderResults()}
            </fieldset>` : S}
    `;
	}
	static {
		this.styles = o`
    :host {
      display: block;
      padding: 0 16px 8px;
    }
    button {
      font: inherit;
      padding: 6px 14px;
      border-radius: 18px;
      border: 1px solid var(--divider-color);
      background: none;
      color: var(--primary-color);
      cursor: pointer;
    }
    button:disabled {
      color: var(--disabled-text-color, #9e9e9e);
      border-color: var(--disabled-text-color, #9e9e9e);
      opacity: 0.6;
      cursor: default;
    }
    fieldset {
      margin: 8px 0 0;
      padding: 8px 12px 12px;
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      background: var(--card-background-color);
    }
    legend {
      padding: 0 4px;
      color: var(--secondary-text-color);
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
    }
    label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    input {
      font: inherit;
      font-family: var(--code-font-family, monospace);
      width: 18em;
      padding: 4px 8px;
      border: 1px solid var(--divider-color);
      border-radius: 4px;
      background: var(--card-background-color);
      color: var(--primary-text-color);
    }
    input.invalid {
      border-color: var(--error-color);
      outline-color: var(--error-color);
    }
    p {
      margin: 8px 0 0;
    }
    .hint,
    .empty,
    .muted,
    .preview {
      color: var(--secondary-text-color);
      font-size: 13px;
    }
    .warning {
      color: var(--error-color);
    }
    p.warning {
      font-size: 13px;
    }
    table {
      width: 100%;
      margin-top: 8px;
      border-collapse: collapse;
      font-size: 13px;
    }
    th,
    td {
      padding: 4px 8px 4px 0;
      text-align: left;
      vertical-align: top;
      border-bottom: 1px solid var(--divider-color);
    }
    td.frame {
      font-family: var(--code-font-family, monospace);
    }
    tr.result {
      cursor: pointer;
    }
    tr.result:hover {
      background: var(--secondary-background-color);
    }
  `;
	}
};
k([E({ attribute: !1 })], U.prototype, "hass", void 0), k([D()], U.prototype, "open", void 0), k([D()], U.prototype, "text", void 0), k([D()], U.prototype, "sending", void 0), k([D()], U.prototype, "results", void 0);
// src/registers.ts
var Dn = 1e4, On = [
	"u8",
	"s8",
	"u16be",
	"s16be",
	"u16le",
	"s16le"
], kn = [
	1,
	10,
	100,
	256
], An = {
	offset: 0,
	format: "u8",
	divisor: 1,
	mask: "",
	display: "auto"
};
function jn(e, t) {
	let n = e.split(" ").filter(Boolean).map((e) => parseInt(e, 16)), r = t.format.startsWith("u16") || t.format.startsWith("s16"), i = r ? 2 : 1;
	if (t.offset < 0 || t.offset + i > n.length) return null;
	let a = n[t.offset] ?? 0, o = n[t.offset + 1] ?? 0, s = r ? t.format.endsWith("le") ? a | o << 8 : a << 8 | o : a, c = t.mask.trim() ? parseInt(t.mask.trim(), 16) : NaN;
	if (Number.isFinite(c) && c > 0) {
		s &= c;
		let e = c;
		for (; e && !(e & 1);) s >>= 1, e >>= 1;
	} else if (t.format.startsWith("s")) {
		let e = i * 8;
		s & 1 << e - 1 && (s -= 1 << e);
	}
	return s / t.divisor;
}
function Mn(e, t) {
	let n = [];
	for (let [r, i] of e) {
		let e = jn(i, t), a = n.at(-1);
		a && a[1] === e || n.push([r, e]);
	}
	return n;
}
function Nn(e, t) {
	return t === "auto" ? new Set(e.map(([, e]) => e).filter((e) => e !== null)).size <= 8 : t === "timeline";
}
var Pn = "daikin-register";
function Fn(e, t) {
	for (let n of e.line) {
		let r = n.data.find((e) => e.entity_id === t);
		if (!r) continue;
		n.data = n.data.filter((e) => e !== r);
		let i = e.line.filter((e) => e.data.length > 0);
		return { main: {
			...e,
			line: [{
				unit: n.unit,
				identifier: Pn,
				data: [r]
			}, ...i]
		} };
	}
	let n = e.timeline.find((e) => e.entity_id === t);
	if (!n || e.timeline.length === 1) return { main: e };
	let r = {
		...e,
		timeline: e.timeline.filter((e) => e !== n)
	};
	return {
		main: r.line.length + r.timeline.length > 0 ? r : void 0,
		register: {
			line: [],
			timeline: [n]
		}
	};
}
var In = {
	outlineWidth: "2px",
	outlineStyle: "solid",
	outlineColor: "var(--daikin-register-color, #a67c00)",
	outlineOffset: "2px",
	background: "rgba(166, 124, 0, 0.06)"
};
function Ln(e, t) {
	for (let n of e.shadowRoot?.querySelectorAll(".entry-container") ?? []) {
		let e = n.firstElementChild, r = Array.isArray(e?.data) ? e.data : [];
		if (e?.identifier === "daikin-register" || r.length === 1 && r[0]?.entity_id === t) Object.assign(n.style, In), n.dataset.daikinRegister = "";
		else if (n.dataset.daikinRegister !== void 0) {
			for (let e of Object.keys(In)) n.style.removeProperty(e.replace(/[A-Z]/g, (e) => `-${e.toLowerCase()}`));
			delete n.dataset.daikinRegister;
		}
	}
}
function Rn(e) {
	return [
		e.bus.toUpperCase(),
		e.source,
		e.register
	].filter(Boolean).join(" ");
}
var zn = "daikin_heat_pump_control.registers";
function Bn(e) {
	let t = e;
	if (t && typeof t.offset == "number" && On.includes(t.format) && kn.includes(t.divisor) && typeof t.mask == "string" && [
		"auto",
		"line",
		"timeline"
	].includes(t.display)) return {
		offset: t.offset,
		format: t.format,
		divisor: t.divisor,
		mask: t.mask,
		display: t.display
	};
}
function Vn(e = localStorage) {
	let t = {};
	try {
		let n = JSON.parse(e.getItem("daikin_heat_pump_control.registers") ?? "{}");
		n && typeof n == "object" && (t = n);
	} catch {}
	let n = {};
	if (t.decodings && typeof t.decodings == "object") for (let [e, r] of Object.entries(t.decodings)) {
		let t = Bn(r);
		t && (n[e] = t);
	}
	return {
		open: t.open === !0,
		unknownOnly: typeof t.unknownOnly != "boolean" || t.unknownOnly,
		changingOnly: typeof t.changingOnly != "boolean" || t.changingOnly,
		filter: typeof t.filter == "string" ? t.filter : "",
		selected: typeof t.selected == "string" ? t.selected : void 0,
		decodings: n
	};
}
function Hn(e) {
	try {
		localStorage.setItem(zn, JSON.stringify(e));
	} catch {}
}
var Un = "register-changed", W = class extends T {
	constructor(...e) {
		super(...e), this.open = !1, this.settings = Vn(), this.unknownOnly = this.settings.unknownOnly, this.changingOnly = this.settings.changingOnly, this.filter = this.settings.filter, this.selected = this.settings.selected, this.decoding = this.selected && this.settings.decodings[this.selected] || { ...An }, this.askedAt = 0, this.request = 0;
	}
	get language() {
		return A(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return j(this.language, `registers.${e}`);
	}
	clear() {
		this.selected = void 0, this.raw = void 0;
	}
	updated(e) {
		for (let e of this.shadowRoot?.querySelectorAll("select[data-value]") ?? []) e.value = e.dataset.value ?? "";
		(e.has("decoding") || e.has("raw") || e.has("selected")) && this.report(), [
			"open",
			"unknownOnly",
			"changingOnly",
			"filter",
			"selected",
			"decoding"
		].some((t) => e.has(t)) && this.save(), this.refreshIfNeeded();
	}
	spanRequest() {
		let e = this.range;
		return e ? e.following ? this.store?.first !== null && this.store?.first !== void 0 && e.start <= this.store.first ? {} : { span: e.end - e.start } : {
			start: e.start,
			end: e.end
		} : {};
	}
	refreshIfNeeded() {
		if (!this.hass || !this.store || !this.range || !this.open && !this.selected) return;
		let e = JSON.stringify([
			this.spanRequest(),
			this.selected,
			this.open
		]), t = this.range.following && Date.now() - this.askedAt >= Dn;
		(e !== this.asked || t) && (this.asked = e, this.askedAt = Date.now(), this.refresh());
	}
	async refresh() {
		let e = this.hass;
		if (!e) return;
		let t = ++this.request, n = this.spanRequest();
		try {
			let r = this.open ? await e.callWS({
				type: `${B}/debug/registers`,
				...n
			}) : void 0, i = this.selected ? await e.callWS({
				type: `${B}/debug/register/raw`,
				register: this.selected,
				...n
			}) : void 0;
			if (t !== this.request) return;
			r && (this.registers = r.registers), this.raw = i?.points, this.error = void 0;
		} catch (e) {
			t === this.request && (this.error = e?.code ?? "error");
		}
	}
	get selectedInfo() {
		return this.registers?.find((e) => e.id === this.selected);
	}
	selectedText() {
		let e = this.selectedInfo;
		if (e) return Rn(e);
		if (!this.selected) return;
		let [t = "", ...n] = this.selected.split("."), r = n.at(-1) ?? "";
		return Rn({
			bus: t,
			source: n.length > 1 ? n[0] ?? null : null,
			register: r.replace(/(..)(?=.)/g, "$1 ")
		});
	}
	report() {
		let e = this.selectedText(), t;
		if (this.selected && this.raw && e) {
			let n = Mn(this.raw, this.decoding), r = Nn(n, this.decoding.display), { offset: i, format: a, divisor: o, mask: s } = this.decoding, c = [
				e,
				`${this.t("byte")} ${i}`,
				this.t(`format_${a}`),
				o === 1 ? "" : `/${o}`,
				s.trim() ? `& ${s.trim()}` : ""
			].filter(Boolean).join(" · ");
			t = {
				value: {
					id: `register.${this.selected}`,
					bus: "register",
					key: c,
					name: "",
					kind: r ? "text" : "number",
					unit: null
				},
				points: r ? n.map(([e, t]) => [e, t === null ? null : String(t)]) : n
			};
		}
		this.dispatchEvent(new CustomEvent(Un, { detail: t }));
	}
	save() {
		let e = { ...this.settings.decodings };
		this.selected && (e[this.selected] = this.decoding), this.settings.decodings = e, Hn({
			open: this.open,
			unknownOnly: this.unknownOnly,
			changingOnly: this.changingOnly,
			filter: this.filter,
			selected: this.selected,
			decodings: e
		});
	}
	select(e, t) {
		if (e !== this.selected) {
			this.selected = e, this.raw = void 0;
			let n = this.settings.decodings[e];
			this.decoding = n ? {
				...n,
				offset: t ?? n.offset
			} : {
				...An,
				format: e.startsWith("can.") ? "u16be" : "u8",
				offset: t ?? 0
			};
		} else t !== void 0 && (this.decoding = {
			...this.decoding,
			offset: t
		});
	}
	setDecoding(e) {
		this.decoding = {
			...this.decoding,
			...e
		};
	}
	render() {
		return this.open ? this.error ? b`<p class="note">${this.t("error")}</p>` : this.registers ? b`${this.renderFilters()} ${this.renderTable()}
    ${this.renderDetail()}` : b`<p class="note">${this.t("loading")}</p>` : S;
	}
	renderFilters() {
		return b`<div class="row filters">
      <label>
        <input
          type="checkbox"
          class="unknown-only"
          .checked=${this.unknownOnly}
          @change=${(e) => {
			this.unknownOnly = e.target.checked;
		}}
        />
        ${this.t("unknown_only")}
      </label>
      <label>
        <input
          type="checkbox"
          class="changing-only"
          .checked=${this.changingOnly}
          @change=${(e) => {
			this.changingOnly = e.target.checked;
		}}
        />
        ${this.t("changing_only")}
      </label>
      <input
        class="filter"
        type="search"
        .value=${this.filter}
        placeholder=${this.t("filter")}
        @input=${(e) => {
			this.filter = e.target.value;
		}}
      />
    </div>`;
	}
	shownBytes(e) {
		return e.bytes.filter((e) => (!this.unknownOnly || !e.known) && (!this.changingOnly || e.changes > 0));
	}
	renderTable() {
		let e = this.filter.trim().toLowerCase(), t = (this.registers ?? []).filter((t) => e && !Rn(t).toLowerCase().includes(e) ? !1 : this.shownBytes(t).length > 0);
		return t.length === 0 ? b`<p class="note">${this.t("none")}</p>` : b`<table class="registers">
      <thead>
        <tr>
          <th>${this.t("register")}</th>
          <th>${this.t("changes")}</th>
          <th>${this.t("bytes")}</th>
        </tr>
      </thead>
      <tbody>
        ${t.map((e) => b`<tr
              class="register ${e.id === this.selected ? "on" : ""}"
              @click=${() => this.select(e.id)}
            >
              <td>${Rn(e)}</td>
              <td class="number">${e.changes}</td>
              <td>
                ${this.shownBytes(e).map((t) => b`<button
                      type="button"
                      class="byte ${t.known ? "known" : "unknown"}"
                      @click=${(n) => {
			n.stopPropagation(), this.select(e.id, t.index);
		}}
                    >
                      ${t.index}
                    </button>`)}
              </td>
            </tr>`)}
      </tbody>
    </table>`;
	}
	renderDetail() {
		let e = this.selectedInfo;
		return e ? b`<div class="detail">
      <h3>${Rn(e)}</h3>
      <table class="bytes">
        <thead>
          <tr>
            <th>${this.t("byte")}</th>
            <th>${this.t("distinct")}</th>
            <th>${this.t("min")}</th>
            <th>${this.t("max")}</th>
            <th>${this.t("changes")}</th>
            <th>${this.t("known")}</th>
          </tr>
        </thead>
        <tbody>
          ${e.bytes.map((e) => b`<tr
                class="${e.index === this.decoding.offset ? "on" : ""}"
                @click=${() => this.setDecoding({ offset: e.index })}
              >
                <td class="number">${e.index}</td>
                <td class="number">${e.distinct}</td>
                <td class="number">${e.min}</td>
                <td class="number">${e.max}</td>
                <td class="number">${e.changes}</td>
                <td>${e.known ? this.t("yes") : ""}</td>
              </tr>`)}
        </tbody>
      </table>
      ${this.renderDecoding(e)}
    </div>` : b`<p class="note">${this.t("choose")}</p>`;
	}
	renderDecoding(e) {
		let t = (e, t, n, r, i) => b`<label>
        ${this.t(e)}
        <select
          class=${e}
          data-value=${String(n)}
          @change=${(e) => i(e.target.value)}
        >
          ${t.map((e) => b`<option
                value=${String(e)}
                ?selected=${e === n}
              >
                ${r(e)}
              </option>`)}
        </select>
      </label>`;
		return b`<div class="row decoding">
      ${t("byte", Array.from({ length: e.length }, (e, t) => t), this.decoding.offset, String, (e) => this.setDecoding({ offset: Number(e) }))}
      ${t("format", On, this.decoding.format, (e) => this.t(`format_${e}`), (e) => this.setDecoding({ format: e }))}
      ${t("divisor", kn, this.decoding.divisor, String, (e) => this.setDecoding({ divisor: Number(e) }))}
      <label>
        ${this.t("mask")}
        <input
          class="mask"
          type="text"
          size="6"
          .value=${this.decoding.mask}
          placeholder="FF"
          @change=${(e) => this.setDecoding({ mask: e.target.value })}
        />
      </label>
      ${t("display", [
			"auto",
			"line",
			"timeline"
		], this.decoding.display, (e) => this.t(`display_${e}`), (e) => this.setDecoding({ display: e }))}
    </div>`;
	}
	static {
		this.styles = [o`
      :host {
        display: block;
        margin-bottom: 8px;
        padding: 4px 12px;
        border: 1px solid var(--divider-color, #ccc);
      }
      :host(:not([open])) {
        display: none;
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: center;
        margin: 8px 0;
      }
      .note {
        color: var(--secondary-text-color);
      }
      table {
        border-collapse: collapse;
        font-family: var(--code-font-family, monospace);
        font-size: 0.9em;
      }
      th,
      td {
        padding: 2px 8px;
        text-align: left;
      }
      td.number {
        text-align: right;
      }
      tbody tr {
        cursor: pointer;
      }
      tbody tr:hover,
      tr.on {
        background: var(--secondary-background-color, #eee);
      }
      .byte {
        font: inherit;
        margin: 1px;
        padding: 0 4px;
        border: 1px solid var(--divider-color, #ccc);
        border-radius: 4px;
        background: none;
        color: inherit;
        cursor: pointer;
      }
      .byte.unknown {
        font-weight: bold;
        border-color: var(--warning-color, orange);
      }
      .byte.known {
        color: var(--secondary-text-color);
      }
      .detail h3 {
        margin: 16px 0 4px;
      }
    `];
	}
};
k([E({ attribute: !1 })], W.prototype, "hass", void 0), k([E({ attribute: !1 })], W.prototype, "store", void 0), k([E({ attribute: !1 })], W.prototype, "range", void 0), k([E({
	type: Boolean,
	reflect: !0
})], W.prototype, "open", void 0), k([D()], W.prototype, "registers", void 0), k([D()], W.prototype, "error", void 0), k([D()], W.prototype, "unknownOnly", void 0), k([D()], W.prototype, "changingOnly", void 0), k([D()], W.prototype, "filter", void 0), k([D()], W.prototype, "selected", void 0), k([D()], W.prototype, "decoding", void 0), k([D()], W.prototype, "raw", void 0), customElements.get("daikin-register-area") || customElements.define("daikin-register-area", W);
// src/store.ts
var Wn = [
	"dashboard",
	"measurement",
	"setting",
	"equipment",
	"integration"
];
function Gn(e) {
	return Wn.includes(e.group) ? e.group : "measurement";
}
var G = 6e4, Kn = [
	void 0,
	5 * G,
	15 * G,
	30 * G,
	60 * G,
	120 * G,
	300 * G,
	720 * G,
	1440 * G
], qn = 15 * G;
function Jn(e) {
	return e < 60 * G ? `${e / G} min` : `${e / (60 * G)} h`;
}
function Yn(e) {
	let t = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(e);
	if (!t) return;
	let [n = 0, r = 1, i = 1, a = 0, o = 0, s = 0] = t.slice(1).map(Number);
	return new Date(Date.UTC(n, r - 1, i, a, o, s));
}
function Xn(e, t, n, r = Date.now()) {
	let i = e?.last ?? r, a = e?.first ?? i, o = n === void 0 ? i : Math.min(n, i);
	return {
		start: t === void 0 ? a : Math.max(a, o - t),
		end: o,
		following: n === void 0
	};
}
function Zn(e, t) {
	return new Date(e).toLocaleString(t, {
		day: "2-digit",
		month: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit"
	});
}
// src/value-picker.ts
var Qn = "selected-changed", $n = "register-removed", K = class extends T {
	constructor(...e) {
		super(...e), this.selected = [], this.filters = {}, this.onPointerDown = (e) => {
			if (!this.openGroup) return;
			let t = this.querySelector(`.combo.${this.openGroup}`);
			t && !e.composedPath().includes(t) && (this.openGroup = void 0);
		};
	}
	createRenderRoot() {
		return this;
	}
	get language() {
		return A(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return j(this.language, `charts.${e}`);
	}
	connectedCallback() {
		super.connectedCallback(), document.addEventListener("pointerdown", this.onPointerDown, !0);
	}
	disconnectedCallback() {
		super.disconnectedCallback(), document.removeEventListener("pointerdown", this.onPointerDown, !0);
	}
	updated(e) {
		e.has("openGroup") && this.openGroup && this.querySelector(".panel .filter")?.focus();
	}
	get shownValues() {
		return this.store?.values ?? [];
	}
	choose(e) {
		this.selected = e, this.dispatchEvent(new CustomEvent(Qn, { detail: { selected: e } }));
	}
	toggleGroup(e) {
		this.openGroup = this.openGroup === e ? void 0 : e;
	}
	label(e) {
		return `${this.valueName(e)} (${e.bus.toUpperCase()})`;
	}
	valueName(e) {
		return e.name && this.hass?.localize?.(e.name) || ot(this.language, e.key) || e.key;
	}
	render() {
		let e = new Intl.Collator(this.language), t = this.shownValues.map((e) => ({
			value: e,
			label: this.valueName(e)
		})).sort((t, n) => t.value.bus.localeCompare(n.value.bus) || e.compare(t.label, n.label)), n = this.selected.flatMap((e) => {
			let t = this.shownValues.find((t) => t.id === e);
			return t ? [{
				value: t,
				label: this.label(t)
			}] : [];
		}), r = (this.store?.supported ?? []).map((e) => ({
			value: e,
			label: this.valueName(e)
		}));
		return b`<div class="row combos">
        ${Wn.map((e) => {
			let n = t.filter((t) => Gn(t.value) === e), i = r.filter((t) => Gn(t.value) === e);
			return e === "integration" && n.length + i.length === 0 ? S : this.renderCombo(e, n, i);
		})}
        ${this.extra ?? S}
      </div>
      ${this.below ?? S}
      <div class="row chosen">
        ${this.register ? b`<span class="chip register-chip">
                ◆ ${this.register}
                <button
                  type="button"
                  class="remove"
                  aria-label=${this.t("remove")}
                  @click=${() => this.dispatchEvent(new CustomEvent($n))}
                >
                  ×
                </button>
              </span>` : S}
        ${n.map(({ value: e, label: t }) => b`<span class="chip" title=${e.id}>
              ${t}
              <button
                type="button"
                class="remove"
                aria-label=${this.t("remove")}
                @click=${() => this.choose(this.selected.filter((t) => t !== e.id))}
              >
                ×
              </button>
            </span>`)}
        <button
          type="button"
          class="none"
          ?disabled=${n.length === 0 && !this.register}
          @click=${() => {
			this.choose([]), this.register && this.dispatchEvent(new CustomEvent($n));
		}}
        >
          ${this.t("none")}
        </button>
        <span class="muted">
          ${this.t("count").replace("{chosen}", String(n.length)).replace("{count}", String(t.length))}
        </span>
      </div>`;
	}
	renderCombo(e, t, n = []) {
		let r = this.openGroup === e && t.length + n.length > 0, i = t.filter((e) => this.selected.includes(e.value.id)).length, a = (this.filters[e] ?? "").trim().toLowerCase(), o = new Intl.Collator(this.language), s = [...t.map((e) => ({
			...e,
			data: !0
		})), ...n.map((e) => ({
			...e,
			data: !1
		}))].filter(({ value: e, label: t }) => !a || t.toLowerCase().includes(a) || e.id.toLowerCase().includes(a)).sort((e, t) => e.value.bus.localeCompare(t.value.bus) || o.compare(e.label, t.label));
		return b`<div
      class="combo ${e}"
      @keydown=${(e) => {
			e.key === "Escape" && r && (e.stopPropagation(), this.openGroup = void 0);
		}}
    >
      <button
        type="button"
        class="combo-button"
        aria-haspopup="listbox"
        aria-expanded=${r ? "true" : "false"}
        ?disabled=${t.length + n.length === 0}
        @click=${() => this.toggleGroup(e)}
      >
        <span>${this.t(`group_${e}`)}</span>
        <span class="muted">${i}/${t.length}</span>
        <span class="arrow">${r ? "▴" : "▾"}</span>
      </button>
      ${r ? b`<div class="panel">
              <input
                class="filter"
                type="search"
                .value=${this.filters[e] ?? ""}
                placeholder=${this.t("filter")}
                @input=${(t) => {
			this.filters = {
				...this.filters,
				[e]: t.target.value
			};
		}}
              />
              <div class="list" role="listbox" aria-multiselectable="true">
                ${s.length > 0 ? s.map(({ value: e, label: t, data: n }, r) => b`${s[r - 1]?.value.bus === e.bus ? S : b`<div class="bus-title">
                                  ${e.bus.toUpperCase()}
                                </div>`}${n ? this.renderValue(e, t) : this.renderMissing(e, t)}`) : b`<span class="muted">${this.t("no_match")}</span>`}
              </div>
            </div>` : S}
    </div>`;
	}
	renderValue(e, t) {
		return b`<label class="value" title=${e.id}>
      <input
        type="checkbox"
        .checked=${this.selected.includes(e.id)}
        @change=${(t) => {
			let n = t.target.checked, r = this.selected.filter((t) => t !== e.id);
			this.choose(n ? [...r, e.id] : r);
		}}
      />
      ${t}
    </label>`;
	}
	renderMissing(e, t) {
		return b`<label class="value missing">
      <input type="checkbox" disabled />
      ${t}
      <span class="reason"
        >(${this.t(e.disabled ? "entity_disabled" : "no_data")})</span
      >
    </label>`;
	}
};
k([E({ attribute: !1 })], K.prototype, "hass", void 0), k([E({ attribute: !1 })], K.prototype, "store", void 0), k([E({ attribute: !1 })], K.prototype, "selected", void 0), k([E({ attribute: !1 })], K.prototype, "extra", void 0), k([E({ attribute: !1 })], K.prototype, "below", void 0), k([E({ attribute: !1 })], K.prototype, "register", void 0), k([D()], K.prototype, "openGroup", void 0), k([D()], K.prototype, "filters", void 0);
var er = o`
  :host {
    display: block;
  }
  button {
    font: inherit;
    padding: 4px 12px;
    border-radius: 18px;
    border: 1px solid var(--divider-color);
    background: none;
    color: var(--primary-color);
    cursor: pointer;
  }
  button:disabled {
    color: var(--disabled-text-color, #9e9e9e);
    cursor: default;
    opacity: 0.6;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
    margin-bottom: 8px;
  }
  .filter {
    font: inherit;
    padding: 4px 8px;
    border-radius: 6px;
    border: 1px solid var(--divider-color);
    background: var(--card-background-color);
    color: var(--primary-text-color);
  }
  .combo {
    position: relative;
  }
  .combo-button,
  .register-toggle {
    display: flex;
    align-items: center;
    gap: 8px;
    font: inherit;
    padding: 4px 10px;
    border: 1px solid var(--divider-color);
    border-radius: 6px;
    color: var(--primary-text-color);
  }
  .combo-button[aria-expanded="true"] {
    border-color: var(--primary-color);
  }
  .panel {
    position: absolute;
    z-index: 5;
    top: calc(100% + 4px);
    left: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: min(360px, 90vw);
    padding: 8px;
    border: 1px solid var(--divider-color);
    border-radius: 6px;
    background: var(--card-background-color, #fff);
    box-shadow: var(--ha-card-box-shadow, 0 2px 8px rgba(0, 0, 0, 0.25));
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 320px;
    overflow: auto;
  }
  .list > * {
    flex-shrink: 0;
  }
  /* centred title between two lines, in the colour of the buttons of the
       dashboard (light and dark layout) */
  .bus-title {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 6px;
    font-size: 1.05em;
    font-weight: 600;
    letter-spacing: 0.05em;
    color: #a67c00;
  }
  :host([dark]) .bus-title {
    color: #ffd166;
  }
  .bus-title::before,
  .bus-title::after {
    content: "";
    flex: 1;
    border-top: 1px solid var(--divider-color);
  }
  .bus-title:first-child {
    margin-top: 0;
  }
  /* the chips of the chosen values: some air to the lists above and the charts below */
  .chosen {
    min-height: 28px;
    margin: 26px 0 16px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 0 2px 0 10px;
    border-radius: 14px;
    background: var(--secondary-background-color, #eee);
    white-space: nowrap;
  }
  .chip.register-chip {
    outline: 2px solid var(--daikin-register-color, #a67c00);
    outline-offset: -2px;
  }
  .register-toggle[aria-pressed="true"] {
    border-color: var(--primary-color);
    background: var(--secondary-background-color, #e8e8e8);
  }
  .remove {
    padding: 0 6px;
    font-size: 1.1em;
    color: var(--secondary-text-color);
  }
  .value {
    display: flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .value.missing {
    cursor: default;
    color: var(--disabled-text-color, #9e9e9e);
  }
  .value .reason {
    margin-left: auto;
    padding-left: 8px;
  }
  .note,
  .muted {
    color: var(--secondary-text-color);
  }
`;
customElements.get("daikin-value-picker") || customElements.define("daikin-value-picker", K);
// src/charts.ts
var tr = ["state-history-charts"];
async function nr(e) {
	let t = document.createElement("partial-panel-resolver"), n = Object.fromEntries(e.map((e) => [e, {
		component_name: e,
		url_path: e
	}])), r = t?._getRoutes?.(n)?.routes ?? {};
	await Promise.all(e.map((e) => r[e]?.load?.()));
}
function rr() {
	return tr.filter((e) => !customElements.get(e));
}
async function ir(e = 1e4, t = window) {
	if (rr().length === 0) return [];
	try {
		await nr(["history"]), rr().length > 0 && (await t.loadCardHelpers?.())?.createCardElement({
			type: "history-graph",
			entities: []
		});
		let n = rr();
		await Promise.race([Promise.all(n.map((e) => customElements.whenDefined(e))), new Promise((t) => setTimeout(t, e))]);
	} catch (e) {
		console.warn("Daikin debugger: loading the charts failed", e);
	}
	return rr();
}
function ar(e) {
	return `${e.kind === "binary" ? "binary_sensor" : "sensor"}.daikin_log_${`${e.bus}_${e.key}`.toLowerCase().replace(/\W/g, "_")}`;
}
function or(e, t, n) {
	let r = {
		line: [],
		timeline: []
	};
	for (let i of e) {
		let e = t[i.id];
		if (!e) continue;
		let a = ar(i), o = n.label(i);
		if (i.kind === "number") {
			let t = i.unit ?? "", n = r.line.find((e) => e.identifier === t);
			n || (n = {
				unit: t,
				identifier: t,
				data: []
			}, r.line.push(n)), n.data.push({
				domain: "sensor",
				entity_id: a,
				name: o,
				states: e.map(([e, t]) => ({
					state: t === null ? "unknown" : String(t),
					last_changed: e
				}))
			});
		} else r.timeline.push({
			entity_id: a,
			name: o,
			data: e.map(([e, t]) => ({
				state: t === null ? "unknown" : String(t),
				state_localize: t === null ? n.unknown : n.state(i, String(t)),
				last_changed: e
			}))
		});
	}
	return r;
}
function sr(e) {
	let t = {};
	for (let n of e.line) for (let e of n.data) t[e.entity_id] = {
		entity_id: e.entity_id,
		state: e.states.at(-1)?.state ?? "unknown",
		attributes: {
			friendly_name: e.name,
			unit_of_measurement: n.unit,
			state_class: "measurement"
		}
	};
	for (let n of e.timeline) {
		let e = [...new Set(n.data.map((e) => e.state))].filter((e) => e !== "unknown"), r = n.entity_id.startsWith("binary_sensor.");
		t[n.entity_id] = {
			entity_id: n.entity_id,
			state: n.data.at(-1)?.state ?? "unknown",
			attributes: r ? { friendly_name: n.name } : {
				friendly_name: n.name,
				device_class: "enum",
				options: e
			}
		};
	}
	return t;
}
var cr = "daikin_heat_pump_control.charts";
function lr(e = localStorage) {
	try {
		let t = JSON.parse(e.getItem("daikin_heat_pump_control.charts") ?? "{}")?.selected;
		return Array.isArray(t) ? t.filter((e) => typeof e == "string") : [];
	} catch {
		return [];
	}
}
function ur(e) {
	try {
		localStorage.setItem(cr, JSON.stringify({ selected: e }));
	} catch {}
}
var q = class extends T {
	constructor(...e) {
		super(...e), this.selected = lr(), this.registerOpen = Vn().open, this.observed = /* @__PURE__ */ new WeakSet(), this.request = 0, this.askedAt = 0, this.stateSubscribers = /* @__PURE__ */ new Set();
	}
	get language() {
		return A(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return j(this.language, `charts.${e}`);
	}
	connectedCallback() {
		super.connectedCallback(), this.missing === void 0 && ir().then((e) => {
			this.missing = e;
		});
	}
	willUpdate(e) {
		e.has("hass") && this.toggleAttribute("dark", this.hass?.themes?.darkMode ?? !1);
	}
	updated(e) {
		e.has("register") && this.rebuild(), this.refreshIfNeeded(), this.markRegister();
	}
	get registerEntity() {
		return this.register ? ar(this.register.value) : void 0;
	}
	markRegister() {
		let e = this.registerEntity;
		if (e) for (let t of this.shadowRoot?.querySelectorAll(".main state-history-charts") ?? []) {
			Ln(t, e);
			let n = t.shadowRoot;
			n && !this.observed.has(n) && (this.observed.add(n), new MutationObserver(() => {
				let e = this.registerEntity;
				e && Ln(t, e);
			}).observe(n, {
				childList: !0,
				subtree: !0
			}));
		}
	}
	get chosen() {
		return this.shownValues.filter((e) => this.selected.includes(e.id));
	}
	get shownValues() {
		return this.store?.values ?? [];
	}
	spanRequest() {
		let e = this.range;
		return e ? e.following ? this.store?.first !== null && this.store?.first !== void 0 && e.start <= this.store.first ? {} : { span: e.end - e.start } : {
			start: e.start,
			end: e.end
		} : {};
	}
	refreshIfNeeded() {
		if (!this.hass || !this.store || !this.range) return;
		let e = this.chosen.map((e) => e.id), t = JSON.stringify([
			e,
			this.spanRequest(),
			this.range.following
		]), n = this.range.following && Date.now() - this.askedAt >= 1e4;
		(t !== this.asked || n) && (this.asked = t, this.askedAt = Date.now(), this.refresh(e));
	}
	texts() {
		let e = (e) => e && this.hass?.localize?.(e) || "";
		return {
			label: (t) => t.bus === "register" ? `◆ ${t.key}` : `${e(t.name) || ot(this.language, t.key) || t.key} (${t.bus.toUpperCase()})`,
			state: (t, n) => {
				if (t.kind === "binary") return e(`component.binary_sensor.entity_component._.state.${n}`) || n;
				let r = t.name.endsWith(".name") ? `${t.name.slice(0, -5)}.state.${n}` : "";
				return e(r) || n;
			},
			unknown: e("state.default.unknown") || this.t("unknown")
		};
	}
	async refresh(e) {
		if (!this.hass) return;
		if (e.length === 0) {
			this.answer = void 0, this.rebuild();
			return;
		}
		let t = ++this.request;
		try {
			let n = await this.hass.callWS({
				type: `${B}/debug/series/get`,
				ids: e,
				...this.spanRequest(),
				points: Math.max(200, Math.min(2e3, Math.round(this.clientWidth)))
			});
			if (t !== this.request) return;
			this.answer = n, this.error = void 0, this.rebuild();
		} catch (e) {
			t === this.request && (this.error = e?.code ?? "error");
		}
	}
	rebuild() {
		let e = [...this.register ? [this.register.value] : [], ...this.answer ? this.chosen : []], t = { ...this.answer?.series ?? {} };
		this.register && (t[this.register.value.id] = this.register.points);
		let n = e.length ? or(e, t, this.texts()) : void 0, r = this.registerEntity, i = n && r ? Fn(n, r) : { main: n };
		this.history = i.main, this.registerHistory = i.register;
		let a = this.chartStates;
		for (let e of this.stateSubscribers) e(a);
	}
	choose(e) {
		this.selected = e, ur(e);
	}
	get chartStates() {
		return {
			...this.hass?.states ?? {},
			...this.history ? sr(this.history) : {},
			...this.registerHistory ? sr(this.registerHistory) : {}
		};
	}
	onContextRequest(e) {
		let t = e;
		if (t.context !== "states" || !t.callback) return;
		e.stopPropagation();
		let n = t.callback;
		t.subscribe ? (this.stateSubscribers.add(n), n(this.chartStates, () => this.stateSubscribers.delete(n))) : n(this.chartStates);
	}
	renderCharts() {
		if (this.missing === void 0) return b`<p class="note">${this.t("loading")}</p>`;
		if (this.missing.length > 0) return b`<p class="note">
        ${this.t("unavailable")} (${this.missing.join(", ")})
      </p>`;
		if (this.error) return b`<p class="note">${this.t("error")}</p>`;
		if (!this.history && !this.registerHistory) return b`<p class="note">${this.t("choose")}</p>`;
		let e = this.answer ?? this.range, t = (t) => b`<state-history-charts
        .hass=${this.hass}
        .historyData=${t}
        .startTime=${new Date(e?.start ?? Date.now())}
        .endTime=${new Date(e?.end ?? Date.now())}
        .clickForMoreInfo=${!1}
        sync-charts
        @hass-more-info=${(e) => {
			e.stopPropagation();
		}}
      ></state-history-charts>`;
		return b`<div
      class="charts"
      @context-request=${(e) => this.onContextRequest(e)}
    >
      ${this.registerHistory ? b`<div class="register-chart">
              ${t(this.registerHistory)}
            </div>` : S}
      ${this.history ? b`<div class="main">${t(this.history)}</div>` : S}
    </div>`;
	}
	render() {
		return this.store ? this.store.values.length === 0 ? b`<p class="note">${this.t("empty")}</p>` : b`<daikin-value-picker
        .hass=${this.hass}
        .store=${this.store}
        .selected=${this.selected}
        .register=${this.register?.value.key}
        .extra=${b`<button
          type="button"
          class="register-toggle"
          aria-pressed=${this.registerOpen ? "true" : "false"}
          @click=${() => {
			this.registerOpen = !this.registerOpen;
		}}
        >
          <span>${this.t("registers")}</span>
          <span class="arrow">${this.registerOpen ? "▴" : "▾"}</span>
        </button>`}
        .below=${b`<daikin-register-area
          .hass=${this.hass}
          .store=${this.store}
          .range=${this.range}
          ?open=${this.registerOpen}
          @register-changed=${(e) => {
			this.register = e.detail;
		}}
        ></daikin-register-area>`}
        @selected-changed=${(e) => this.choose(e.detail.selected)}
        @register-removed=${() => this.shadowRoot?.querySelector("daikin-register-area")?.clear()}
      ></daikin-value-picker>
      ${this.renderCharts()}` : b`<p class="note">${this.t("loading")}</p>`;
	}
	static {
		this.styles = [er, o`
      :host {
        --daikin-register-color: #a67c00;
      }
      :host([dark]) {
        --daikin-register-color: #ffd166;
      }
      /* the time line of the register apart: framed like its line chart */
      .register-chart {
        outline: 2px solid var(--daikin-register-color);
        outline-offset: 2px;
        background: rgba(166, 124, 0, 0.06);
        margin-bottom: 12px;
      }
      state-history-charts {
        display: block;
        margin-top: 8px;
      }
    `];
	}
};
k([E({ attribute: !1 })], q.prototype, "hass", void 0), k([E({ attribute: !1 })], q.prototype, "store", void 0), k([E({ attribute: !1 })], q.prototype, "range", void 0), k([D()], q.prototype, "selected", void 0), k([D()], q.prototype, "missing", void 0), k([D()], q.prototype, "error", void 0), k([D()], q.prototype, "history", void 0), k([D()], q.prototype, "answer", void 0), k([D()], q.prototype, "register", void 0), k([D()], q.prototype, "registerHistory", void 0), k([D()], q.prototype, "registerOpen", void 0);
// src/debugger.ts
var dr = (e, t = 2) => String(e).padStart(t, "0");
function fr(e) {
	let t = new Date(e);
	return `${dr(t.getHours())}:${dr(t.getMinutes())}:${dr(t.getSeconds())}.${dr(t.getMilliseconds(), 3)}`;
}
function pr(e, t) {
	let n = t.key ?? (t.register === void 0 ? "" : `0x${t.register}`);
	return j(e, `debugger.event_${t.kind}`).replace("{target}", n).replace("{count}", String(t.count ?? "")).replace(/[:\s]+$/, "");
}
function mr(e, t, n = () => "") {
	let r = [
		fr(e.time),
		e.esp === void 0 ? "[–]" : `[${e.esp}]`,
		e.bus.toUpperCase().padEnd(4),
		e.dir === "event" ? "--" : e.dir.toUpperCase()
	];
	e.can_id !== void 0 && r.push(e.can_id), e.data !== void 0 && r.push(e.data);
	let i = r.join(" ");
	for (let r of e.values ?? []) {
		let e = r.name && n(r.name) || ot(t, r.key) || r.key;
		i += ` | ${e}: ${r.value}${r.unconfirmed ? " (?)" : ""}`;
	}
	return e.event && (i += ` | ${pr(t, e.event)}`), i;
}
function hr(e) {
	let t = e.event?.kind;
	return t !== void 0 && t !== "detection" && t !== "unknown" && !t.startsWith("survey_");
}
function gr(e, t) {
	let n = (e) => j(t, `debugger.${e}`);
	if (!e) return [];
	let r = (e) => e || n("device_unknown"), i = (e) => n(e === !0 ? "yes" : e === !1 ? "no" : "device_unknown"), a = `${r(e.uart_protocol)}` + (e.uart_detected_protocol ? ` (${n("device_detected")} ${e.uart_detected_protocol})` : e.indoor_unit_protocol ? ` (${n("device_from_indoor")} ${e.indoor_unit_protocol})` : ""), o = [`${n("device_indoor")}: ${r(e.indoor_unit_name ?? e.indoor_unit)} · ${n("device_outdoor")}: ${r(e.outdoor_unit)} · ${n("device_protocol")}: ${a} · ${n("device_master")}: ${i(e.master)}`, [
		`${n("device_integration")} ${r(e.integration)}`,
		...e.rocon_software ? [`${n("device_controller")} ${e.rocon_software}`] : [],
		...(e.bridges ?? []).map((e) => `${e.name} (${e.buses.join("+").toUpperCase()}): ${n("device_bridge")} ${r(e.bridge)}, ESPHome ${r(e.esphome)}`)
	].join(" · ")], s = e.survey;
	if (s) {
		let e = Object.values(s.registers), t = (t) => e.filter((e) => e.result === t).length;
		o.push(n("device_survey").replace("{at}", new Date(s.at).toLocaleString()).replace("{answer}", String(t("answer"))).replace("{nak}", String(t("nak"))).replace("{none}", String(t("none"))));
	} else o.push(n("device_no_survey"));
	return o;
}
var _r = "daikin_heat_pump_control.debugger", vr = {
	can: !0,
	uart: !0,
	calc: !0,
	newestFirst: !0,
	tab: "charts",
	span: qn
};
function yr(e = localStorage) {
	let t = {};
	try {
		let n = JSON.parse(e.getItem("daikin_heat_pump_control.debugger") ?? "{}");
		n && typeof n == "object" && (t = n);
	} catch {}
	let n = (e) => typeof t[e] == "boolean" ? t[e] : vr[e];
	return {
		can: n("can"),
		uart: n("uart"),
		calc: n("calc"),
		newestFirst: n("newestFirst"),
		tab: t.tab === "log" ? "log" : "charts",
		span: t.span === null ? null : typeof t.span == "number" && Kn.includes(t.span) ? t.span : qn
	};
}
function br(e, t = localStorage) {
	try {
		t.setItem(_r, JSON.stringify(e));
	} catch {}
}
async function xr(e) {
	let t = new Uint8Array(await e.slice(0, 2).arrayBuffer());
	if (t[0] === 31 && t[1] === 139) return e;
	let n = e.stream().pipeThrough(new CompressionStream("gzip"));
	return new Response(n).blob();
}
function Sr(e) {
	return `line ${e.dir}${hr(e) ? " warning" : ""}`;
}
var J = class extends T {
	constructor(...e) {
		super(...e), this.narrow = !1, this.settings = yr(), this.buses = [], this.dev = !1, this.frontend = null, this.notLoaded = !1, this.show = {
			can: this.settings.can,
			uart: this.settings.uart
		}, this.newestFirst = this.settings.newestFirst, this.calc = this.settings.calc, this.tab = this.settings.tab, this.filter = "", this.span = this.settings.span ?? void 0, this.heldByScroll = !1, this.heldLines = 0, this.lines = [], this.moreOlder = !1, this.loadingLines = !1, this.copied = !1, this.started = !1, this.loadRequest = 0, this.ownScroll = !1, this.loadInfo = async () => {
			if (this.hass) try {
				let e = await this.hass.callWS({ type: `${B}/debug/info` });
				this.buses = e.buses, this.dev = e.dev === !0, this.frontend = e.frontend ?? null, this.notLoaded = !1;
			} catch {
				this.notLoaded = !0;
			}
		}, this.follow = () => {
			this.end = void 0, this.heldByScroll = !1, this.loadedKey = void 0;
		}, this.entityName = (e) => this.hass?.localize?.(e) ?? "";
	}
	get language() {
		return A(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return j(this.language, `debugger.${e}`);
	}
	connectedCallback() {
		super.connectedCallback(), this.started && this.subscribeStore();
	}
	disconnectedCallback() {
		super.disconnectedCallback(), this.unsubscribeStore?.then((e) => e?.()), this.unsubscribeStore = void 0, this.stopLines();
	}
	willUpdate(e) {
		e.has("hass") && this.hass && !this.started && (this.started = !0, this.hass.loadBackendTranslation?.("entity", B), this.loadInfo(), this.subscribeStore());
	}
	updated() {
		if (this.followLines(), this.tab === "log" && this.loadIfNeeded(), this.range.following && this.list) {
			let e = this.newestFirst ? 0 : this.list.scrollHeight;
			Math.abs(this.list.scrollTop - e) > 1 && (this.ownScroll = !0, this.list.scrollTop = e);
		}
	}
	subscribeStore() {
		this.hass && !this.unsubscribeStore && (this.unsubscribeStore = this.hass.connection.subscribeMessage((e) => this.onStore(e), { type: `${B}/debug/store/subscribe` }).catch((e) => {
			this.storeError = e?.code ?? "error", this.unsubscribeStore = void 0;
		}));
	}
	onStore(e) {
		let t = this.store;
		this.store = e, this.storeError = void 0, t && (t.source !== e.source || t.name !== e.name || e.lines < t.lines) && (this.end = void 0, this.heldByScroll = !1, this.loadedKey = void 0);
	}
	save() {
		this.settings = {
			can: this.show.can,
			uart: this.show.uart,
			calc: this.calc,
			newestFirst: this.newestFirst,
			tab: this.tab,
			span: this.span ?? null
		}, br(this.settings);
	}
	get range() {
		return Xn(this.store, this.span, this.end);
	}
	get shownBuses() {
		return ["can", "uart"].filter((e) => this.show[e]);
	}
	chooseSpan(e) {
		this.span = e, this.save(), this.follow();
	}
	hold(e) {
		this.range.following && (this.end = this.range.end, this.heldByScroll = e, this.heldLines = this.store?.lines ?? 0, e && (this.loadedKey = this.listKey));
	}
	page(e) {
		let t = this.range, n = this.span ?? t.end - t.start;
		t.following && this.hold(!1), this.heldByScroll = !1;
		let r = t.end + e * n;
		e > 0 && r >= (this.store?.last ?? r) ? this.follow() : (this.end = r, this.loadedKey = void 0);
	}
	get newLines() {
		return this.range.following || !this.isLive ? 0 : Math.max(0, (this.store?.lines ?? 0) - this.heldLines);
	}
	get isLive() {
		return this.store?.source === "live" && this.store.recording === !0;
	}
	loadIfNeeded() {
		if (!this.hass || !this.store) return;
		let e = this.listKey;
		e !== this.loadedKey && (this.loadedKey = e, this.loadPage(void 0));
	}
	get listKey() {
		let e = this.range;
		return JSON.stringify([
			this.shownBuses,
			this.calc,
			this.filter.trim(),
			this.span,
			e.following ? null : e.end,
			this.store?.source,
			this.store?.name
		]);
	}
	async loadPage(e) {
		if (!this.hass) return;
		let t = this.range, n = ++this.loadRequest;
		this.loadingLines = !0;
		try {
			let r = await this.hass.callWS({
				type: `${B}/debug/lines`,
				limit: 200,
				buses: this.shownBuses,
				...this.calc ? {} : { calc: !1 },
				...this.filter.trim() ? { text: this.filter.trim() } : {},
				...e === void 0 ? t.following ? {} : { before: t.end + 1 } : { before: e }
			});
			if (n !== this.loadRequest) return;
			let i = r.lines.filter((e) => e.time >= t.start);
			this.lines = e === void 0 ? i : [...i, ...this.lines], this.moreOlder = r.more_before && i.length === r.lines.length;
		} catch {
			n === this.loadRequest && (this.lines = []);
		} finally {
			n === this.loadRequest && (this.loadingLines = !1);
		}
	}
	loadOlder() {
		let e = this.lines[0];
		e && this.loadPage(e.time);
	}
	stopLines() {
		this.unsubscribeLines?.then((e) => e?.()), this.unsubscribeLines = void 0, this.linesKey = void 0;
	}
	followLines() {
		let e = this.hass, t = this.tab === "log" && this.range.following && this.isLive && e, n = JSON.stringify([
			this.shownBuses,
			this.calc,
			this.filter.trim()
		]);
		t ? this.unsubscribeLines && n === this.linesKey || (this.stopLines(), this.linesKey = n, this.unsubscribeLines = t.connection.subscribeMessage((e) => this.addLines(e.lines), {
			type: `${B}/debug/lines/subscribe`,
			buses: this.shownBuses,
			...this.calc ? {} : { calc: !1 },
			...this.filter.trim() ? { text: this.filter.trim() } : {}
		}).catch(() => void 0)) : this.unsubscribeLines && this.stopLines();
	}
	addLines(e) {
		if (!this.range.following) return;
		let t = this.range.start, n = [...this.lines, ...e].filter((e) => e.time >= t);
		n.length > 2e3 && (n = n.slice(-2e3), this.moreOlder = !0), this.lines = n;
	}
	onScroll() {
		let e = this.list;
		if (!e) return;
		if (this.ownScroll) {
			this.ownScroll = !1;
			return;
		}
		let t = this.newestFirst ? e.scrollTop <= 2 : e.scrollTop + e.clientHeight >= e.scrollHeight - 2;
		!t && this.range.following ? this.hold(!0) : t && !this.range.following && this.heldByScroll && this.follow();
	}
	get shown() {
		let e = this.lines.map((e) => ({
			line: e,
			text: mr(e, this.language, this.entityName)
		}));
		return this.newestFirst ? e.reverse() : e;
	}
	get head() {
		return gr(this.store?.device, this.language);
	}
	async copy() {
		let e = [...this.head, ...this.shown.map(({ text: e }) => e)].join("\n");
		try {
			await navigator.clipboard.writeText(e), this.copied = !0, setTimeout(() => {
				this.copied = !1;
			}, 2e3);
		} catch {
			this.copied = !1;
		}
	}
	async call(e, t) {
		if (!this.hass) return !1;
		try {
			return await this.hass.callWS(e), this.notice = t ? {
				kind: "ok",
				text: t
			} : void 0, !0;
		} catch (e) {
			let t = e?.code ?? "failed";
			return this.notice = {
				kind: "error",
				text: this.errorText(t)
			}, !1;
		}
	}
	errorText(e) {
		let t = j(this.language, `debugger.store_error_${e}`);
		return t.startsWith("debugger.") ? this.t("store_error_failed").replace("{code}", e) : t;
	}
	record(e) {
		this.call({
			type: `${B}/debug/store/record`,
			on: e
		});
	}
	clear() {
		this.follow(), this.call({ type: `${B}/debug/store/clear` });
	}
	async saveAsRecording() {
		await this.call({ type: `${B}/debug/store/save` }, this.t("saved"));
	}
	async export() {
		if (this.hass) try {
			let e = await this.hass.callWS({
				type: "auth/sign_path",
				path: `/api/${B}/debug/export`
			}), t = document.createElement("a");
			t.href = e.path, t.click();
		} catch {
			this.notice = {
				kind: "error",
				text: this.errorText("failed")
			};
		}
	}
	chooseImport() {
		this.importFile?.click();
	}
	async import(e) {
		let t = e.target, n = t.files?.[0];
		if (t.value = "", n && this.hass?.fetchWithAuth) {
			this.importing = n.name, this.notice = void 0;
			try {
				let e = await this.hass.fetchWithAuth(`/api/${B}/debug/import?name=${encodeURIComponent(n.name)}`, {
					method: "POST",
					body: await xr(n)
				});
				if (!e.ok) {
					let t = await e.text() || String(e.status);
					this.notice = {
						kind: "error",
						text: this.t("import_failed").replace("{file}", n.name).replace("{reason}", this.errorText(t))
					};
					return;
				}
				this.follow();
			} catch {
				this.notice = {
					kind: "error",
					text: this.t("import_failed").replace("{file}", n.name).replace("{reason}", this.errorText("failed"))
				};
			} finally {
				this.importing = void 0;
			}
		}
	}
	renderSource() {
		let e = this.store;
		if (!e) return S;
		let t = this.importing !== void 0, n = (e) => e === null ? "–" : Zn(e, this.language), r = `${e.lines.toLocaleString(this.language)} ${this.t("source_lines")}${e.first === null ? "" : ` · ${n(e.first)} – ${n(e.last)}`}`, i, a = b``, o;
		if (e.source === "live") i = b`<span class="source-title">${this.t("source_live")}</span>`, a = e.recording ? b`<span class="recording"
              ><span class="dot rec"></span>${this.t("recording_on")}${e.recording_locked ? b` <span class="muted"
                      >(${this.t("recording_locked")})</span
                    >` : S}</span
            >
            <button
              type="button"
              class="record-stop"
              ?disabled=${t || e.recording_locked}
              @click=${() => this.record(!1)}
            >
              ${this.t("recording_stop_button")}
            </button>` : b`<span class="recording"
              ><span class="dot stop"></span>${this.t("recording_off")}</span
            >
            <button
              type="button"
              class="record-start filled"
              ?disabled=${t}
              @click=${() => this.record(!0)}
            >
              ${this.t("recording_start_button")}
            </button>`, o = b`<button
        type="button"
        class="save"
        ?disabled=${t || e.lines === 0 || e.recording_locked}
        title=${this.t("save_title")}
        @click=${this.saveAsRecording}
      >
        ${this.t("save")}
      </button>`;
		else {
			let r = Yn(e.name ?? "");
			i = b`<span class="source-title"
        ><span class="dot file"></span>${e.source === "import" ? this.t("source_import").replace("{file}", e.name ?? "") : this.t("source_recording").replace("{start}", r ? n(r.getTime()) : e.name ?? "")}</span
      >`, o = b`<button
        type="button"
        class="live-again filled"
        ?disabled=${t}
        @click=${this.clear}
      >
        ${this.t("back_to_live")}
      </button>`;
		}
		return b`<div class="card source">
        <div class="row">
          ${i} ${a}
          <span class="badge">${r}</span>
          <span class="grow"></span>
          ${o}
          <button
            type="button"
            class="import"
            ?disabled=${t}
            @click=${this.chooseImport}
          >
            ${this.t("import")}
          </button>
          <input
            class="import-file"
            type="file"
            accept=".json,.gz,application/json,application/gzip"
            hidden
            @change=${this.import}
          />
          <button
            type="button"
            class="export"
            ?disabled=${t || e.lines === 0}
            @click=${this.export}
          >
            ${this.t("export")}
          </button>
          ${e.source === "live" ? b`<button
                  type="button"
                  class="clear"
                  ?disabled=${t}
                  @click=${this.clear}
                >
                  ${this.t("clear")}
                </button>` : S}
        </div>
      </div>
      ${this.importing ? b`<div class="info">
              ${this.t("importing").replace("{file}", this.importing)}
            </div>` : S}
      ${this.notice ? b`<div class="info ${this.notice.kind}">
              ${this.notice.text}
            </div>` : S}`;
	}
	renderTime() {
		let e = this.store;
		if (!e) return S;
		let t = this.range, n = this.span === void 0, r = e.first ?? t.start, i = this.newLines;
		return b`<div class="card time">
      <div class="row">
        <span class="muted">${this.t("time_span")}</span>
        ${Kn.map((e) => b`<button
              type="button"
              class="span ${e === this.span ? "chosen" : ""}"
              @click=${() => this.chooseSpan(e)}
            >
              ${e === void 0 ? this.t("time_whole") : Jn(e)}
            </button>`)}
      </div>
      <div class="row">
        <button
          type="button"
          class="previous"
          ?disabled=${n || t.start <= r}
          @click=${() => this.page(-1)}
        >
          ◀
        </button>
        <span class="range"
          >${e.first === null ? "–" : `${Zn(t.start, this.language)} – ${Zn(t.end, this.language)}`}</span
        >
        <button
          type="button"
          class="next"
          ?disabled=${t.following}
          @click=${() => n ? this.follow() : this.page(1)}
        >
          ▶
        </button>
        ${t.following && this.isLive ? b`<span class="live">● ${this.t("time_live")}</span>` : S}
        ${!t.following && this.isLive ? b`<span class="held"
                  >⏸
                  ${this.t("time_held").replace("{count}", i.toLocaleString(this.language))}</span
                >
                <button
                  type="button"
                  class="newest filled"
                  @click=${this.follow}
                >
                  ${this.t("time_newest")}
                </button>` : S}
      </div>
    </div>`;
	}
	checkbox(e) {
		let t = this.buses.includes(e) || (this.store?.buses ?? []).includes(e);
		return b`<label class=${t ? "" : "absent"}>
      <input
        type="checkbox"
        class="bus-${e}"
        .checked=${this.show[e]}
        ?disabled=${!t}
        @change=${(t) => {
			this.show = {
				...this.show,
				[e]: t.target.checked
			}, this.save();
		}}
      />
      ${e.toUpperCase()}
    </label>`;
	}
	renderFilters() {
		return b`<div class="row filters">
      ${this.tab === "log" ? b`${this.checkbox("can")} ${this.checkbox("uart")}
              <input
                class="filter"
                type="search"
                .value=${this.filter}
                placeholder=${this.t("filter")}
                @input=${(e) => {
			let t = e.target.value;
			clearTimeout(this.filterTimer), this.filterTimer = setTimeout(() => {
				this.filter = t;
			}, 300);
		}}
              />` : S}
      ${this.tab === "log" ? b`<label>
                <input
                  type="checkbox"
                  class="calc"
                  .checked=${this.calc}
                  @change=${(e) => {
			this.calc = e.target.checked, this.save();
		}}
                />
                ${this.t("calc")}
              </label>
              <label>
                <input
                  type="checkbox"
                  class="newest-first"
                  .checked=${this.newestFirst}
                  @change=${(e) => {
			this.newestFirst = e.target.checked, this.save();
		}}
                />
                ${this.t("newest_first")}
              </label>
              <span class="grow"></span>
              <button type="button" class="copy" @click=${this.copy}>
                ${this.copied ? this.t("copied") : this.t("copy")}
              </button>` : S}
    </div>`;
	}
	renderLog() {
		let e = this.shown, t = this.range, n = t.start <= (this.store?.first ?? t.start), r = this.moreOlder ? b`<div class="line more" @click=${this.loadOlder}>
          ${this.newestFirst ? "▼" : "▲"} ${this.t("older")}
        </div>` : e.length ? b`<div class="line end">
            ${n ? this.t("start_of_store") : this.t("start_of_span")}
          </div>` : S, i = this.newLines, a = !t.following && this.isLive ? b`<button
            type="button"
            class="jump ${this.newestFirst ? "top" : "bottom"} filled"
            @click=${this.follow}
          >
            ${this.newestFirst ? "▲" : "▼"} ${this.t("time_newest")}
            (${i.toLocaleString(this.language)})
          </button>` : S, o = e.length ? e.map(({ line: e, text: t }) => b`<div class=${Sr(e)}>${t}</div>`) : b`<div class="empty">
          ${this.loadingLines ? this.t("loading") : this.t("empty")}
        </div>`;
		return b`<div class="head">
        ${this.head.map((e) => b`<div class="line device">${e}</div>`)}
      </div>
      <div class="status">
        ${this.t("lines_loaded").replace("{count}", e.length.toLocaleString(this.language))}
      </div>
      <div class="listwrap">
        ${a}
        <div class="list" @scroll=${this.onScroll}>
          ${this.newestFirst ? b`${o}${r}` : b`${r}${o}`}
        </div>
      </div>`;
	}
	render() {
		let e = this.store;
		return b`
      <div class="toolbar">
        <ha-menu-button
          .hass=${this.hass}
          .narrow=${this.narrow}
        ></ha-menu-button>
        <div class="title">Debugger</div>
      </div>
      <div class="page">
        ${rn(this.language, this.frontend)}
        ${this.notLoaded ? b`<p class="note">${this.t("not_loaded")}</p>` : S}
        ${this.storeError ? b`<p class="note">${this.errorText(this.storeError)}</p>` : S}
        ${this.renderSource()} ${this.renderTime()}
        ${e ? b`<div class="card views">
                <div class="tabs">
                  ${["charts", "log"].map((e) => b`<button
                        type="button"
                        class="tab tab-${e} ${this.tab === e ? "on" : ""}"
                        @click=${() => {
			this.tab = e, this.save();
		}}
                      >
                        ${this.t(`tab_${e}`)}
                      </button>`)}
                </div>
                ${this.renderFilters()}
                ${this.tab === "log" ? this.renderLog() : b`<daikin-debugger-charts
                        .hass=${this.hass}
                        .store=${e}
                        .range=${this.range}
                      ></daikin-debugger-charts>`}
              </div>` : S}
        <daikin-debugger-recordings
          .hass=${this.hass}
          .loaded=${e?.source === "recording" ? e.name ?? void 0 : void 0}
        ></daikin-debugger-recordings>
        ${this.dev && this.buses.includes("can") ? b`<daikin-debugger-can-send
                .hass=${this.hass}
              ></daikin-debugger-can-send>` : S}
      </div>
    `;
	}
	static {
		this.styles = [an, o`
      :host {
        display: block;
        height: 100vh;
        overflow-y: auto;
        background: var(--primary-background-color);
        color: var(--primary-text-color);
      }
      .toolbar {
        position: sticky;
        top: 0;
        z-index: 3;
        display: flex;
        align-items: center;
        height: var(--header-height, 56px);
        padding: 0 12px;
        box-sizing: border-box;
        background: var(--app-header-background-color, var(--primary-color));
        color: var(--app-header-text-color, var(--text-primary-color));
        border-bottom: var(--app-header-border-bottom, none);
      }
      .title {
        flex: 1;
        margin-left: 12px;
        font-size: 20px;
      }
      .page {
        padding: 12px 16px 24px;
      }
      .card {
        background: var(--card-background-color);
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        padding: 10px 14px;
        margin-bottom: 10px;
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 12px;
      }
      .time .row + .row {
        margin-top: 8px;
      }
      .grow {
        flex: 1;
      }
      .muted {
        color: var(--secondary-text-color);
      }
      .source-title {
        font-size: 16px;
        font-weight: 500;
      }
      .dot {
        display: inline-block;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        margin-right: 4px;
        vertical-align: -1px;
      }
      .dot.rec {
        background: var(--error-color, #db4437);
      }
      .dot.stop {
        background: var(--secondary-text-color);
        border-radius: 2px;
      }
      .dot.file {
        background: var(--primary-color);
        border-radius: 2px;
      }
      .badge {
        font-size: 12px;
        padding: 2px 8px;
        border-radius: 10px;
        background: var(--secondary-background-color);
        color: var(--secondary-text-color);
      }
      .info {
        padding: 8px 12px;
        border-radius: 6px;
        margin-bottom: 10px;
        background: var(--secondary-background-color);
      }
      .info.error {
        color: var(--error-color, #db4437);
      }
      .info.ok {
        color: var(--success-color, #43a047);
      }
      .note {
        color: var(--error-color);
      }
      label {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        cursor: pointer;
      }
      label.absent {
        color: var(--disabled-text-color);
        cursor: default;
      }
      button {
        font: inherit;
        padding: 6px 14px;
        border-radius: 18px;
        border: 1px solid var(--divider-color);
        background: none;
        color: var(--primary-color);
        cursor: pointer;
      }
      button:disabled {
        color: var(--disabled-text-color, #9e9e9e);
        opacity: 0.55;
        cursor: default;
      }
      button.filled,
      .span.chosen {
        background: var(--primary-color);
        color: var(--text-primary-color, #fff);
        border-color: var(--primary-color);
      }
      .time button {
        padding: 3px 10px;
      }
      .range {
        font-variant-numeric: tabular-nums;
      }
      .live {
        color: var(--error-color, #db4437);
        font-weight: 500;
      }
      .held {
        color: var(--warning-color, #ffa600);
        font-weight: 500;
      }
      .tabs {
        display: flex;
        border-bottom: 1px solid var(--divider-color);
        margin: 0 0 10px;
      }
      .tab {
        border: none;
        border-bottom: 2px solid transparent;
        border-radius: 0;
        color: var(--secondary-text-color);
        font-weight: 500;
        text-transform: uppercase;
        padding: 10px 18px;
      }
      .tab.on {
        color: var(--primary-color);
        border-bottom-color: var(--primary-color);
      }
      .filters {
        margin-bottom: 8px;
      }
      .filter {
        flex: 1;
        min-width: 160px;
        font: inherit;
        padding: 6px 10px;
        border-radius: 6px;
        border: 1px solid var(--divider-color);
        background: var(--card-background-color);
        color: var(--primary-text-color);
      }
      .status {
        color: var(--secondary-text-color);
        font-size: 13px;
        margin: 4px 0 6px;
      }
      .head {
        font-family: var(--code-font-family, monospace);
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      .listwrap {
        position: relative;
      }
      .jump {
        position: absolute;
        left: 50%;
        transform: translateX(-50%);
        z-index: 2;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
      }
      .jump.top {
        top: 10px;
      }
      .jump.bottom {
        bottom: 10px;
      }
      .list {
        height: 60vh;
        min-height: 240px;
        overflow: auto;
        padding: 8px;
        border-radius: 8px;
        border: 1px solid var(--divider-color);
        background: var(--primary-background-color);
        font-family: var(--code-font-family, monospace);
        font-size: 12px;
        line-height: 1.35;
      }
      .line {
        white-space: pre;
      }
      .line.tx {
        color: var(--secondary-text-color);
      }
      .line.calc {
        color: var(--primary-color);
      }
      .line.warning {
        color: var(--error-color);
      }
      .line.more {
        color: var(--primary-color);
        cursor: pointer;
        text-align: center;
        padding: 4px;
      }
      .line.end {
        color: var(--secondary-text-color);
        text-align: center;
        padding: 4px;
      }
      .empty {
        color: var(--secondary-text-color);
      }
    `];
	}
};
k([E({ attribute: !1 })], J.prototype, "hass", void 0), k([E({ type: Boolean })], J.prototype, "narrow", void 0), k([D()], J.prototype, "buses", void 0), k([D()], J.prototype, "dev", void 0), k([D()], J.prototype, "frontend", void 0), k([D()], J.prototype, "notLoaded", void 0), k([D()], J.prototype, "store", void 0), k([D()], J.prototype, "storeError", void 0), k([D()], J.prototype, "show", void 0), k([D()], J.prototype, "newestFirst", void 0), k([D()], J.prototype, "calc", void 0), k([D()], J.prototype, "tab", void 0), k([D()], J.prototype, "filter", void 0), k([D()], J.prototype, "span", void 0), k([D()], J.prototype, "end", void 0), k([D()], J.prototype, "heldByScroll", void 0), k([D()], J.prototype, "heldLines", void 0), k([D()], J.prototype, "lines", void 0), k([D()], J.prototype, "moreOlder", void 0), k([D()], J.prototype, "loadingLines", void 0), k([D()], J.prototype, "importing", void 0), k([D()], J.prototype, "notice", void 0), k([D()], J.prototype, "copied", void 0), k([Ue(".list")], J.prototype, "list", void 0), k([Ue(".import-file")], J.prototype, "importFile", void 0);
// src/defrost.ts
var Cr = [
	"today",
	"month",
	"days_30",
	"season",
	"total"
];
function wr(e) {
	if (e === null) return "–";
	let t = Math.round(e);
	return t < 3600 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")} min` : `${Math.floor(t / 3600)} h ${Math.round(t % 3600 / 60)} min`;
}
function Tr(e, t) {
	return e === null ? "–" : `${new Intl.NumberFormat(t, {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1
	}).format(e)} °C`;
}
var Er = 600, Dr = 160, Or = class extends T {
	constructor(...e) {
		super(...e), this.unavailable = !1;
	}
	get language() {
		return A(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return j(this.language, `defrost.${e}`);
	}
	connectedCallback() {
		super.connectedCallback(), this.subscribe();
	}
	disconnectedCallback() {
		super.disconnectedCallback(), this.unsubscribe?.then((e) => e?.()), this.unsubscribe = void 0;
	}
	willUpdate() {
		this.subscribe();
	}
	subscribe() {
		!this.unsubscribe && this.hass && this.isConnected && (this.unsubscribe = this.hass.connection.subscribeMessage((e) => {
			this.data = e, this.unavailable = !1;
		}, { type: `${B}/defrosts/subscribe` }).catch(() => {
			this.unavailable = !0;
		}));
	}
	date(e, t) {
		return new Date(e).toLocaleString(this.language, t);
	}
	renderPeriods(e) {
		let t = this.date(`${e.season_start}T12:00:00`, {
			day: "2-digit",
			month: "2-digit",
			year: "numeric"
		});
		return b`<h3>${this.t("title_periods")}</h3>
      <table class="periods">
        <thead>
          <tr>
            <th>${this.t("col_period")}</th>
            <th class="number">${this.t("col_count")}</th>
            <th class="number">${this.t("col_time")}</th>
            <th class="number">${this.t("col_average")}</th>
          </tr>
        </thead>
        <tbody>
          ${Cr.map((n) => {
			let { count: r, seconds: i } = e.periods[n];
			return b`<tr class="period-${n}">
              <td>
                ${this.t(`period_${n}`).replace("{start}", t)}
              </td>
              <td class="number">${r.toLocaleString(this.language)}</td>
              <td class="number">${wr(i)}</td>
              <td class="number">
                ${r > 0 ? wr(i / r) : "–"}
              </td>
            </tr>`;
		})}
        </tbody>
      </table>`;
	}
	renderDays(e) {
		let t = e.days, n = Math.max(1, ...t.map((e) => e.count)), r = Er / Math.max(1, t.length);
		return b`<h3>${this.t("title_days")}</h3>
      <svg
        class="days"
        viewBox="0 0 ${Er} ${Dr}"
        role="img"
        aria-label=${this.t("title_days")}
      >
        <line
          x1="0"
          x2=${Er}
          y1=${142}
          y2=${142}
          class="axis"
        ></line>
        ${t.map((e, i) => {
			let a = e.count / n * 128, o = i * r + r * .15, s = 142 - a, c = /* @__PURE__ */ new Date(`${e.date}T12:00:00`);
			return Ee`<g class="day">
            <title>${c.toLocaleDateString(this.language, {
				day: "2-digit",
				month: "2-digit"
			})}: ${e.count} · ${wr(e.seconds)}</title>
            <rect x=${o} y=${s} width=${r * .7} height=${a} class="bar"></rect>
            ${e.count > 0 ? Ee`<text x=${o + r * .35} y=${s - 3} class="count">${e.count}</text>` : S}
            ${i % 5 == t.length % 5 || i === t.length - 1 ? Ee`<text x=${o + r * .35} y=${156} class="date">${c.getDate()}.</text>` : S}
          </g>`;
		})}
      </svg>`;
	}
	renderEvents(e) {
		let t = (e) => e === null ? "–" : this.t(e ? "yes" : "no");
		return b`<h3>${this.t("title_events")}</h3>
      ${e.events.length === 0 ? b`<p class="note empty">${this.t("empty")}</p>` : b`<table class="events">
              <thead>
                <tr>
                  <th>${this.t("col_start")}</th>
                  <th class="number">${this.t("col_duration")}</th>
                  <th class="number">${this.t("col_outdoor")}</th>
                  <th class="number">${this.t("col_return")}</th>
                  <th>${this.t("col_optimized")}</th>
                </tr>
              </thead>
              <tbody>
                ${e.events.map((e) => b`<tr>
                      <td>
                        ${this.date(e.start, {
			day: "2-digit",
			month: "2-digit",
			hour: "2-digit",
			minute: "2-digit"
		})}
                      </td>
                      <td class="number">${wr(e.seconds)}</td>
                      <td class="number">
                        ${Tr(e.outdoor, this.language)}
                      </td>
                      <td class="number">
                        ${Tr(e.return_temperature, this.language)}
                      </td>
                      <td>${t(e.optimized)}</td>
                    </tr>`)}
              </tbody>
            </table>`}`;
	}
	render() {
		if (this.unavailable) return b`<p class="note unavailable">${this.t("unavailable")}</p>`;
		let e = this.data;
		return e ? b`
      ${e.running ? b`<p class="running">
              ${this.t("running").replace("{time}", this.date(e.running, {
			hour: "2-digit",
			minute: "2-digit"
		}))}
            </p>` : S}
      <div class="card">${this.renderPeriods(e)}</div>
      <div class="card">${this.renderDays(e)}</div>
      <div class="card">${this.renderEvents(e)}</div>
    ` : S;
	}
	static {
		this.styles = o`
    :host {
      display: block;
      max-width: 960px;
      margin: 0 auto;
      color: var(--primary-text-color);
    }
    .card {
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 12px;
      padding: 12px 16px;
      margin-bottom: 16px;
    }
    h3 {
      margin: 0 0 8px;
      font-size: 16px;
      font-weight: 500;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      text-align: left;
      padding: 6px 8px;
      border-bottom: 1px solid var(--divider-color);
    }
    th {
      color: var(--secondary-text-color);
      font-weight: 500;
    }
    tr:last-child td {
      border-bottom: none;
    }
    .number {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .note {
      color: var(--secondary-text-color);
    }
    .running {
      color: var(--primary-color);
      font-weight: 500;
    }
    .days {
      display: block;
      width: 100%;
      height: auto;
    }
    .axis {
      stroke: var(--divider-color);
    }
    .bar {
      fill: var(--primary-color);
      opacity: 0.8;
    }
    .count,
    .date {
      font-size: 11px;
      text-anchor: middle;
      fill: var(--secondary-text-color);
    }
  `;
	}
};
k([E({ attribute: !1 })], Or.prototype, "hass", void 0), k([D()], Or.prototype, "data", void 0), k([D()], Or.prototype, "unavailable", void 0);
// src/recordings.ts
var kr = [
	1,
	10,
	30,
	60,
	120,
	300,
	720,
	1440
], Ar = [
	"hot_water",
	"heating",
	"defrost"
];
function jr(e) {
	return e < 60 ? `${e} min` : `${e / 60} h`;
}
function Mr(e) {
	let t = Math.floor(e / 60), n = e % 60;
	return t === 0 ? `${n} min` : n === 0 ? `${t} h` : `${t} h ${n} min`;
}
var Nr = "daikin_heat_pump_control.recordings";
function Pr(e = localStorage) {
	let t = {};
	try {
		let n = JSON.parse(e.getItem("daikin_heat_pump_control.recordings") ?? "{}");
		n && typeof n == "object" && (t = n);
	} catch {}
	let n = Array.isArray(t.goals) ? Ar.filter((e) => t.goals.includes(e)) : [...Ar];
	return {
		open: t.open === !0,
		minutes: kr.includes(t.minutes) ? t.minutes : 1440,
		goals: n
	};
}
function Fr(e) {
	try {
		localStorage.setItem(Nr, JSON.stringify(e));
	} catch {}
}
var Ir = (e) => String(e).padStart(2, "0");
function Lr(e, t) {
	let n = new Date(e);
	return n.toLocaleDateString(t, {
		day: "2-digit",
		month: "2-digit",
		year: "numeric"
	}) + " " + n.toLocaleTimeString(t, {
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit"
	});
}
function Rr(e) {
	let t = Math.max(0, Math.floor(e / 1e3));
	return `${Ir(Math.floor(t / 3600))}:${Ir(Math.floor(t / 60) % 60)}:${Ir(t % 60)}`;
}
function zr(e) {
	return e === null ? "–" : e < 1048576 ? `${(e / 1024).toFixed(0)} kB` : e < 0x40000000 ? `${(e / 1024 / 1024).toFixed(1)} MB` : `${(e / 1024 / 1024 / 1024).toFixed(1)} GB`;
}
var Y = class extends T {
	constructor(...e) {
		super(...e), this.open = Pr().open, this.minutes = Pr().minutes, this.goals = Pr().goals, this.now = Date.now();
	}
	get language() {
		return A(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return j(this.language, `debugger.recording_${e}`);
	}
	connectedCallback() {
		super.connectedCallback(), this.subscribe(), this.timer = setInterval(() => {
			this.recordings?.active && (this.now = Date.now());
		}, 1e3);
	}
	disconnectedCallback() {
		super.disconnectedCallback(), clearInterval(this.timer), this.unsubscribe?.then((e) => e?.()), this.unsubscribe = void 0;
	}
	willUpdate(e) {
		e.has("hass") && this.subscribe();
	}
	subscribe() {
		!this.unsubscribe && this.hass && this.isConnected && (this.unsubscribe = this.hass.connection.subscribeMessage((e) => {
			let t = !!this.recordings?.active && !e.active;
			this.recordings = e, this.now = Date.now(), t && this.dispatchEvent(new CustomEvent("recording-finished"));
		}, { type: `${B}/debug/recordings/subscribe` }).catch(() => void 0));
	}
	saveSection() {
		Fr({
			open: this.open,
			minutes: this.minutes,
			goals: this.goals
		});
	}
	toggleOpen() {
		this.open = !this.open, this.saveSection();
	}
	async call(e) {
		if (this.hass) {
			this.error = void 0;
			try {
				await this.hass.callWS({ ...e });
			} catch (e) {
				let t = e.code ?? "failed";
				this.error = this.t(`error_${t}`);
			}
		}
	}
	async start() {
		await this.call({
			type: `${B}/debug/recording/start`,
			minutes: this.minutes,
			goals: this.goals
		});
	}
	async stop() {
		await this.call({ type: `${B}/debug/recording/stop` });
	}
	master(e) {
		return e === void 0 ? "–" : j(this.language, e ? "debugger.yes" : "debugger.no");
	}
	async download(e) {
		if (this.hass) {
			this.error = void 0;
			try {
				let t = await this.hass.callWS({
					type: "auth/sign_path",
					path: `/api/${B}/recordings/${e.id}`
				}), n = document.createElement("a");
				n.href = t.path, n.download = `daikin-recording-${e.id}.json.gz`, n.click();
			} catch {
				this.error = this.t("error_failed");
			}
		}
	}
	async load(e) {
		if (this.hass) {
			this.error = void 0;
			try {
				await this.hass.callWS({
					type: `${B}/debug/store/load`,
					recording_id: e.id
				});
			} catch {
				this.error = this.t("load_error");
			}
		}
	}
	async delete(e) {
		window.confirm(this.t("delete_confirm").replace("{start}", this.time(e.started))) && await this.call({
			type: `${B}/debug/recording/delete`,
			recording_id: e.id
		});
	}
	time(e) {
		return Lr(e, this.language);
	}
	get elapsed() {
		let e = this.recordings?.active;
		return e ? Rr(this.now - Date.parse(e.started)) : "";
	}
	renderActive(e) {
		return b`<tr class="active">
      <td>${this.time(e.started)}</td>
      <td>${this.elapsed}</td>
      <td>${e.lines.toLocaleString(this.language)}</td>
      <td>–</td>
      <td class="state">
        ${this.t("running").replace("{end}", this.time(e.ends))}
        ${e.survey ? b`<br />${this.t("survey").replace("{progress}", String(e.survey.progress)).replace("{total}", String(e.survey.total))}` : S}
        ${e.extra?.registers.length ? b`<br />${this.t("extra").replace("{count}", String(e.extra.registers.length))}` : S}
      </td>
      <td class="contents">
        ${e.goals ? this.renderGoals(e.goals) : this.contents(e.contents)}
      </td>
      <td class="master">${this.master(e.master)}</td>
      <td class="actions">
        <button type="button" class="stop" @click=${this.stop}>
          ${this.t("stop")}
        </button>
      </td>
    </tr>`;
	}
	renderGoals(e) {
		let t = (e) => e === "done" ? "✔" : e === "not_needed" ? "–" : e === "running" ? "●" : "◻", n = (e, n) => b`<li class="goal ${e}">${t(e)} ${n}</li>`, r = e.heating === "done" ? this.t("goal_heating") : this.t("goal_heating_progress").replace("{minutes}", String(e.heating_minutes ?? 0));
		return b`<ul class="goals">
      ${e.hot_water ? n(e.hot_water, this.t("goal_hot_water")) : S}
      ${e.heating ? n(e.heating, r) : S}
      ${e.defrost ? n(e.defrost, e.defrost === "not_needed" ? this.t("goal_defrost_not_needed") : this.t("goal_defrost")) : S}
      ${e.complete ? b`<li class="goal done">${this.t("goal_complete")}</li>` : S}
    </ul>`;
	}
	contents(e) {
		if (!e) return "–";
		let t = (e, t, n) => this.t(e).replace("{count}", String(t)).replace("{duration}", Mr(n));
		return [
			t("contents_heating", 0, e.heating_minutes),
			t("contents_hot_water", e.hot_water, e.hot_water_minutes),
			t("contents_defrost", e.defrost, e.defrost_minutes)
		].join(" · ");
	}
	reason(e) {
		let t = e.reason ?? "done", n = (e.goals_wanted?.length ?? 0) > 0 || e.until_complete === !0;
		return this.t(t === "done" && n && e.goals?.complete !== !0 ? "reason_done_incomplete" : `reason_${t}`);
	}
	renderList() {
		let e = this.recordings, t = e?.recordings ?? [], n = e?.active;
		return b`<div class="list-title">
        ${this.t("list").replace("{count}", String(t.length + +!!n))}
      </div>
      ${t.length === 0 && !n ? b`<p class="empty">${this.t("empty")}</p>` : b`<table>
              <thead>
                <tr>
                  <th>${this.t("col_start")}</th>
                  <th>${this.t("col_duration")}</th>
                  <th>${this.t("col_lines")}</th>
                  <th>${this.t("col_size")}</th>
                  <th>${this.t("col_end")}</th>
                  <th>${this.t("col_contents")}</th>
                  <th title=${this.t("not_master")}>${this.t("col_master")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${n ? this.renderActive(n) : S}
                ${t.map((e) => b`<tr class=${e.id === this.loaded ? "loaded" : ""}>
                      <td>${this.time(e.started)}</td>
                      <td>
                        ${e.ended ? Rr(Date.parse(e.ended) - Date.parse(e.started)) : "–"}
                      </td>
                      <td>${e.lines.toLocaleString(this.language)}</td>
                      <td>${zr(e.size)}</td>
                      <td>${this.reason(e)}</td>
                      <td class="contents">${this.contents(e.contents)}</td>
                      <td class="master">${this.master(e.master)}</td>
                      <td class="actions">
                        <button
                          type="button"
                          class="load"
                          title=${this.t("load_title")}
                          ?disabled=${e.id === this.loaded}
                          @click=${() => this.load(e)}
                        >
                          ${e.id === this.loaded ? this.t("loaded") : this.t("load")}
                        </button>
                        <button
                          type="button"
                          class="download"
                          @click=${() => this.download(e)}
                        >
                          ${this.t("download")}
                        </button>
                        <button
                          type="button"
                          class="delete"
                          @click=${() => this.delete(e)}
                        >
                          ${this.t("delete")}
                        </button>
                      </td>
                    </tr>`)}
              </tbody>
            </table>`}`;
	}
	get diskFull() {
		let e = this.recordings?.disk;
		return !!e && e.free < e.min_free;
	}
	renderDisk() {
		let e = this.recordings?.disk;
		return e ? b`<p class="disk">
        ${this.t("disk").replace("{free}", zr(e.free)).replace("{total}", zr(e.total)).replace("{recordings}", zr(e.recordings))}
      </p>
      ${this.diskFull ? b`<p class="warning disk-full">
              ${this.t("disk_full").replace("{min}", zr(e.min_free))}
            </p>` : S}` : S;
	}
	render() {
		let e = this.recordings?.active;
		return b`
      <button
        type="button"
        class="section ${e ? "running" : ""}"
        @click=${this.toggleOpen}
      >
        ${this.open ? "▾" : "▸"} ${this.t("title")}
        ${e ? b` · ● ${this.elapsed}` : S}
      </button>
      ${this.open ? b`<fieldset>
              <legend>${this.t("title")}</legend>
              <div class="row">
                <label>
                  ${this.t("duration")}
                  <select
                    class="minutes"
                    ?disabled=${!!e}
                    @change=${(e) => {
			let t = e.target.value;
			this.minutes = Number(t), this.saveSection();
		}}
                  >
                    ${kr.map((e) => b`<option
                          value=${e}
                          ?selected=${e === this.minutes}
                        >
                          ${jr(e)}
                        </option>`)}
                  </select>
                </label>
                <span class="goal-choice">
                  ${this.t("goals")}
                  ${Ar.map((t) => b`<label>
                        <input
                          type="checkbox"
                          class="goal-${t}"
                          ?disabled=${!!e}
                          .checked=${this.goals.includes(t)}
                          @change=${(e) => {
			let n = e.target.checked;
			this.goals = Ar.filter((e) => e === t ? n : this.goals.includes(e)), this.saveSection();
		}}
                        />
                        ${this.t(`goal_${t}`)}
                      </label>`)}
                </span>
                <button
                  type="button"
                  class="start"
                  ?disabled=${!!e || this.diskFull}
                  @click=${this.start}
                >
                  ${this.t("start")}
                </button>
              </div>
              ${this.error ? b`<p class="warning error">${this.error}</p>` : S}
              ${this.renderDisk()} ${this.renderList()}
            </fieldset>` : S}
    `;
	}
	static {
		this.styles = o`
    :host {
      display: block;
      padding: 0 16px 8px;
    }
    button {
      font: inherit;
      padding: 6px 14px;
      border-radius: 18px;
      border: 1px solid var(--divider-color);
      background: none;
      color: var(--primary-color);
      cursor: pointer;
    }
    button.section.running,
    tr.active td.state {
      color: var(--error-color);
    }
    button:disabled {
      color: var(--disabled-text-color, #9e9e9e);
      border-color: var(--disabled-text-color, #9e9e9e);
      opacity: 0.6;
      cursor: default;
    }
    button.stop {
      border-color: var(--error-color);
      color: var(--error-color);
    }
    fieldset {
      margin: 8px 0 0;
      padding: 8px 12px 12px;
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      background: var(--card-background-color);
    }
    legend {
      padding: 0 4px;
      color: var(--secondary-text-color);
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
    }
    .goal-choice {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
    }
    label {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    p {
      margin: 8px 0 0;
    }
    .empty,
    .list-title,
    .disk {
      color: var(--secondary-text-color);
      font-size: 13px;
    }
    .disk {
      margin: 12px 0 0;
    }
    .disk-full {
      margin: 4px 0 0;
      font-size: 13px;
    }
    .list-title {
      margin-top: 12px;
    }
    .warning {
      color: var(--error-color);
    }
    table {
      width: 100%;
      margin-top: 4px;
      border-collapse: collapse;
      font-size: 13px;
    }
    th,
    td {
      padding: 4px 8px 4px 0;
      text-align: left;
      border-bottom: 1px solid var(--divider-color);
      white-space: nowrap;
    }
    ul.goals {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      font-size: 13px;
    }
    .goal.done {
      color: var(--success-color, #2e7d32);
    }
    .goal.running {
      color: var(--warning-color, #e08000);
    }
    .goal.not_needed,
    .goal.open {
      color: var(--secondary-text-color);
    }
    td.actions {
      display: flex;
      gap: 8px;
    }
    tr.loaded td {
      background: rgba(3, 169, 244, 0.08);
    }
  `;
	}
};
k([E({ attribute: !1 })], Y.prototype, "hass", void 0), k([E({ attribute: !1 })], Y.prototype, "loaded", void 0), k([D()], Y.prototype, "open", void 0), k([D()], Y.prototype, "minutes", void 0), k([D()], Y.prototype, "goals", void 0), k([D()], Y.prototype, "recordings", void 0), k([D()], Y.prototype, "now", void 0), k([D()], Y.prototype, "error", void 0);
// src/panel.ts
var Br = "M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z", Vr = "daikin-heat-pump-panel-tab", Hr = [
	"schema",
	"programs",
	"defrost"
];
function Ur() {
	let e = localStorage.getItem(Vr);
	return Hr.find((t) => t === e) ?? "schema";
}
var X = class extends T {
	constructor(...e) {
		super(...e), this.narrow = !1, this.appearance = {}, this.saveError = !1, this.tab = Ur(), this.loaded = !1;
	}
	get language() {
		return A(this.hass?.locale?.language ?? this.hass?.language);
	}
	willUpdate(e) {
		e.has("hass") && this.hass && !this.loaded && (this.loaded = !0, this.loadAppearance());
	}
	async loadAppearance() {
		if (this.hass) try {
			let e = await this.hass.callWS({ type: `${B}/panel_config` });
			this.appearance = e.config;
		} catch {}
	}
	render() {
		let e = (e) => j(this.language, e);
		return b`
      <div class="toolbar">
        <ha-menu-button
          .hass=${this.hass}
          .narrow=${this.narrow}
        ></ha-menu-button>
        <div class="title">${this.narrow ? "" : e("panel.title")}</div>
        <div class="tabs" role="tablist">
          ${Hr.map((t) => b`<button
                type="button"
                role="tab"
                class="tab ${this.tab === t ? "on" : ""}"
                aria-selected=${this.tab === t}
                @click=${() => this.choose(t)}
              >
                ${e(`panel.tab_${t}`)}
              </button>`)}
        </div>
        ${this.hass?.user?.is_admin && this.tab === "schema" ? b`<ha-icon-button
                .path=${Br}
                .label=${e("panel.settings")}
                @click=${this.openSettings}
              ></ha-icon-button>` : ""}
      </div>
      <div class="content ${this.tab}">
        ${this.tab === "programs" ? b`<daikin-time-programs
                .hass=${this.hass}
              ></daikin-time-programs>` : this.tab === "defrost" ? b`<daikin-defrost .hass=${this.hass}></daikin-defrost>` : b`<daikin-heat-pump-view
                  fit
                  .hass=${this.hass}
                  .appearance=${this.draft ?? this.appearance}
                ></daikin-heat-pump-view>`}
      </div>
      <dialog @close=${this.closed}>
        <h2>${e("panel.settings")}</h2>
        <p class="note">${e("panel.all_users")}</p>
        ${this.draft === void 0 ? "" : b`<daikin-heat-pump-card-editor
                .hass=${this.hass}
                .config=${this.draft}
                @config-changed=${this.draftChanged}
              ></daikin-heat-pump-card-editor>`}
        ${this.saveError ? b`<p class="error">${e("panel.save_error")}</p>` : ""}
        <div class="buttons">
          <button type="button" @click=${this.cancel}>
            ${e("panel.cancel")}
          </button>
          <button type="button" class="primary" @click=${this.save}>
            ${e("panel.save")}
          </button>
        </div>
      </dialog>
    `;
	}
	choose(e) {
		this.tab = e, localStorage.setItem(Vr, e);
	}
	async openSettings() {
		this.draft = { ...this.appearance }, this.saveError = !1, await this.updateComplete, this.dialog?.showModal();
	}
	draftChanged(e) {
		this.draft = e.detail.config;
	}
	cancel() {
		this.dialog?.close();
	}
	closed() {
		this.draft = void 0;
	}
	async save() {
		if (this.hass) try {
			let e = await this.hass.callWS({
				type: `${B}/panel_config/set`,
				config: this.draft ?? {}
			});
			this.appearance = e.config, this.dialog?.close();
		} catch {
			this.saveError = !0;
		}
	}
	static {
		this.styles = o`
    :host {
      display: block;
      min-height: 100dvh;
      background: var(--primary-background-color);
      color: var(--primary-text-color);
      /* edges of the screen the app draws under (status bar, navigation bar) */
      --daikin-safe-area: calc(
        var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) +
          var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))
      );
      --daikin-view-height: calc(
        100dvh - var(--header-height, 56px) - 32px - var(--daikin-safe-area)
      );
    }
    .toolbar {
      display: flex;
      align-items: center;
      height: var(--header-height, 56px);
      padding: 0 12px;
      box-sizing: border-box;
      background: var(--app-header-background-color, var(--primary-color));
      color: var(--app-header-text-color, var(--text-primary-color));
      border-bottom: var(--app-header-border-bottom, none);
    }
    .title {
      flex: 1;
      margin-left: 12px;
      font-size: 20px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .tabs {
      display: flex;
      gap: 4px;
      margin-right: 4px;
    }
    .tab {
      font: inherit;
      font-size: 14px;
      color: inherit;
      background: none;
      border: none;
      border-bottom: 2px solid transparent;
      border-radius: 0;
      padding: 6px 8px;
      cursor: pointer;
      opacity: 0.8;
    }
    .tab.on {
      border-bottom-color: currentColor;
      opacity: 1;
    }
    .content {
      padding: 16px;
    }
    dialog {
      width: min(560px, calc(100vw - 32px));
      max-height: calc(100dvh - 64px);
      border: none;
      border-radius: var(--ha-dialog-border-radius, 24px);
      background: var(--card-background-color, var(--primary-background-color));
      color: var(--primary-text-color);
      padding: 24px;
    }
    dialog::backdrop {
      background: rgba(0, 0, 0, 0.4);
    }
    h2 {
      margin: 0 0 8px;
      font-size: 22px;
      font-weight: 400;
    }
    .note {
      margin: 0 0 16px;
      color: var(--secondary-text-color);
    }
    .error {
      color: var(--error-color);
    }
    .buttons {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    button {
      font: inherit;
      padding: 8px 16px;
      border-radius: 18px;
      border: 1px solid var(--divider-color);
      background: none;
      color: var(--primary-color);
      cursor: pointer;
    }
    button.primary {
      background: var(--primary-color);
      color: var(--text-primary-color);
      border-color: var(--primary-color);
    }
    /* Portrait: the schematic takes the whole visible height below the
       toolbar (see the view). */
    @media (orientation: portrait) {
      :host {
        --daikin-view-height: calc(
          100dvh - var(--header-height, 56px) - var(--daikin-safe-area)
        );
      }
      .content.schema {
        padding: 0;
      }
    }
  `;
	}
};
k([E({ attribute: !1 })], X.prototype, "hass", void 0), k([E({ type: Boolean })], X.prototype, "narrow", void 0), k([D()], X.prototype, "appearance", void 0), k([D()], X.prototype, "draft", void 0), k([D()], X.prototype, "saveError", void 0), k([D()], X.prototype, "tab", void 0), k([Ue("dialog")], X.prototype, "dialog", void 0);
// src/time-programs.ts
var Wr = [
	"heating_1",
	"heating_2",
	"hot_water_1",
	"hot_water_2",
	"circulation"
], Gr = [
	"monday",
	"tuesday",
	"wednesday",
	"thursday",
	"friday",
	"saturday",
	"sunday"
], Kr = [
	"mon_fri",
	"sat_sun",
	"mon_sun"
], qr = "daikin-heat-pump-time-program", Jr = 12, Yr = 5;
function Z(e) {
	let t = Math.floor(e / 4), n = e % 4 * 15;
	return `${String(t).padStart(2, "0")}:${String(n).padStart(2, "0")}`;
}
function Xr(e) {
	let t = Math.floor(e / 60);
	return `${String(t).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}`;
}
var Zr = Array.from({ length: 97 }, (e, t) => Z(t));
function Qr(e) {
	let t = /T(\d{2}):(\d{2})/.exec(e), n = ((/* @__PURE__ */ new Date(e.slice(0, 10) + "T00:00:00Z")).getUTCDay() + 6) % 7;
	return {
		minute: t ? Number(t[1]) * 60 + Number(t[2]) : 0,
		day: n
	};
}
var Q = class extends T {
	constructor(...e) {
		super(...e), this.selected = localStorage.getItem("daikin-heat-pump-time-program") ?? "", this.receivedAt = Date.now(), this.tick = 0, this.subscription = new en(() => this.hass?.connection.subscribeMessage((e) => {
			this.programs = e, this.receivedAt = Date.now();
		}, {
			type: `${B}/time_programs/subscribe`,
			program: this.program ?? null
		}), () => this.hass && this.isConnected ? this.program ?? "" : void 0);
	}
	get language() {
		return A(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return j(this.language, `programs.${e}`);
	}
	connectedCallback() {
		super.connectedCallback(), this.subscription.update(), this.timer = setInterval(() => this.tick += 1, 3e4);
	}
	disconnectedCallback() {
		super.disconnectedCallback(), clearInterval(this.timer), this.subscription.stop();
	}
	willUpdate() {
		this.subscription.update();
	}
	get shown() {
		let e = this.programs?.programs ?? {};
		return Wr.filter((t) => e[t]?.present !== !1);
	}
	get program() {
		let e = this.shown;
		return e.includes(this.selected) ? this.selected : e[0];
	}
	get now() {
		if (!this.programs) return;
		let e = Qr(this.programs.now), t = Math.floor((Date.now() - this.receivedAt) / 6e4), n = e.minute + t;
		return {
			minute: n % 1440,
			day: (e.day + Math.floor(n / 1440)) % 7
		};
	}
	choose(e) {
		this.selected = e, localStorage.setItem(qr, e);
	}
	render() {
		let e = this.programs;
		if (!e) return b`<p class="note">${this.t("loading")}</p>`;
		let t = this.shown;
		if (t.length === 0) return b`<p class="note">${this.t("none")}</p>`;
		let n = this.program ?? t[0] ?? "", r = e.programs[n]?.days ?? [], i = this.now, a = e.offset_minutes;
		return this.tick, b`
      <div class="chips" role="tablist">
        ${t.map((e) => b`<button
              type="button"
              role="tab"
              class="chip ${e === n ? "on" : ""}"
              aria-selected=${e === n}
              @click=${() => this.choose(e)}
            >
              ${this.t(e)}
            </button>`)}
      </div>
      ${!e.master || !e.available ? b`<p class="note warning">
              ${this.t(e.available ? "not_master" : "unavailable")}
            </p>` : S}
      ${a !== null && i && Math.abs(a) > Yr ? b`<p class="note clock">
              ${this.t("clock").replace("{time}", `${this.t(`short_${Gr[i.day] ?? "monday"}`)} ${Xr(i.minute)}`)}
            </p>` : S}
      <div class="week">
        <div class="scale">
          <span></span>
          <div class="hours">
            ${[
			0,
			6,
			12,
			18,
			24
		].map((e) => b`<span style="left:${e / 24 * 100}%">${e}</span>`)}
          </div>
        </div>
        ${Gr.map((e, t) => this.renderDay(e, t, r[t] ?? null, i))}
      </div>
      ${this.renderDialog(n)}
    `;
	}
	renderDay(e, t, n, r) {
		let i = r?.day === t, a = !!this.programs?.master && !!this.programs.available;
		return b`<button
      type="button"
      class="day ${i ? "today" : ""}"
      ?disabled=${!a || n === null}
      @click=${() => this.edit(t, n)}
    >
      <span class="name">${this.t(`short_${e}`)}</span>
      <span class="track">
        ${n === null ? b`<span class="reading">${this.t("reading")}</span>` : n.map((e) => e ? b`<span
                      class="bar"
                      style="left:${e[0] / 96 * 100}%;width:${(e[1] - e[0]) / 96 * 100}%"
                      title="${Z(e[0])}–${Z(e[1])}"
                      >${e[1] - e[0] >= Jr ? `${Z(e[0])}–${Z(e[1])}` : S}</span
                    >` : S)}
        ${i && r ? b`<span
                  class="now"
                  style="left:${r.minute / 1440 * 100}%"
                  title=${this.t("now")}
                ></span
                ><span
                  class="now-label ${r.minute > 1200 ? "left" : ""}"
                  style="left:${r.minute / 1440 * 100}%"
                  >${Xr(r.minute)}</span
                >` : S}
      </span>
    </button>`;
	}
	renderDialog(e) {
		let t = this.editing, n = t && Gr[t.day] || "monday";
		return b`<dialog @close=${() => this.editing = void 0}>
      ${t ? b`
              <h2>${this.t(e)} · ${this.t(n)}</h2>
              ${t.cycles.map((e, t) => b`<div class="cycle">
                    <span
                      >${this.t("cycle").replace("{n}", String(t + 1))}</span
                    >
                    ${this.timeSelect(e.start, (e) => this.setTime(t, "start", e))}
                    <span>–</span>
                    ${this.timeSelect(e.end, (e) => this.setTime(t, "end", e))}
                  </div>`)}
              <label class="apply">
                ${this.t("apply_to")}
                <select
                  class="days"
                  @change=${(e) => {
			this.editing &&= {
				...this.editing,
				days: e.target.value
			};
		}}
                >
                  ${[n, ...Kr].map((e) => b`<option
                        value=${e}
                        ?selected=${e === t.days}
                      >
                        ${this.t(e)}
                      </option>`)}
                </select>
              </label>
              <p class="note">${this.t("writes")}</p>
              ${t.error ? b`<p class="error">${t.error}</p>` : S}
              <div class="buttons">
                <button type="button" @click=${() => this.dialog?.close()}>
                  ${this.t("cancel")}
                </button>
                <button
                  type="button"
                  class="primary"
                  ?disabled=${t.saving}
                  @click=${() => void this.save(e)}
                >
                  ${this.t("save")}
                </button>
              </div>
            ` : S}
    </dialog>`;
	}
	timeSelect(e, t) {
		return b`<select
      class="time"
      @change=${(e) => t(e.target.value)}
    >
      <option value="" ?selected=${e === ""}>--:--</option>
      ${Zr.map((t) => b`<option value=${t} ?selected=${t === e}>
            ${t}
          </option>`)}
    </select>`;
	}
	setTime(e, t, n) {
		if (!this.editing) return;
		let r = this.editing.cycles.map((r, i) => i === e ? {
			...r,
			[t]: n
		} : r);
		this.editing = {
			...this.editing,
			cycles: r,
			error: void 0
		};
	}
	async edit(e, t) {
		t && (this.editing = {
			day: e,
			days: Gr[e] ?? "monday",
			saving: !1,
			cycles: t.map((e) => ({
				start: e ? Z(e[0]) : "",
				end: e ? Z(e[1]) : ""
			}))
		}, await this.updateComplete, this.dialog?.showModal());
	}
	async save(e) {
		let t = this.editing;
		if (!t || !this.hass) return;
		let n = t.cycles.map((e) => e.start && e.end ? [e.start, e.end] : null);
		if (t.cycles.some((e) => !e.start != !e.end)) this.editing = {
			...t,
			error: this.t("incomplete")
		};
		else {
			this.editing = {
				...t,
				saving: !0,
				error: void 0
			};
			try {
				await this.hass.callWS({
					type: `${B}/time_programs/set`,
					program: e,
					days: t.days,
					cycles: n
				}), this.dialog?.close();
			} catch (e) {
				let t = await this.errorText(e);
				this.editing &&= {
					...this.editing,
					saving: !1,
					error: t
				};
			}
		}
	}
	async errorText(e) {
		let t = e, n = t?.translation_key;
		if (n && this.hass?.loadBackendTranslation && this.hass.localize) try {
			await this.hass.loadBackendTranslation("exceptions", B);
			let e = this.hass.localize(`component.${B}.exceptions.${n}.message`, t.translation_placeholders ?? {});
			if (e) return e;
		} catch {}
		return t?.message || this.t("error");
	}
	static {
		this.styles = o`
    :host {
      display: block;
      max-width: 960px;
      margin: 0 auto;
      color: var(--primary-text-color);
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }
    button {
      font: inherit;
      color: inherit;
    }
    .chip {
      padding: 6px 14px;
      border-radius: 18px;
      border: 1px solid var(--divider-color);
      background: none;
      cursor: pointer;
    }
    .chip.on {
      background: var(--primary-color);
      border-color: var(--primary-color);
      color: var(--text-primary-color);
    }
    .note {
      color: var(--secondary-text-color);
      margin: 0 0 12px;
    }
    .warning,
    .error {
      color: var(--error-color);
    }
    .week {
      display: grid;
      gap: 6px;
    }
    .scale,
    .day {
      display: grid;
      grid-template-columns: 3em 1fr;
      align-items: center;
      gap: 8px;
    }
    .hours {
      position: relative;
      height: 1.2em;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    .hours span {
      position: absolute;
      transform: translateX(-50%);
    }
    .hours span:first-child {
      transform: none;
    }
    .hours span:last-child {
      transform: translateX(-100%);
    }
    .day {
      padding: 0;
      border: none;
      background: none;
      text-align: left;
      cursor: pointer;
    }
    .day:disabled {
      cursor: default;
    }
    .name {
      font-weight: 500;
    }
    .today .name {
      color: var(--primary-color);
    }
    .track {
      position: relative;
      display: block;
      height: 32px;
      border-radius: 0;
      background: var(--secondary-background-color, rgba(127, 127, 127, 0.15));
      overflow: hidden;
    }
    .day:not(:disabled):hover .track {
      outline: 1px solid var(--primary-color);
    }
    .bar {
      position: absolute;
      top: 4px;
      bottom: 4px;
      background: var(--primary-color);
      color: var(--text-primary-color);
      font-size: 11px;
      line-height: 24px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      padding: 0 4px;
      box-sizing: border-box;
      /* adjacent cycles stay apart */
      border-left: 1px solid var(--secondary-background-color, #282828);
    }
    .now {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 2px;
      background: var(--error-color, #db4437);
    }
    .now-label {
      position: absolute;
      top: 0;
      margin-left: 3px;
      padding: 0 2px;
      font-size: 10px;
      line-height: 12px;
      color: var(--text-primary-color, #fff);
      background: var(--error-color, #db4437);
    }
    .now-label.left {
      transform: translateX(-100%);
      margin-left: -1px;
    }
    .reading {
      position: absolute;
      left: 8px;
      line-height: 32px;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    dialog {
      width: min(440px, calc(100vw - 32px));
      border: none;
      border-radius: var(--ha-dialog-border-radius, 24px);
      background: var(--card-background-color, var(--primary-background-color));
      color: var(--primary-text-color);
      padding: 24px;
    }
    dialog::backdrop {
      background: rgba(0, 0, 0, 0.4);
    }
    h2 {
      margin: 0 0 16px;
      font-size: 20px;
      font-weight: 400;
    }
    .cycle {
      display: grid;
      grid-template-columns: 5em auto auto auto;
      align-items: center;
      justify-content: start;
      gap: 8px;
      margin-bottom: 8px;
    }
    select {
      font: inherit;
      padding: 4px;
    }
    .apply {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 16px 0 8px;
    }
    .buttons {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    .buttons button {
      padding: 8px 16px;
      border-radius: 18px;
      border: 1px solid var(--divider-color);
      background: none;
      color: var(--primary-color);
      cursor: pointer;
    }
    .buttons button.primary {
      background: var(--primary-color);
      color: var(--text-primary-color);
      border-color: var(--primary-color);
    }
  `;
	}
};
k([E({ attribute: !1 })], Q.prototype, "hass", void 0), k([D()], Q.prototype, "programs", void 0), k([D()], Q.prototype, "selected", void 0), k([D()], Q.prototype, "editing", void 0), k([D()], Q.prototype, "receivedAt", void 0), k([D()], Q.prototype, "tick", void 0), k([Ue("dialog")], Q.prototype, "dialog", void 0);
// src/main.ts
var $ = (e, t) => {
	customElements.get(e) || customElements.define(e, t);
};
$("daikin-heat-pump-view", H), $($e, tt), $(et, ft), $("daikin-heat-pump-panel", X), $("daikin-time-programs", Q), $("daikin-defrost", Or), $("daikin-debugger-panel", J), $("daikin-debugger-recordings", Y), $("daikin-debugger-can-send", U), $("daikin-debugger-charts", q), $("daikin-register-area", W);
var $r = window;
if ($r.customCards ??= [], !$r.customCards.some((e) => e.type === "daikin-heat-pump-card")) {
	let e = A(document.documentElement.lang || navigator.language);
	$r.customCards.push({
		type: $e,
		name: j(e, "card.name"),
		description: j(e, "card.description"),
		preview: !0,
		documentationURL: "https://github.com/wrfz/daikin-heat-pump-control"
	});
}
