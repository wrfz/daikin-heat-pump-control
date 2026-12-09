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
})(e) : e, { is: l, defineProperty: u, getOwnPropertyDescriptor: d, getOwnPropertyNames: f, getOwnPropertySymbols: ee, getPrototypeOf: te } = Object, p = globalThis, m = p.trustedTypes, ne = m ? m.emptyScript : "", re = p.reactiveElementPolyfillSupport, h = (e, t) => e, ie = {
	toAttribute(e, t) {
		switch (t) {
			case Boolean:
				e = e ? ne : null;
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
var se = globalThis, ce = (e) => e, le = se.trustedTypes, ue = le ? le.createPolicy("lit-html", { createHTML: (e) => e }) : void 0, de = "$lit$", _ = `lit$${Math.random().toFixed(9).slice(2)}$`, fe = "?" + _, pe = `<${fe}>`, v = document, y = () => v.createComment(""), b = (e) => e === null || typeof e != "object" && typeof e != "function", me = Array.isArray, he = (e) => me(e) || typeof e?.[Symbol.iterator] == "function", ge = "[ 	\n\f\r]", _e = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, ve = /-->/g, ye = />/g, x = RegExp(`>|${ge}(?:([^\\s"'>=/]+)(${ge}*=${ge}*(?:[^ \t\n\f\r"'\`<>=]|("|')|))|$)`, "g"), be = /'/g, xe = /"/g, Se = /^(?:script|style|textarea|title)$/i, S = ((e) => (t, ...n) => ({
	_$litType$: e,
	strings: t,
	values: n
}))(1), C = Symbol.for("lit-noChange"), w = Symbol.for("lit-nothing"), Ce = /* @__PURE__ */ new WeakMap(), T = v.createTreeWalker(v, 129);
function we(e, t) {
	if (!me(e) || !e.hasOwnProperty("raw")) throw Error("invalid template strings array");
	return ue === void 0 ? t : ue.createHTML(t);
}
var Te = (e, t) => {
	let n = e.length - 1, r = [], i, a = t === 2 ? "<svg>" : t === 3 ? "<math>" : "", o = _e;
	for (let t = 0; t < n; t++) {
		let n = e[t], s, c, l = -1, u = 0;
		for (; u < n.length && (o.lastIndex = u, c = o.exec(n), c !== null);) u = o.lastIndex, o === _e ? c[1] === "!--" ? o = ve : c[1] === void 0 ? c[2] === void 0 ? c[3] !== void 0 && (o = x) : (Se.test(c[2]) && (i = RegExp("</" + c[2], "g")), o = x) : o = ye : o === x ? c[0] === ">" ? (o = i ?? _e, l = -1) : c[1] === void 0 ? l = -2 : (l = o.lastIndex - c[2].length, s = c[1], o = c[3] === void 0 ? x : c[3] === "\"" ? xe : be) : o === xe || o === be ? o = x : o === ve || o === ye ? o = _e : (o = x, i = void 0);
		let d = o === x && e[t + 1].startsWith("/>") ? " " : "";
		a += o === _e ? n + pe : l >= 0 ? (r.push(s), n.slice(0, l) + de + n.slice(l) + _ + d) : n + _ + (l === -2 ? t : d);
	}
	return [we(e, a + (e[n] || "<?>") + (t === 2 ? "</svg>" : t === 3 ? "</math>" : "")), r];
}, Ee = class e {
	constructor({ strings: t, _$litType$: n }, r) {
		let i;
		this.parts = [];
		let a = 0, o = 0, s = t.length - 1, c = this.parts, [l, u] = Te(t, n);
		if (this.el = e.createElement(l, r), T.currentNode = this.el.content, n === 2 || n === 3) {
			let e = this.el.content.firstChild;
			e.replaceWith(...e.childNodes);
		}
		for (; (i = T.nextNode()) !== null && c.length < s;) {
			if (i.nodeType === 1) {
				if (i.hasAttributes()) for (let e of i.getAttributeNames()) if (e.endsWith(de)) {
					let t = u[o++], n = i.getAttribute(e).split(_), r = /([.?@])?(.*)/.exec(t);
					c.push({
						type: 1,
						index: a,
						name: r[2],
						strings: n,
						ctor: r[1] === "." ? Ae : r[1] === "?" ? je : r[1] === "@" ? Me : ke
					}), i.removeAttribute(e);
				} else e.startsWith(_) && (c.push({
					type: 6,
					index: a
				}), i.removeAttribute(e));
				if (Se.test(i.tagName)) {
					let e = i.textContent.split(_), t = e.length - 1;
					if (t > 0) {
						i.textContent = le ? le.emptyScript : "";
						for (let n = 0; n < t; n++) i.append(e[n], y()), T.nextNode(), c.push({
							type: 2,
							index: ++a
						});
						i.append(e[t], y());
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
function E(e, t, n = e, r) {
	if (t === C) return t;
	let i = r === void 0 ? n._$Cl : n._$Co?.[r], a = b(t) ? void 0 : t._$litDirective$;
	return i?.constructor !== a && (i?._$AO?.(!1), a === void 0 ? i = void 0 : (i = new a(e), i._$AT(e, n, r)), r === void 0 ? n._$Cl = i : (n._$Co ??= [])[r] = i), i !== void 0 && (t = E(e, i._$AS(e, t.values), i, r)), t;
}
var De = class {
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
		T.currentNode = r;
		let i = T.nextNode(), a = 0, o = 0, s = n[0];
		for (; s !== void 0;) {
			if (a === s.index) {
				let t;
				s.type === 2 ? t = new Oe(i, i.nextSibling, this, e) : s.type === 1 ? t = new s.ctor(i, s.name, s.strings, this, e) : s.type === 6 && (t = new Ne(i, this, e)), this._$AV.push(t), s = n[++o];
			}
			a !== s?.index && (i = T.nextNode(), a++);
		}
		return T.currentNode = v, r;
	}
	p(e) {
		let t = 0;
		for (let n of this._$AV) n !== void 0 && (n.strings === void 0 ? n._$AI(e[t]) : (n._$AI(e, n, t), t += n.strings.length - 2)), t++;
	}
}, Oe = class e {
	get _$AU() {
		return this._$AM?._$AU ?? this._$Cv;
	}
	constructor(e, t, n, r) {
		this.type = 2, this._$AH = w, this._$AN = void 0, this._$AA = e, this._$AB = t, this._$AM = n, this.options = r, this._$Cv = r?.isConnected ?? !0;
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
		e = E(this, e, t), b(e) ? e === w || e == null || e === "" ? (this._$AH !== w && this._$AR(), this._$AH = w) : e !== this._$AH && e !== C && this._(e) : e._$litType$ === void 0 ? e.nodeType === void 0 ? he(e) ? this.k(e) : this._(e) : this.T(e) : this.$(e);
	}
	O(e) {
		return this._$AA.parentNode.insertBefore(e, this._$AB);
	}
	T(e) {
		this._$AH !== e && (this._$AR(), this._$AH = this.O(e));
	}
	_(e) {
		this._$AH !== w && b(this._$AH) ? this._$AA.nextSibling.data = e : this.T(v.createTextNode(e)), this._$AH = e;
	}
	$(e) {
		let { values: t, _$litType$: n } = e, r = typeof n == "number" ? this._$AC(e) : (n.el === void 0 && (n.el = Ee.createElement(we(n.h, n.h[0]), this.options)), n);
		if (this._$AH?._$AD === r) this._$AH.p(t);
		else {
			let e = new De(r, this), n = e.u(this.options);
			e.p(t), this.T(n), this._$AH = e;
		}
	}
	_$AC(e) {
		let t = Ce.get(e.strings);
		return t === void 0 && Ce.set(e.strings, t = new Ee(e)), t;
	}
	k(t) {
		me(this._$AH) || (this._$AH = [], this._$AR());
		let n = this._$AH, r, i = 0;
		for (let a of t) i === n.length ? n.push(r = new e(this.O(y()), this.O(y()), this, this.options)) : r = n[i], r._$AI(a), i++;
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
}, ke = class {
	get tagName() {
		return this.element.tagName;
	}
	get _$AU() {
		return this._$AM._$AU;
	}
	constructor(e, t, n, r, i) {
		this.type = 1, this._$AH = w, this._$AN = void 0, this.element = e, this.name = t, this._$AM = r, this.options = i, n.length > 2 || n[0] !== "" || n[1] !== "" ? (this._$AH = Array(n.length - 1).fill(/* @__PURE__ */ new String()), this.strings = n) : this._$AH = w;
	}
	_$AI(e, t = this, n, r) {
		let i = this.strings, a = !1;
		if (i === void 0) e = E(this, e, t, 0), a = !b(e) || e !== this._$AH && e !== C, a && (this._$AH = e);
		else {
			let r = e, o, s;
			for (e = i[0], o = 0; o < i.length - 1; o++) s = E(this, r[n + o], t, o), s === C && (s = this._$AH[o]), a ||= !b(s) || s !== this._$AH[o], s === w ? e = w : e !== w && (e += (s ?? "") + i[o + 1]), this._$AH[o] = s;
		}
		a && !r && this.j(e);
	}
	j(e) {
		e === w ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, e ?? "");
	}
}, Ae = class extends ke {
	constructor() {
		super(...arguments), this.type = 3;
	}
	j(e) {
		this.element[this.name] = e === w ? void 0 : e;
	}
}, je = class extends ke {
	constructor() {
		super(...arguments), this.type = 4;
	}
	j(e) {
		this.element.toggleAttribute(this.name, !!e && e !== w);
	}
}, Me = class extends ke {
	constructor(e, t, n, r, i) {
		super(e, t, n, r, i), this.type = 5;
	}
	_$AI(e, t = this) {
		if ((e = E(this, e, t, 0) ?? w) === C) return;
		let n = this._$AH, r = e === w && n !== w || e.capture !== n.capture || e.once !== n.once || e.passive !== n.passive, i = e !== w && (n === w || r);
		r && this.element.removeEventListener(this.name, this, n), i && this.element.addEventListener(this.name, this, e), this._$AH = e;
	}
	handleEvent(e) {
		typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, e) : this._$AH.handleEvent(e);
	}
}, Ne = class {
	constructor(e, t, n) {
		this.element = e, this.type = 6, this._$AN = void 0, this._$AM = t, this.options = n;
	}
	get _$AU() {
		return this._$AM._$AU;
	}
	_$AI(e) {
		E(this, e);
	}
};
(0, se.litHtmlPolyfillSupport)?.(Ee, Oe), (se.litHtmlVersions ??= []).push("3.3.3");
var Pe = (e, t, n) => {
	let r = n?.renderBefore ?? t, i = r._$litPart$;
	if (i === void 0) {
		let e = n?.renderBefore ?? null;
		r._$litPart$ = i = new Oe(t.insertBefore(y(), e), e, void 0, n ?? {});
	}
	return i._$AI(e), i;
}, Fe = globalThis, D = class extends g {
	constructor() {
		super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
	}
	createRenderRoot() {
		let e = super.createRenderRoot();
		return this.renderOptions.renderBefore ??= e.firstChild, e;
	}
	update(e) {
		let t = this.render();
		this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(e), this._$Do = Pe(t, this.renderRoot, this.renderOptions);
	}
	connectedCallback() {
		super.connectedCallback(), this._$Do?.setConnected(!0);
	}
	disconnectedCallback() {
		super.disconnectedCallback(), this._$Do?.setConnected(!1);
	}
	render() {
		return C;
	}
};
D._$litElement$ = !0, D.finalized = !0, Fe.litElementHydrateSupport?.({ LitElement: D }), (0, Fe.litElementPolyfillSupport)?.({ LitElement: D }), (Fe.litElementVersions ??= []).push("4.2.2");
// node_modules/@lit/reactive-element/decorators/property.js
var Ie = {
	attribute: !0,
	type: String,
	converter: ie,
	reflect: !1,
	hasChanged: ae
}, Le = (e = Ie, t, n) => {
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
function O(e) {
	return (t, n) => typeof n == "object" ? Le(e, t, n) : ((e, t, n) => {
		let r = t.hasOwnProperty(n);
		return t.constructor.createProperty(n, e), r ? Object.getOwnPropertyDescriptor(t, n) : void 0;
	})(e, t, n);
}
// node_modules/@lit/reactive-element/decorators/state.js
function k(e) {
	return O({
		...e,
		state: !0,
		attribute: !1
	});
}
// node_modules/@lit/reactive-element/decorators/base.js
var Re = (e, t, n) => (n.configurable = !0, n.enumerable = !0, Reflect.decorate && typeof t != "object" && Object.defineProperty(e, t, n), n);
// node_modules/@lit/reactive-element/decorators/query.js
function ze(e, t) {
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
			return Re(n, r, { get() {
				let n = e.call(this);
				return n === void 0 && (n = a(this), (n !== null || this.hasUpdated) && t.call(this, n)), n;
			} });
		}
		return Re(n, r, { get() {
			return a(this);
		} });
	};
}
// src/appearance.ts
var Be = [
	"auto",
	"light",
	"dark",
	"petrol"
];
function Ve(e, t) {
	return `daikin_glass_${e === void 0 || e === "auto" ? t ? "dark" : "light" : e}.svg`;
}
var He = (e) => Math.min(100, Math.max(0, Number(e)));
function Ue(e) {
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
function A(e, t, n) {
	if (e === void 0 && t === void 0) return;
	let r = Ue(n), i = e ?? r?.slice(0, 3);
	if (!i) return;
	let a = t === void 0 ? e ? 1 : r?.[3] ?? 1 : He(t) / 100, [o, s, c] = i;
	return a >= 1 ? `rgb(${o},${s},${c})` : `rgba(${o},${s},${c},${a})`;
}
var We = (e) => Array.isArray(e) && e.length === 3 && e.every((e) => Number.isInteger(e) && e >= 0 && e <= 255), Ge = (e) => typeof e == "number" && e >= 0 && e <= 100, Ke = {
	background: {
		show: (e) => typeof e == "boolean",
		color: We,
		opacity: Ge
	},
	box: {
		fill: We,
		fill_opacity: Ge,
		border: We,
		border_opacity: Ge
	},
	text: {
		value_color: We,
		label_color: We
	}
};
function qe(e) {
	for (let [t, n] of Object.entries(e)) {
		if (t === "type" || t === "grid_options" || t === "view_layout") continue;
		if (t === "layout") {
			if (!Be.includes(n)) throw Error(`Invalid layout: ${String(n)}`);
			continue;
		}
		if (t === "animations") {
			if (typeof n != "boolean") throw Error(`Invalid option: ${t}`);
			continue;
		}
		let e = Ke[t];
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
function Je(e) {
	let t = {};
	for (let [n, r] of Object.entries(e)) if (r != null && r !== "" && (n !== "layout" || r !== "auto") && (n !== "animations" || r !== !0)) {
		if (n in Ke && typeof r == "object") {
			let e = Object.fromEntries(Object.entries(r).filter(([e, t]) => t != null && t !== "" && (n !== "background" || e !== "show" || t !== !0)));
			Object.keys(e).length > 0 && (t[n] = e);
		} else t[n] = r;
	}
	return t;
}
// \0@oxc-project+runtime@0.160.0/helpers/esm/decorate.js
function j(e, t, n, r) {
	var i = arguments.length, a = i < 3 ? t : r === null ? r = Object.getOwnPropertyDescriptor(t, n) : r, o;
	if (typeof Reflect == "object" && typeof Reflect.decorate == "function") a = Reflect.decorate(e, t, n, r);
	else for (var s = e.length - 1; s >= 0; s--) (o = e[s]) && (a = (i < 3 ? o(a) : i > 3 ? o(t, n, a) : o(t, n)) || a);
	return i > 3 && a && Object.defineProperty(t, n, a), a;
}
// src/card.ts
var Ye = "daikin-heat-pump-card", Xe = "daikin-heat-pump-card-editor", Ze = class extends D {
	constructor(...e) {
		super(...e), this.inPanelView = !1;
	}
	connectedCallback() {
		super.connectedCallback(), this.inPanelView = Qe(this);
	}
	setConfig(e) {
		qe(e), this.config = e;
	}
	static getConfigElement() {
		return document.createElement(Xe);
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
		return S`<ha-card>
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
j([O({ attribute: !1 })], Ze.prototype, "hass", void 0), j([k()], Ze.prototype, "config", void 0), j([k()], Ze.prototype, "inPanelView", void 0);
function Qe(e) {
	let t = e;
	for (; t;) {
		if (t.tagName.toLowerCase() === "hui-panel-view") return !0;
		t = t.parentElement ?? (t.getRootNode() instanceof ShadowRoot ? t.getRootNode().host : null);
	}
	return !1;
}
var $e = {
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
		all_users: "Die Darstellung des Panels gilt für alle Nutzer."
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
		registers: "Register"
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
	}
}, et = {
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
		all_users: "The appearance of the panel applies to all users."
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
		registers: "Registers"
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
	}
}, tt = {
	de: $e,
	en: et,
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
			all_users: "L'apparence du panneau s'applique à tous les utilisateurs."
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
			registers: "Registres"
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
			all_users: "L'aspetto del pannello vale per tutti gli utenti."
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
			registers: "Registri"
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
		}
	}
};
function M(e) {
	let t = (e ?? "").split("-")[0]?.toLowerCase() ?? "";
	return t in tt ? t : "en";
}
function N(e, t) {
	let [n, r] = t.split(".", 2), i = (e) => e[n]?.[r];
	return i(tt[M(e)] ?? et) ?? i(et) ?? t;
}
// src/editor.ts
var nt = { number: {
	min: 0,
	max: 100,
	step: 1,
	mode: "slider",
	unit_of_measurement: "%"
} }, rt = { color_rgb: {} };
function it(e) {
	let t = (t) => N(e, `editor.${t}`);
	return [
		{
			name: "layout",
			selector: { select: {
				mode: "dropdown",
				options: Be.map((e) => ({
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
					selector: rt
				},
				{
					name: "opacity",
					selector: nt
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
					selector: rt
				},
				{
					name: "fill_opacity",
					selector: nt
				},
				{
					name: "border",
					selector: rt
				},
				{
					name: "border_opacity",
					selector: nt
				}
			]
		},
		{
			name: "text",
			type: "expandable",
			title: t("text"),
			schema: [{
				name: "value_color",
				selector: rt
			}, {
				name: "label_color",
				selector: rt
			}]
		}
	];
}
function at(e) {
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
async function ot() {
	customElements.get("ha-form") || await ((await window.loadCardHelpers?.())?.createCardElement({
		type: "entities",
		entities: []
	}))?.constructor.getConfigElement?.();
}
var st = class extends D {
	constructor(...e) {
		super(...e), this.config = {}, this.formReady = !1;
	}
	setConfig(e) {
		this.config = e;
	}
	connectedCallback() {
		super.connectedCallback(), ot().then(() => this.formReady = !0);
	}
	get language() {
		return M(this.hass?.locale?.language ?? this.hass?.language);
	}
	render() {
		let e = this.language;
		return S`
      ${this.formReady ? S`<ha-form
              .hass=${this.hass}
              .data=${at(this.config)}
              .schema=${it(e)}
              .computeLabel=${(t) => N(e, `editor.${t.name}`)}
              @value-changed=${this.valueChanged}
            ></ha-form>` : ""}
      <div class="actions">
        <button type="button" @click=${this.reset}>
          ${N(e, "editor.reset")}
        </button>
      </div>
      <p class="hint">${N(e, "editor.hint")}</p>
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
		this.config = Je(e), this.dispatchEvent(new CustomEvent("config-changed", {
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
j([O({ attribute: !1 })], st.prototype, "hass", void 0), j([O({ attribute: !1 })], st.prototype, "config", void 0), j([k()], st.prototype, "formReady", void 0);
// src/format.ts
var ct = /* @__PURE__ */ new Set([
	"sensor",
	"number",
	"input_number"
]), lt = {
	mW: 1e-6,
	W: .001,
	kW: 1,
	MW: 1e3,
	GW: 1e6
};
function ut(e) {
	let t = ft(e), n = e?.attributes.unit_of_measurement, r = typeof n == "string" ? lt[n] : void 0;
	return t !== void 0 && r !== void 0 ? t * r : void 0;
}
var dt = (e) => e === "unknown" || e === "unavailable";
function ft(e) {
	if (!e || dt(e.state) || e.state.trim() === "") return;
	let t = Number(e.state);
	return Number.isFinite(t) ? t : void 0;
}
function pt(e, t, n) {
	let r = e.locale?.language ?? e.language;
	if (dt(t.state)) return n.dashUnknown ? {
		text: "---",
		state: "normal"
	} : {
		text: N(r, "state.unavailable"),
		state: "unavailable"
	};
	let i = t.entity_id.split(".")[0] ?? "";
	if (i === "climate" && n.climate) return mt(e, t, n, r);
	let a = ft(t);
	if (a !== void 0 && ct.has(i)) {
		let e = a, i = t.attributes.unit_of_measurement, o = typeof i == "string" ? lt[i] : void 0;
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
		text: N(r, `state.${t.state}`),
		state: "normal"
	};
	let o = n.short?.[t.state];
	return o ? {
		text: N(r, `short.${o}`),
		state: "normal"
	} : {
		text: e.formatEntityState?.(t) ?? t.state,
		state: "normal"
	};
}
function mt(e, t, n, r) {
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
function ht(e) {
	return e.search(/[,.]\d/);
}
// src/matrix.ts
var gt = [
	1,
	0,
	0,
	1,
	0,
	0
];
function _t(e, t) {
	return [
		e[0] * t[0] + e[2] * t[1],
		e[1] * t[0] + e[3] * t[1],
		e[0] * t[2] + e[2] * t[3],
		e[1] * t[2] + e[3] * t[3],
		e[0] * t[4] + e[2] * t[5] + e[4],
		e[1] * t[4] + e[3] * t[5] + e[5]
	];
}
function vt(e) {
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
function yt(e, t, n) {
	return [e[0] * t + e[2] * n + e[4], e[1] * t + e[3] * n + e[5]];
}
function bt(e) {
	let t = gt;
	if (!e) return t;
	for (let [, n, r] of e.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
		let e = (r ?? "").split(/[\s,]+/).filter((e) => e !== "").map(Number), i = gt;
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
				i = _t(_t([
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
		t = _t(t, i);
	}
	return t;
}
function xt(e, t) {
	let n = [];
	for (let r = e; r && r !== t;) n.unshift(r), r = r.parentElement;
	return n.reduce((e, t) => _t(e, bt(t.getAttribute("transform"))), gt);
}
// src/values.ts
var P = { framed: !0 }, St = [
	{
		id: "TA",
		...P
	},
	{
		id: "TA2",
		...P
	},
	{
		id: "EEV",
		...P
	},
	{
		id: "Kondensat",
		...P
	},
	{
		id: "Umwaelzpumpe",
		...P
	},
	{
		id: "Durchfluss",
		...P
	},
	{
		id: "Ruecklauf",
		...P
	},
	{
		id: "Verdampfer",
		...P
	},
	{
		id: "hot_gas",
		...P
	},
	{
		id: "Kondensation",
		...P
	},
	{
		id: "hot_gas_condenser",
		...P
	},
	{
		id: "Spreizung",
		...P
	},
	{
		id: "Vorlauf",
		...P
	},
	{
		id: "Vorlauf-Soll",
		...P
	},
	{
		id: "Druck",
		...P
	},
	{
		id: "Vorlauf-BH",
		...P
	},
	{
		id: "Luefter",
		...P
	},
	{
		id: "Verdichter",
		...P
	},
	{
		id: "Speicher",
		...P
	},
	{
		id: "Speicher-Soll",
		...P
	},
	{
		id: "buh",
		...P
	},
	{
		id: "dhw_run",
		...P,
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
		...P,
		fontSize: 40,
		alignLeft: !0,
		info: !0
	}
], Ct = {
	error_code: ["system_diagnosis", "status"],
	thermal_power: ["electric_power", "power"],
	room_temperature: ["room_setpoint", "room"]
}, F = { digits: 1 }, I = { digits: 0 }, wt = {
	digits: 1,
	dashUnknown: !0
}, Tt = {
	digits: 1,
	hideUnknown: !0
}, Et = {
	digits: 1,
	kilowatts: !0
}, Dt = {
	temperature_outside: F,
	ta2: F,
	expansion_valve: I,
	liquid_temperature: F,
	subcooling: wt,
	circulation_pump: {
		digits: 0,
		onOff: !0
	},
	flow_rate: I,
	tr: F,
	evaporator_temperature: F,
	hot_gas_temperature: F,
	discharge_superheat: wt,
	evaporating_temperature: Tt,
	refrigerant_low_pressure: Tt,
	hot_gas_condenser: F,
	condensing_temperature: Tt,
	refrigerant_high_pressure: Tt,
	temperature_spread: F,
	tv: F,
	target_supply_temperature: F,
	water_pressure: F,
	tvbh: F,
	tv_uart: F,
	tr_uart: F,
	tvbh_uart: F,
	fan_speed: I,
	compressor_speed: I,
	hot_water_temperature: F,
	hot_water_setpoint: F,
	backup_heater_power: Et,
	dhw_mixer_position: I,
	bypass_valve: I,
	error_code: F,
	system_diagnosis: F,
	room_thermostat: F,
	operating_mode: F,
	mode_of_operating: {
		...F,
		short: { hot_water: "hot_water" }
	},
	thermal_power: Et,
	electric_power: Et,
	cop: {
		digits: 1,
		dashUnknown: !0
	},
	room_temperature: {
		...F,
		climate: "current"
	},
	room_setpoint: {
		...F,
		climate: "target"
	},
	dhw_run: {
		digits: 0,
		press: !0
	}
}, Ot = "http://www.w3.org/2000/svg", L = (e, t) => parseFloat(e.getAttribute(t) ?? "0") || 0, R = (e, t = {}) => {
	let n = document.createElementNS(Ot, e);
	for (let [e, r] of Object.entries(t)) n.setAttribute(e, r);
	return n;
}, z = (e, t, n) => {
	e.getAttribute(t) !== n && e.setAttribute(t, n);
}, B = (e, t) => {
	e.hasAttribute(t) && e.removeAttribute(t);
}, kt = (e, t, n) => {
	e.style.getPropertyValue(t) !== n && e.style.setProperty(t, n);
}, At = (e, t) => {
	e.style.getPropertyValue(t) !== "" && e.style.removeProperty(t);
}, V = (e, t) => {
	e && kt(e, "display", t ? "" : "none");
}, jt = /* @__PURE__ */ new WeakMap(), Mt = (e, t) => {
	try {
		return JSON.parse(e.getAttribute(t) ?? "{}");
	} catch {
		return {};
	}
}, Nt = (e, t) => {
	try {
		return JSON.parse(e.getAttribute(t) ?? "null") ?? void 0;
	} catch {
		return;
	}
}, Pt = (e, t) => {
	let n = t(e.id)?.state;
	if (n === void 0 || n === "unknown" || n === "unavailable") return "unknown";
	let r = Array.isArray(e.value) ? e.value : [e.value];
	return (e.mode === "gt0" ? parseFloat(n) > 0 : e.mode === "ge" ? parseFloat(n) >= parseFloat(String(r[0])) : e.mode === "eq" ? r.includes(n) : n === "on") ? "on" : "off";
}, Ft = (e) => (e.match(/-?[\d.]+/g) ?? []).map(Number), It = class {
	constructor(e, t, n) {
		this.language = n, this.groups = [];
		let r = new DOMParser().parseFromString(e, "image/svg+xml").documentElement;
		if (r.tagName.toLowerCase() !== "svg") throw Error("Not an SVG layout");
		this.svg = document.importNode(r, !0), this.svg.setAttribute("preserveAspectRatio", "xMidYMid meet"), this.svg.setAttribute("data-animations", t.animations === !1 ? "off" : "on"), this.style = this.layoutStyle(t), this.runMap = Mt(this.svg, "data-run-map"), this.tempVars = Mt(this.svg, "data-temp-vars"), this.reverse = Nt(this.svg, "data-reverse");
		for (let e of St) {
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
		if (n.fill = A(r?.fill, r?.fill_opacity, n.fill) ?? n.fill, n.stroke = A(r?.border, r?.border_opacity, n.stroke) ?? n.stroke, n.text = A(i?.value_color, void 0, void 0) ?? n.text, n.label = A(i?.label_color, void 0, void 0) ?? n.label, a?.show === !1) this.svg.setAttribute("data-bg", "off");
		else {
			let e = A(a?.color, void 0, void 0);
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
		let n = [...t.querySelectorAll("rect")], r = t.querySelector("rect[data-label]"), i = n.filter((e) => e.hasAttribute("data-value") || /_val(ue)?$/.test(e.id)).sort((e, t) => L(e, "y") - L(t, "y")), a = Math.min(...n.map((e) => L(e, "y"))), o = parseFloat(this.style.radius ?? "0") > 0, s = this.style.fill ?? "none", c = {
			spec: e,
			element: t,
			top: a,
			slots: i.map((e) => L(e, "y")),
			rows: [],
			hasLabel: r !== null,
			anchorRight: t.getAttribute("data-anchor") === "right",
			left: Math.min(...n.map((e) => L(e, "x"))),
			width: Math.max(...n.map((e) => L(e, "x") + L(e, "width"))) - Math.min(...n.map((e) => L(e, "x"))),
			leaders: [...this.svg.querySelectorAll(`path[data-box="${e.id}"]`)],
			bottomLeaders: [],
			shift: 0,
			tagY: L(t, "data-tag-y")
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
			let r = Math.min(...n.map((e) => L(e, "x"))), i = Math.max(...n.map((e) => L(e, "x") + L(e, "width"))), o = Math.max(...n.map((e) => L(e, "y") + L(e, "height"))), l = R("rect", {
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
			e.setAttribute("fill", this.style.label ?? "#808080"), e.setAttribute("x", String(L(r, "x") + L(r, "width") / 2)), e.setAttribute("y", String(L(r, "y") + L(r, "height") / 2 + 3)), e.setAttribute("text-anchor", "middle"), e.textContent = N(this.language, `label.${r.getAttribute("data-label") ?? ""}`), t.appendChild(e), c.frame ? r.remove() : this.boxStyle(r, s);
		}
		return i.forEach((n, i) => {
			let a = {
				value: n.getAttribute("data-value"),
				reversed: n.getAttribute("data-value-reversed"),
				rect: n,
				height: L(n, "height")
			};
			e.framed && (c.frame ? (n.setAttribute("fill", "none"), n.setAttribute("stroke", "none"), (r || e.info || i > 0) && (a.divider = R("line", {
				x1: String(L(n, "x")),
				x2: String(L(n, "x") + L(n, "width")),
				stroke: this.style.stroke ?? "#000000",
				"stroke-width": "1.5",
				"stroke-opacity": "0.6"
			}), t.appendChild(a.divider))) : this.boxStyle(n, s)), a.value && (a.text = this.createText(n, e.fontSize ?? 56), a.text.id = `${n.id}_text`, t.appendChild(a.text), c.words !== void 0 && (a.word = this.createText(n, 35), a.word.id = `${n.id}_word`, a.word.setAttribute("fill", this.style.label ?? "#808080"), a.word.setAttribute("x", String(c.words)), t.appendChild(a.word)), n.hasAttribute("data-tag") && c.tagX !== void 0 && (a.tag = this.createText(n, 17.5), a.tag.id = `${n.id}_tag`, a.tag.setAttribute("fill", this.style.label ?? "#808080"), a.tag.setAttribute("x", String(c.tagX)), t.appendChild(a.tag))), c.rows.push(a);
		}), c.bottomLeaders = this.bottomLeaders(c), c;
	}
	bottomLeaders(e) {
		let t = [...e.element.querySelectorAll("path[data-edge=\"bottom\"]")], n = e.leaders.filter((e) => e.getAttribute("data-edge") === "bottom"), r = xt(e.element, this.svg);
		return [...t, ...n].map((e) => {
			let [n = 0, i = 0, a = 0, o = 0] = Ft(e.getAttribute("d") ?? ""), s = t.includes(e) ? [
				1,
				0,
				0,
				1,
				0,
				0
			] : _t(vt(xt(e, this.svg)), r);
			return {
				path: e,
				start: yt(vt(s), n, i),
				end: `${a} ${o}`,
				toPath: s
			};
		});
	}
	createText(e, t) {
		let n = R("text", {
			dy: zt,
			"stroke-width": "1",
			"font-size": String(t)
		}), r = e.getAttribute("transform");
		return r && n.setAttribute("transform", r), n;
	}
	update(e, t) {
		let n = (e) => t.entities[e], r = (t) => {
			let r = n(t);
			return r ? e.states[r] : void 0;
		}, i = this.reverse !== void 0 && Pt(this.reverse, r) === "on", a = Ht(r, i), o = (e) => e === Bt ? a : r(e);
		for (let n of this.groups) this.updateGroup(n, e, t, o, i);
		this.updateRunMap(o), this.updateTempVars(o), this.updateValves(o);
		for (let t of this.svg.querySelectorAll("[data-more-info]")) {
			let r = n(t.getAttribute("data-more-info") ?? "");
			r && e.states[r] ? (z(t, "data-entity", r), z(t, "cursor", "pointer")) : (B(t, "data-entity"), B(t, "cursor"));
		}
	}
	updateGroup(e, t, n, r, i) {
		let a = [];
		for (let t of e.rows) {
			let e = i && t.reversed ? t.reversed : t.value, n = e === null ? void 0 : r(e), o = n?.state === "unknown" && Dt[e ?? ""]?.hideUnknown === !0;
			e !== null && n && !o && a.push({
				row: t,
				value: e,
				entity: n
			});
		}
		if (e.spec.info) {
			let e = n.info, t = (t) => Dt[t]?.press ? e.length : e.indexOf(t);
			a = Ut(a.filter((e) => t(e.value) >= 0).sort((e, n) => t(e.value) - t(n.value)));
		}
		V(e.element, a.length > 0);
		for (let t of e.leaders) V(t, a.length > 0);
		for (let t of e.rows) {
			let e = a.some((e) => e.row === t);
			V(t.rect, e), V(t.text, e), V(t.word, e), V(t.divider, e);
			let r = e && t.value ? n.buses?.[t.value] ?? "" : "";
			if (t.tag) {
				let e = r.toUpperCase();
				t.tag.textContent !== e && (t.tag.textContent = e), V(t.tag, e !== "");
			}
		}
		if (a.length === 0) return;
		e.shift = a.some(({ row: e }) => e.tag?.textContent) ? 0 : e.tagShift ?? 0;
		let o = e.top;
		if (a.forEach(({ row: n, value: r, entity: i, partner: a }, s) => {
			let c = e.slots[s] ?? L(n.rect, "y");
			if (z(n.rect, "y", String(c)), n.divider && (z(n.divider, "y1", String(c)), z(n.divider, "y2", String(c)), V(n.divider, s > 0 || e.hasLabel)), n.text && this.updateText(e, n, n.text, r, c, t, i, a), n.tag && z(n.tag, "y", String(c + n.height / 2 + (e.spec.offset ?? 6) + e.tagY)), n.word) {
				let t = N(this.language, `row.${r}`);
				n.word.textContent !== t && (n.word.textContent = t), z(n.word, "y", String(c + n.height / 2 + (e.spec.offset ?? 6)));
			}
			o = c + n.height;
		}), this.fitWords(e, a), e.frame) {
			z(e.frame, "height", String(o - e.top));
			for (let t of e.bottomLeaders) {
				let [e, n] = yt(t.toPath, t.start[0], o);
				z(t.path, "d", `M${e.toFixed(2)} ${n.toFixed(2)} L${t.end}`);
			}
		}
	}
	fitWords(e, t) {
		if (e.words === void 0 || e.wordGap === void 0) return;
		let n = JSON.stringify(t.map(({ row: e }) => [e.word?.textContent, e.text?.textContent]));
		if (e.fitted === n) return;
		let r = (e) => {
			let t = e;
			return typeof t?.getComputedTextLength == "function" ? t.getComputedTextLength() : 0;
		}, i = 0, a = 0, o = 0;
		for (let { row: e } of t) {
			i = Math.max(i, r(e.word));
			let t = e.text?.children ?? [];
			t.length === 2 ? (a = Math.max(a, r(t[0])), o = Math.max(o, r(t[1]))) : o = Math.max(o, r(e.text));
		}
		if (i === 0) return;
		e.fitted = n;
		let s = e.words - e.left, c = Math.ceil(s + i + e.wordGap + a + o + s), l = e.left + (e.anchorRight ? e.width - c : 0), u = String(l + s + i + e.wordGap + a);
		e.frame && (z(e.frame, "x", String(l)), z(e.frame, "width", String(c)));
		for (let t of e.rows) {
			if (z(t.rect, "x", String(l)), z(t.rect, "width", String(c)), t.divider && (z(t.divider, "x1", String(l)), z(t.divider, "x2", String(l + c))), t.word && z(t.word, "x", String(l + s)), !t.text) continue;
			let e = [...t.text.children];
			if (e.length === 2) for (let t of e) z(t, "x", u);
			else z(t.text, "x", u);
		}
	}
	updateText(e, t, n, r, i, a, o, s) {
		if (e.spec.info && s) {
			this.updatePair(e, t, n, i, a, {
				value: r,
				entity: o
			}, s);
			return;
		}
		let c = Dt[r] ?? { digits: 1 }, l = pt(a, o, c), u = l.state;
		c.press && o.state !== "unavailable" && (l.text = N(this.language, `action.${r}`), u = "action"), u = this.valueState(r, o, u);
		let d = e.spec.info && !c.press ? `${N(this.language, `info.${r}`)} ${l.text}` : c.press && u !== "action" ? `${N(this.language, `action.${r}`)}: ${l.text}` : l.text, f = e.shift - (e.tagShift ?? 0), ee = e.separator === void 0 ? void 0 : e.separator + e.shift, te = u === "normal" ? ee : void 0;
		this.setText(n, d, te);
		let p = e.words !== void 0 && e.separator !== void 0 && (te === void 0 || ht(d) < 0), m = t.rect, ne = e.spec.alignLeft || m.getAttribute("data-align") === "left";
		z(n, "x", String(p ? ee : ne ? L(m, "x") : L(m, "x") + L(m, "width") / 2 + f)), z(n, "text-anchor", ne || p ? "start" : "middle"), z(n, "y", String(i + t.height / 2 + (e.spec.offset ?? 6))), c.press ? (B(n, "data-entity"), u === "action" ? (z(n, "data-press", o.entity_id), z(n, "data-action", r)) : B(n, "data-press")) : z(n, "data-entity", o.entity_id), z(n, "cursor", "pointer"), z(n, "data-state", u);
		let re = u === "normal" || u === "action";
		u === "normal" || !this.style.ownStates ? z(n, "fill", re ? this.style.text ?? "currentColor" : u === "error" ? "red" : "orange") : B(n, "fill"), e.spec.info && this.ellipsis(e, t, n);
	}
	updatePair(e, t, n, r, i, a, o) {
		let s = [a, o].map(({ value: e, entity: t }) => {
			let n = pt(i, t, Dt[e] ?? { digits: 1 });
			return {
				entity: t,
				text: n.text,
				state: this.valueState(e, t, n.state)
			};
		}), [c, l] = s, u = l.text.match(/ \S+$/)?.[0];
		u && c.text.endsWith(u) && c.state === "normal" && (c.text = c.text.slice(0, -u.length));
		let d = N(this.language, `info.${o.label}`), f = JSON.stringify([d, ...s.map((e) => [e.text, e.state])]);
		jt.get(n) !== f && (jt.set(n, f), n.textContent = "", n.append(`${d} `), s.forEach((e, t) => {
			t > 0 && n.append(" / ");
			let r = R("tspan", {
				"data-entity": e.entity.entity_id,
				"data-state": e.state
			});
			r.textContent = e.text, e.state === "normal" && this.style.ownStates || r.setAttribute("fill", this.stateFill(e.state)), n.appendChild(r);
		})), B(n, "data-entity"), B(n, "data-press"), z(n, "cursor", "pointer"), z(n, "data-state", "normal"), z(n, "fill", this.style.text ?? "currentColor"), z(n, "x", String(L(t.rect, "x"))), z(n, "text-anchor", "start"), z(n, "y", String(r + t.height / 2 + (e.spec.offset ?? 6))), this.ellipsis(e, t, n);
	}
	valueState(e, t, n) {
		return n === "normal" && (e === Lt && t.state !== "no_error" || e === Rt && t.state !== "ok") ? "error" : n;
	}
	stateFill(e) {
		return e === "normal" || e === "action" ? this.style.text ?? "currentColor" : e === "error" ? "red" : "orange";
	}
	ellipsis(e, t, n) {
		if (typeof n.getComputedTextLength != "function") return;
		let r = L(t.rect, "x") - e.left, i = L(t.rect, "x") + L(t.rect, "width") - r, a = L(t.rect, "x"), o = () => n.getComputedTextLength();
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
		let r = n === void 0 ? -1 : ht(t), i = JSON.stringify([
			t,
			r,
			n
		]);
		if (jt.get(e) === i) return;
		if (jt.set(e, i), e.textContent = "", r < 0) {
			e.textContent = t;
			return;
		}
		let a = (t, n) => {
			let r = R("tspan", n);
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
			r && z(r, "data-state", Pt(n, e));
		}
	}
	updateTempVars(e) {
		for (let [t, n] of Object.entries(this.tempVars)) {
			let r = (Array.isArray(n.id) ? n.id : [n.id]).map((t) => ft(e(t))).find((e) => e !== void 0);
			if (r !== void 0 && n.max !== n.min) {
				let e = Math.min(1, Math.max(0, (r - n.min) / (n.max - n.min)));
				kt(this.svg, t, e.toFixed(3));
			} else At(this.svg, t);
		}
	}
	updateValves(e) {
		let t = (t) => Math.min(1, Math.max(0, (ft(e(t)) ?? 0) / 100));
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
				let [e = "0", t = "0"] = (o.getAttribute("data-pivot") ?? "0 0").split(" "), n = L(o, "data-a0");
				z(o, "transform", `rotate(${n + (L(o, "data-a1") - n) * a} ${e} ${t})`);
			}
			let s = this.find(n), c = this.find(r);
			s && kt(s, "opacity", String(a)), c && kt(c, "opacity", String(1 - a));
		}
	}
}, Lt = "error_code", Rt = "system_diagnosis", zt = "0.264em", Bt = "cop", Vt = /* @__PURE__ */ new Set([
	"defrosting",
	"cooling",
	"cooling_hot_water"
]);
function Ht(e, t) {
	let n = e("thermal_power"), r = e("electric_power");
	if (!n || !r) return;
	let i = e("compressor_running"), a = i ? i.state === "on" : (ft(e("compressor_speed")) ?? 0) > 0, o = ut(n), s = ut(r), c = e("mode_of_operating")?.state ?? "", l = a && !t && !Vt.has(c) && o !== void 0 && s !== void 0;
	return {
		entity_id: n.entity_id,
		state: l && o > 0 && s > 0 ? String(o / s) : "unknown",
		attributes: {}
	};
}
function Ut(e) {
	let t = new Map(e.map((e) => [e.value, e])), n = /* @__PURE__ */ new Set(), r = [];
	for (let i of e) {
		if (n.has(i.value)) continue;
		let e = Object.entries(Ct).find(([e, [t]]) => i.value === e || i.value === t), a = e && t.get(e[0]), o = e && t.get(e[1][0]);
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
// src/view.ts
var H = "daikin_heat_pump_control", Wt = /* @__PURE__ */ new Map();
function Gt(e, t = import.meta.url) {
	let n = new URL(e, t);
	return n.search = new URL(t).search, n.href;
}
function Kt(e) {
	let t = Wt.get(e);
	return t || (t = fetch(Gt(e)).then((t) => {
		if (!t.ok) throw Error(`${e}: ${t.status}`);
		return t.text();
	}), t.catch(() => Wt.delete(e)), Wt.set(e, t)), t;
}
var qt = 500, U = class e extends D {
	constructor(...e) {
		super(...e), this.appearance = {}, this.claimError = !1;
	}
	connectedCallback() {
		super.connectedCallback(), this.hass && this.subscribe();
	}
	disconnectedCallback() {
		super.disconnectedCallback(), clearTimeout(this.refreshTimer), this.unsubscribe?.then((e) => e?.()), this.unsubscribe = void 0, this.unsubscribeMaster?.then((e) => e?.()), this.unsubscribeMaster = void 0;
	}
	get language() {
		return M(this.hass?.locale?.language ?? this.hass?.language);
	}
	get file() {
		return Ve(this.appearance.layout, this.hass?.themes?.darkMode ?? !1);
	}
	subscribe() {
		!this.unsubscribe && this.hass && (this.fetchData(), this.unsubscribe = this.hass.connection.subscribeEvents(() => {
			clearTimeout(this.refreshTimer), this.refreshTimer = setTimeout(() => void this.fetchData(), qt);
		}, "entity_registry_updated").catch(() => void 0), this.unsubscribeMaster = this.hass.connection.subscribeMessage((e) => {
			this.master = e;
		}, { type: `${H}/master/subscribe` }).catch(() => void 0));
	}
	get listening() {
		return this.master !== void 0 && this.master.master === !1 && this.master.clients > 1;
	}
	async claim() {
		if (this.hass) try {
			await this.hass.callWS({ type: `${H}/master/claim` }), this.claimError = !1;
		} catch {
			this.claimError = !0;
		}
	}
	async fetchData() {
		if (this.hass) try {
			this.data = await this.hass.callWS({ type: `${H}/entities` }), this.error = void 0;
		} catch (e) {
			let t = e?.code;
			this.error = t === "not_loaded" ? "state.not_loaded" : "state.load_error";
		}
	}
	willUpdate(e) {
		e.has("hass") && this.hass && this.isConnected && this.subscribe();
		let t = this.file;
		this.source?.file !== t && this.loading !== t && (this.loading = t, Kt(t).then((e) => {
			this.loading === t && (this.source = {
				file: t,
				text: e
			});
		}, () => {
			this.loading === t && (this.error = "state.load_error");
		}));
	}
	render() {
		if (this.error) return S`<div class="message">
        ${N(this.language, this.error)}
      </div>`;
		let e = (e) => N(this.language, e);
		return S`${this.listening && this.hass?.user?.is_admin ? S`<div class="master">
              ${this.claimError ? S`<span class="error">${e("master.claim_error")}</span>` : ""}
              <button type="button" @click=${this.claim}>
                ${e("master.claim")}
              </button>
            </div>` : ""}
      <div class="schema" @click=${this.onClick}></div>`;
	}
	updated() {
		let e = this.renderRoot.querySelector(".schema");
		if (!e || !this.source || !this.hass || !this.data) return;
		let t = JSON.stringify([
			this.source.file,
			this.appearance,
			this.language
		]);
		this.schema && this.schemaKey === t || (this.schema = new It(this.source.text, this.appearance, this.language), this.schemaKey = t, e.replaceChildren(this.schema.svg)), this.schema.update(this.hass, this.data);
	}
	onClick(e) {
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
	onPressClick(t, n) {
		let r = Date.now(), i = this.lastPress;
		!i || i.entityId !== t || r - i.at > e.DOUBLE_CLICK_MS ? this.lastPress = {
			entityId: t,
			at: r
		} : (this.lastPress = void 0, this.press(t, n));
	}
	async press(e, t) {
		if (!this.hass) return;
		let n = (e) => N(this.language, e), r;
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
		this.styles = o`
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
    }
    :host([fit]) .schema svg {
      max-height: var(--daikin-view-height, none);
    }
    @media (orientation: portrait) {
      /* exactly the visible height: only sideways */
      :host([fit]) .schema {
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
  `;
	}
};
j([O({ attribute: !1 })], U.prototype, "hass", void 0), j([O({ attribute: !1 })], U.prototype, "appearance", void 0), j([k()], U.prototype, "data", void 0), j([k()], U.prototype, "error", void 0), j([k()], U.prototype, "source", void 0), j([k()], U.prototype, "master", void 0), j([k()], U.prototype, "claimError", void 0);
// src/can-send.ts
var Jt = 7, Yt = 250, Xt = 1;
function Zt(e) {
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
	if (((r[0] ?? 0) & 15) !== Xt) return { fault: "not_read" };
	if (r.length > Jt) return { fault: "too_long" };
	if (r.length < 3) return { fault: "too_short" };
	if (r[2] === Yt && r.length < 5) return { fault: "long_register_short" };
	for (; r.length < Jt;) r.push(0);
	return { frame: r };
}
function Qt(e) {
	return e.map((e) => e.toString(16).toUpperCase().padStart(2, "0")).join(" ");
}
function $t(e) {
	let t = e.split(/\s+/).map((e) => parseInt(e, 16)), n = t[2] === Yt ? 5 : 3, r = t[n], i = t[n + 1];
	if (r === void 0 || i === void 0) return;
	let a = r << 8 | i;
	return {
		unsigned: a,
		signed: a & 32768 ? a - 65536 : a
	};
}
var en = "daikin_heat_pump_control.can_send";
function tn(e = localStorage) {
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
function nn(e) {
	try {
		localStorage.setItem(en, JSON.stringify(e));
	} catch {}
}
var W = class extends D {
	constructor(...e) {
		super(...e), this.open = tn().open, this.text = tn().text, this.sending = !1, this.results = [];
	}
	get language() {
		return M(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return N(this.language, `debugger.can_send_${e}`);
	}
	save() {
		nn({
			open: this.open,
			text: this.text
		});
	}
	get parsed() {
		return Zt(this.text);
	}
	async send() {
		let e = this.parsed;
		if (!this.hass || this.sending || !("frame" in e)) return;
		this.sending = !0;
		let t = Qt(e.frame), n;
		try {
			let e = await this.hass.callWS({
				type: `${H}/debug/can/send`,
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
		if (e.error) return S`<span class="warning">${e.error}</span>`;
		let t = e.answer;
		if (!t) return S`<span class="muted">${this.t("no_answer")}</span>`;
		let n = $t(t.data);
		return S`${t.can_id}#${t.data}
    ${n ? S`<br /><span class="muted"
              >${this.t("word").replace("{unsigned}", String(n.unsigned)).replace("{signed}", String(n.signed))}</span
            >` : w}
    ${t.values.map((e) => S`<br /><span class="value"
            >${this.valueName(e)}: ${e.value}</span
          >`)}`;
	}
	renderResults() {
		return this.results.length === 0 ? S`<p class="empty">${this.t("empty")}</p>` : S`<table>
      <thead>
        <tr>
          <th>${this.t("col_time")}</th>
          <th>${this.t("col_sent")}</th>
          <th>${this.t("col_answer")}</th>
        </tr>
      </thead>
      <tbody>
        ${this.results.map((e) => S`<tr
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
		return S`
      <button
        type="button"
        class="section"
        @click=${() => {
			this.open = !this.open, this.save();
		}}
      >
        ${this.open ? "▾" : "▸"} ${this.t("title")}
      </button>
      ${this.open ? S`<fieldset>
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
              ${t ? S`<p class="warning fault">
                      ${this.t(`fault_${t}`)}
                    </p>` : "frame" in e ? S`<p class="preview">
                        ${this.t("preview").replace("{frame}", `680#${Qt(e.frame)}`)}
                      </p>` : w}
              ${this.renderResults()}
            </fieldset>` : w}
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
j([O({ attribute: !1 })], W.prototype, "hass", void 0), j([k()], W.prototype, "open", void 0), j([k()], W.prototype, "text", void 0), j([k()], W.prototype, "sending", void 0), j([k()], W.prototype, "results", void 0);
// src/registers.ts
var rn = 1e4, an = [
	"u8",
	"s8",
	"u16be",
	"s16be",
	"u16le",
	"s16le"
], on = [
	1,
	10,
	100,
	256
], sn = {
	offset: 0,
	format: "u8",
	divisor: 1,
	mask: "",
	display: "auto"
};
function cn(e, t) {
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
function ln(e, t) {
	let n = [];
	for (let [r, i] of e) {
		let e = cn(i, t), a = n.at(-1);
		a && a[1] === e || n.push([r, e]);
	}
	return n;
}
function un(e, t) {
	return t === "auto" ? new Set(e.map(([, e]) => e).filter((e) => e !== null)).size <= 8 : t === "timeline";
}
var dn = "daikin-register";
function fn(e, t) {
	for (let n of e.line) {
		let r = n.data.find((e) => e.entity_id === t);
		if (!r) continue;
		n.data = n.data.filter((e) => e !== r);
		let i = e.line.filter((e) => e.data.length > 0);
		return { main: {
			...e,
			line: [{
				unit: n.unit,
				identifier: dn,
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
var pn = {
	outlineWidth: "2px",
	outlineStyle: "solid",
	outlineColor: "var(--daikin-register-color, #a67c00)",
	outlineOffset: "2px",
	background: "rgba(166, 124, 0, 0.06)"
};
function mn(e, t) {
	for (let n of e.shadowRoot?.querySelectorAll(".entry-container") ?? []) {
		let e = n.firstElementChild, r = Array.isArray(e?.data) ? e.data : [];
		if (e?.identifier === "daikin-register" || r.length === 1 && r[0]?.entity_id === t) Object.assign(n.style, pn), n.dataset.daikinRegister = "";
		else if (n.dataset.daikinRegister !== void 0) {
			for (let e of Object.keys(pn)) n.style.removeProperty(e.replace(/[A-Z]/g, (e) => `-${e.toLowerCase()}`));
			delete n.dataset.daikinRegister;
		}
	}
}
function G(e) {
	return [
		e.bus.toUpperCase(),
		e.source,
		e.register
	].filter(Boolean).join(" ");
}
var hn = "daikin_heat_pump_control.registers";
function gn(e) {
	let t = e;
	if (t && typeof t.offset == "number" && an.includes(t.format) && on.includes(t.divisor) && typeof t.mask == "string" && [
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
function _n(e = localStorage) {
	let t = {};
	try {
		let n = JSON.parse(e.getItem("daikin_heat_pump_control.registers") ?? "{}");
		n && typeof n == "object" && (t = n);
	} catch {}
	let n = {};
	if (t.decodings && typeof t.decodings == "object") for (let [e, r] of Object.entries(t.decodings)) {
		let t = gn(r);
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
function vn(e) {
	try {
		localStorage.setItem(hn, JSON.stringify(e));
	} catch {}
}
var yn = "register-changed", K = class extends D {
	constructor(...e) {
		super(...e), this.open = !1, this.settings = _n(), this.unknownOnly = this.settings.unknownOnly, this.changingOnly = this.settings.changingOnly, this.filter = this.settings.filter, this.selected = this.settings.selected, this.decoding = this.selected && this.settings.decodings[this.selected] || { ...sn }, this.askedAt = 0, this.request = 0;
	}
	get language() {
		return M(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return N(this.language, `registers.${e}`);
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
		]), t = this.range.following && Date.now() - this.askedAt >= rn;
		(e !== this.asked || t) && (this.asked = e, this.askedAt = Date.now(), this.refresh());
	}
	async refresh() {
		let e = this.hass;
		if (!e) return;
		let t = ++this.request, n = this.spanRequest();
		try {
			let r = this.open ? await e.callWS({
				type: `${H}/debug/registers`,
				...n
			}) : void 0, i = this.selected ? await e.callWS({
				type: `${H}/debug/register/raw`,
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
		if (e) return G(e);
		if (!this.selected) return;
		let [t = "", ...n] = this.selected.split("."), r = n.at(-1) ?? "";
		return G({
			bus: t,
			source: n.length > 1 ? n[0] ?? null : null,
			register: r.replace(/(..)(?=.)/g, "$1 ")
		});
	}
	report() {
		let e = this.selectedText(), t;
		if (this.selected && this.raw && e) {
			let n = ln(this.raw, this.decoding), r = un(n, this.decoding.display), { offset: i, format: a, divisor: o, mask: s } = this.decoding, c = [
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
		this.dispatchEvent(new CustomEvent(yn, { detail: t }));
	}
	save() {
		let e = { ...this.settings.decodings };
		this.selected && (e[this.selected] = this.decoding), this.settings.decodings = e, vn({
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
				...sn,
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
		return this.open ? this.error ? S`<p class="note">${this.t("error")}</p>` : this.registers ? S`${this.renderFilters()} ${this.renderTable()}
    ${this.renderDetail()}` : S`<p class="note">${this.t("loading")}</p>` : w;
	}
	renderFilters() {
		return S`<div class="row filters">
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
		let e = this.filter.trim().toLowerCase(), t = (this.registers ?? []).filter((t) => e && !G(t).toLowerCase().includes(e) ? !1 : this.shownBytes(t).length > 0);
		return t.length === 0 ? S`<p class="note">${this.t("none")}</p>` : S`<table class="registers">
      <thead>
        <tr>
          <th>${this.t("register")}</th>
          <th>${this.t("changes")}</th>
          <th>${this.t("bytes")}</th>
        </tr>
      </thead>
      <tbody>
        ${t.map((e) => S`<tr
              class="register ${e.id === this.selected ? "on" : ""}"
              @click=${() => this.select(e.id)}
            >
              <td>${G(e)}</td>
              <td class="number">${e.changes}</td>
              <td>
                ${this.shownBytes(e).map((t) => S`<button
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
		return e ? S`<div class="detail">
      <h3>${G(e)}</h3>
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
          ${e.bytes.map((e) => S`<tr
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
    </div>` : S`<p class="note">${this.t("choose")}</p>`;
	}
	renderDecoding(e) {
		let t = (e, t, n, r, i) => S`<label>
        ${this.t(e)}
        <select
          class=${e}
          data-value=${String(n)}
          @change=${(e) => i(e.target.value)}
        >
          ${t.map((e) => S`<option
                value=${String(e)}
                ?selected=${e === n}
              >
                ${r(e)}
              </option>`)}
        </select>
      </label>`;
		return S`<div class="row decoding">
      ${t("byte", Array.from({ length: e.length }, (e, t) => t), this.decoding.offset, String, (e) => this.setDecoding({ offset: Number(e) }))}
      ${t("format", an, this.decoding.format, (e) => this.t(`format_${e}`), (e) => this.setDecoding({ format: e }))}
      ${t("divisor", on, this.decoding.divisor, String, (e) => this.setDecoding({ divisor: Number(e) }))}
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
j([O({ attribute: !1 })], K.prototype, "hass", void 0), j([O({ attribute: !1 })], K.prototype, "store", void 0), j([O({ attribute: !1 })], K.prototype, "range", void 0), j([O({
	type: Boolean,
	reflect: !0
})], K.prototype, "open", void 0), j([k()], K.prototype, "registers", void 0), j([k()], K.prototype, "error", void 0), j([k()], K.prototype, "unknownOnly", void 0), j([k()], K.prototype, "changingOnly", void 0), j([k()], K.prototype, "filter", void 0), j([k()], K.prototype, "selected", void 0), j([k()], K.prototype, "decoding", void 0), j([k()], K.prototype, "raw", void 0), customElements.get("daikin-register-area") || customElements.define("daikin-register-area", K);
// src/store.ts
var bn = [
	"dashboard",
	"measurement",
	"setting",
	"equipment"
];
function xn(e) {
	return bn.includes(e.group) ? e.group : "measurement";
}
var q = 6e4, Sn = [
	void 0,
	5 * q,
	15 * q,
	30 * q,
	60 * q,
	120 * q,
	300 * q,
	720 * q,
	1440 * q
], Cn = 15 * q;
function wn(e) {
	return e < 60 * q ? `${e / q} min` : `${e / (60 * q)} h`;
}
function Tn(e) {
	let t = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(e);
	if (!t) return;
	let [n = 0, r = 1, i = 1, a = 0, o = 0, s = 0] = t.slice(1).map(Number);
	return new Date(Date.UTC(n, r - 1, i, a, o, s));
}
function En(e, t, n, r = Date.now()) {
	let i = e?.last ?? r, a = e?.first ?? i, o = n === void 0 ? i : Math.min(n, i);
	return {
		start: t === void 0 ? a : Math.max(a, o - t),
		end: o,
		following: n === void 0
	};
}
function Dn(e, t) {
	return new Date(e).toLocaleString(t, {
		day: "2-digit",
		month: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit"
	});
}
// src/value-picker.ts
var On = "selected-changed", kn = "register-removed", J = class extends D {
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
		return M(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return N(this.language, `charts.${e}`);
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
		this.selected = e, this.dispatchEvent(new CustomEvent(On, { detail: { selected: e } }));
	}
	toggleGroup(e) {
		this.openGroup = this.openGroup === e ? void 0 : e;
	}
	label(e) {
		return `${this.valueName(e)} (${e.bus.toUpperCase()})`;
	}
	valueName(e) {
		return e.name && this.hass?.localize?.(e.name) || e.key;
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
		return S`<div class="row combos">
        ${bn.map((e) => this.renderCombo(e, t.filter((t) => xn(t.value) === e), r.filter((t) => xn(t.value) === e)))}
        ${this.extra ?? w}
      </div>
      ${this.below ?? w}
      <div class="row chosen">
        ${this.register ? S`<span class="chip register-chip">
                ◆ ${this.register}
                <button
                  type="button"
                  class="remove"
                  aria-label=${this.t("remove")}
                  @click=${() => this.dispatchEvent(new CustomEvent(kn))}
                >
                  ×
                </button>
              </span>` : w}
        ${n.map(({ value: e, label: t }) => S`<span class="chip" title=${e.id}>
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
			this.choose([]), this.register && this.dispatchEvent(new CustomEvent(kn));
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
		return S`<div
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
      ${r ? S`<div class="panel">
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
                ${s.length > 0 ? s.map(({ value: e, label: t, data: n }, r) => S`${s[r - 1]?.value.bus === e.bus ? w : S`<div class="bus-title">
                                  ${e.bus.toUpperCase()}
                                </div>`}${n ? this.renderValue(e, t) : this.renderMissing(e, t)}`) : S`<span class="muted">${this.t("no_match")}</span>`}
              </div>
            </div>` : w}
    </div>`;
	}
	renderValue(e, t) {
		return S`<label class="value" title=${e.id}>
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
		return S`<label class="value missing">
      <input type="checkbox" disabled />
      ${t}
      <span class="reason"
        >(${this.t(e.disabled ? "entity_disabled" : "no_data")})</span
      >
    </label>`;
	}
};
j([O({ attribute: !1 })], J.prototype, "hass", void 0), j([O({ attribute: !1 })], J.prototype, "store", void 0), j([O({ attribute: !1 })], J.prototype, "selected", void 0), j([O({ attribute: !1 })], J.prototype, "extra", void 0), j([O({ attribute: !1 })], J.prototype, "below", void 0), j([O({ attribute: !1 })], J.prototype, "register", void 0), j([k()], J.prototype, "openGroup", void 0), j([k()], J.prototype, "filters", void 0);
var An = o`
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
customElements.get("daikin-value-picker") || customElements.define("daikin-value-picker", J);
// src/charts.ts
var jn = ["state-history-charts"];
async function Mn(e) {
	let t = document.createElement("partial-panel-resolver"), n = Object.fromEntries(e.map((e) => [e, {
		component_name: e,
		url_path: e
	}])), r = t?._getRoutes?.(n)?.routes ?? {};
	await Promise.all(e.map((e) => r[e]?.load?.()));
}
function Nn() {
	return jn.filter((e) => !customElements.get(e));
}
async function Pn(e = 1e4, t = window) {
	if (Nn().length === 0) return [];
	try {
		await Mn(["history"]), Nn().length > 0 && (await t.loadCardHelpers?.())?.createCardElement({
			type: "history-graph",
			entities: []
		});
		let n = Nn();
		await Promise.race([Promise.all(n.map((e) => customElements.whenDefined(e))), new Promise((t) => setTimeout(t, e))]);
	} catch (e) {
		console.warn("Daikin debugger: loading the charts failed", e);
	}
	return Nn();
}
function Fn(e) {
	return `${e.kind === "binary" ? "binary_sensor" : "sensor"}.daikin_log_${`${e.bus}_${e.key}`.toLowerCase().replace(/\W/g, "_")}`;
}
function In(e, t, n) {
	let r = {
		line: [],
		timeline: []
	};
	for (let i of e) {
		let e = t[i.id];
		if (!e) continue;
		let a = Fn(i), o = n.label(i);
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
function Ln(e) {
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
var Rn = "daikin_heat_pump_control.charts";
function zn(e = localStorage) {
	try {
		let t = JSON.parse(e.getItem("daikin_heat_pump_control.charts") ?? "{}")?.selected;
		return Array.isArray(t) ? t.filter((e) => typeof e == "string") : [];
	} catch {
		return [];
	}
}
function Bn(e) {
	try {
		localStorage.setItem(Rn, JSON.stringify({ selected: e }));
	} catch {}
}
var Y = class extends D {
	constructor(...e) {
		super(...e), this.selected = zn(), this.registerOpen = _n().open, this.observed = /* @__PURE__ */ new WeakSet(), this.request = 0, this.askedAt = 0, this.stateSubscribers = /* @__PURE__ */ new Set();
	}
	get language() {
		return M(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return N(this.language, `charts.${e}`);
	}
	connectedCallback() {
		super.connectedCallback(), this.missing === void 0 && Pn().then((e) => {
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
		return this.register ? Fn(this.register.value) : void 0;
	}
	markRegister() {
		let e = this.registerEntity;
		if (e) for (let t of this.shadowRoot?.querySelectorAll(".main state-history-charts") ?? []) {
			mn(t, e);
			let n = t.shadowRoot;
			n && !this.observed.has(n) && (this.observed.add(n), new MutationObserver(() => {
				let e = this.registerEntity;
				e && mn(t, e);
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
			label: (t) => t.bus === "register" ? `◆ ${t.key}` : `${e(t.name) || t.key} (${t.bus.toUpperCase()})`,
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
				type: `${H}/debug/series/get`,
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
		let n = e.length ? In(e, t, this.texts()) : void 0, r = this.registerEntity, i = n && r ? fn(n, r) : { main: n };
		this.history = i.main, this.registerHistory = i.register;
		let a = this.chartStates;
		for (let e of this.stateSubscribers) e(a);
	}
	choose(e) {
		this.selected = e, Bn(e);
	}
	get chartStates() {
		return {
			...this.hass?.states ?? {},
			...this.history ? Ln(this.history) : {},
			...this.registerHistory ? Ln(this.registerHistory) : {}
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
		if (this.missing === void 0) return S`<p class="note">${this.t("loading")}</p>`;
		if (this.missing.length > 0) return S`<p class="note">
        ${this.t("unavailable")} (${this.missing.join(", ")})
      </p>`;
		if (this.error) return S`<p class="note">${this.t("error")}</p>`;
		if (!this.history && !this.registerHistory) return S`<p class="note">${this.t("choose")}</p>`;
		let e = this.answer ?? this.range, t = (t) => S`<state-history-charts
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
		return S`<div
      class="charts"
      @context-request=${(e) => this.onContextRequest(e)}
    >
      ${this.registerHistory ? S`<div class="register-chart">
              ${t(this.registerHistory)}
            </div>` : w}
      ${this.history ? S`<div class="main">${t(this.history)}</div>` : w}
    </div>`;
	}
	render() {
		return this.store ? this.store.values.length === 0 ? S`<p class="note">${this.t("empty")}</p>` : S`<daikin-value-picker
        .hass=${this.hass}
        .store=${this.store}
        .selected=${this.selected}
        .register=${this.register?.value.key}
        .extra=${S`<button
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
        .below=${S`<daikin-register-area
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
      ${this.renderCharts()}` : S`<p class="note">${this.t("loading")}</p>`;
	}
	static {
		this.styles = [An, o`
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
j([O({ attribute: !1 })], Y.prototype, "hass", void 0), j([O({ attribute: !1 })], Y.prototype, "store", void 0), j([O({ attribute: !1 })], Y.prototype, "range", void 0), j([k()], Y.prototype, "selected", void 0), j([k()], Y.prototype, "missing", void 0), j([k()], Y.prototype, "error", void 0), j([k()], Y.prototype, "history", void 0), j([k()], Y.prototype, "answer", void 0), j([k()], Y.prototype, "register", void 0), j([k()], Y.prototype, "registerHistory", void 0), j([k()], Y.prototype, "registerOpen", void 0);
// src/debugger.ts
var Vn = (e, t = 2) => String(e).padStart(t, "0");
function Hn(e) {
	let t = new Date(e);
	return `${Vn(t.getHours())}:${Vn(t.getMinutes())}:${Vn(t.getSeconds())}.${Vn(t.getMilliseconds(), 3)}`;
}
function Un(e, t) {
	let n = t.key ?? (t.register === void 0 ? "" : `0x${t.register}`);
	return N(e, `debugger.event_${t.kind}`).replace("{target}", n).replace("{count}", String(t.count ?? "")).replace(/[:\s]+$/, "");
}
function Wn(e, t, n = () => "") {
	let r = [
		Hn(e.time),
		`[${e.esp}]`,
		e.bus.toUpperCase().padEnd(4),
		e.dir === "event" ? "--" : e.dir.toUpperCase()
	];
	e.can_id !== void 0 && r.push(e.can_id), e.data !== void 0 && r.push(e.data);
	let i = r.join(" ");
	for (let t of e.values ?? []) {
		let e = t.name && n(t.name) || t.key;
		i += ` | ${e}: ${t.value}${t.unconfirmed ? " (?)" : ""}`;
	}
	return e.event && (i += ` | ${Un(t, e.event)}`), i;
}
function Gn(e) {
	let t = e.event?.kind;
	return t !== void 0 && t !== "detection" && t !== "unknown" && !t.startsWith("survey_");
}
function Kn(e, t) {
	let n = (e) => N(t, `debugger.${e}`);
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
var qn = "daikin_heat_pump_control.debugger", Jn = {
	can: !0,
	uart: !0,
	calc: !0,
	newestFirst: !0,
	tab: "charts",
	span: Cn
};
function Yn(e = localStorage) {
	let t = {};
	try {
		let n = JSON.parse(e.getItem("daikin_heat_pump_control.debugger") ?? "{}");
		n && typeof n == "object" && (t = n);
	} catch {}
	let n = (e) => typeof t[e] == "boolean" ? t[e] : Jn[e];
	return {
		can: n("can"),
		uart: n("uart"),
		calc: n("calc"),
		newestFirst: n("newestFirst"),
		tab: t.tab === "log" ? "log" : "charts",
		span: t.span === null ? null : typeof t.span == "number" && Sn.includes(t.span) ? t.span : Cn
	};
}
function Xn(e, t = localStorage) {
	try {
		t.setItem(qn, JSON.stringify(e));
	} catch {}
}
async function Zn(e) {
	let t = new Uint8Array(await e.slice(0, 2).arrayBuffer());
	if (t[0] === 31 && t[1] === 139) return e;
	let n = e.stream().pipeThrough(new CompressionStream("gzip"));
	return new Response(n).blob();
}
function Qn(e) {
	return `line ${e.dir}${Gn(e) ? " warning" : ""}`;
}
var X = class extends D {
	constructor(...e) {
		super(...e), this.narrow = !1, this.settings = Yn(), this.buses = [], this.dev = !1, this.notLoaded = !1, this.show = {
			can: this.settings.can,
			uart: this.settings.uart
		}, this.newestFirst = this.settings.newestFirst, this.calc = this.settings.calc, this.tab = this.settings.tab, this.filter = "", this.span = this.settings.span ?? void 0, this.heldByScroll = !1, this.heldLines = 0, this.lines = [], this.moreOlder = !1, this.loadingLines = !1, this.copied = !1, this.started = !1, this.loadRequest = 0, this.ownScroll = !1, this.loadInfo = async () => {
			if (this.hass) try {
				let e = await this.hass.callWS({ type: `${H}/debug/info` });
				this.buses = e.buses, this.dev = e.dev === !0, this.notLoaded = !1;
			} catch {
				this.notLoaded = !0;
			}
		}, this.follow = () => {
			this.end = void 0, this.heldByScroll = !1, this.loadedKey = void 0;
		}, this.entityName = (e) => this.hass?.localize?.(e) ?? "";
	}
	get language() {
		return M(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return N(this.language, `debugger.${e}`);
	}
	connectedCallback() {
		super.connectedCallback(), this.started && this.subscribeStore();
	}
	disconnectedCallback() {
		super.disconnectedCallback(), this.unsubscribeStore?.then((e) => e?.()), this.unsubscribeStore = void 0, this.stopLines();
	}
	willUpdate(e) {
		e.has("hass") && this.hass && !this.started && (this.started = !0, this.hass.loadBackendTranslation?.("entity", H), this.loadInfo(), this.subscribeStore());
	}
	updated() {
		if (this.followLines(), this.tab === "log" && this.loadIfNeeded(), this.range.following && this.list) {
			let e = this.newestFirst ? 0 : this.list.scrollHeight;
			Math.abs(this.list.scrollTop - e) > 1 && (this.ownScroll = !0, this.list.scrollTop = e);
		}
	}
	subscribeStore() {
		this.hass && !this.unsubscribeStore && (this.unsubscribeStore = this.hass.connection.subscribeMessage((e) => this.onStore(e), { type: `${H}/debug/store/subscribe` }).catch((e) => {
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
		}, Xn(this.settings);
	}
	get range() {
		return En(this.store, this.span, this.end);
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
				type: `${H}/debug/lines`,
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
			type: `${H}/debug/lines/subscribe`,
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
			text: Wn(e, this.language, this.entityName)
		}));
		return this.newestFirst ? e.reverse() : e;
	}
	get head() {
		return Kn(this.store?.device, this.language);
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
		let t = N(this.language, `debugger.store_error_${e}`);
		return t.startsWith("debugger.") ? this.t("store_error_failed").replace("{code}", e) : t;
	}
	record(e) {
		this.call({
			type: `${H}/debug/store/record`,
			on: e
		});
	}
	clear() {
		this.follow(), this.call({ type: `${H}/debug/store/clear` });
	}
	async saveAsRecording() {
		await this.call({ type: `${H}/debug/store/save` }, this.t("saved"));
	}
	async export() {
		if (this.hass) try {
			let e = await this.hass.callWS({
				type: "auth/sign_path",
				path: `/api/${H}/debug/export`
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
				let e = await this.hass.fetchWithAuth(`/api/${H}/debug/import?name=${encodeURIComponent(n.name)}`, {
					method: "POST",
					body: await Zn(n)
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
		if (!e) return w;
		let t = this.importing !== void 0, n = (e) => e === null ? "–" : Dn(e, this.language), r = `${e.lines.toLocaleString(this.language)} ${this.t("source_lines")}${e.first === null ? "" : ` · ${n(e.first)} – ${n(e.last)}`}`, i, a = S``, o;
		if (e.source === "live") i = S`<span class="source-title">${this.t("source_live")}</span>`, a = e.recording ? S`<span class="recording"
              ><span class="dot rec"></span>${this.t("recording_on")}${e.recording_locked ? S` <span class="muted"
                      >(${this.t("recording_locked")})</span
                    >` : w}</span
            >
            <button
              type="button"
              class="record-stop"
              ?disabled=${t || e.recording_locked}
              @click=${() => this.record(!1)}
            >
              ${this.t("recording_stop_button")}
            </button>` : S`<span class="recording"
              ><span class="dot stop"></span>${this.t("recording_off")}</span
            >
            <button
              type="button"
              class="record-start filled"
              ?disabled=${t}
              @click=${() => this.record(!0)}
            >
              ${this.t("recording_start_button")}
            </button>`, o = S`<button
        type="button"
        class="save"
        ?disabled=${t || e.lines === 0 || e.recording_locked}
        title=${this.t("save_title")}
        @click=${this.saveAsRecording}
      >
        ${this.t("save")}
      </button>`;
		else {
			let r = Tn(e.name ?? "");
			i = S`<span class="source-title"
        ><span class="dot file"></span>${e.source === "import" ? this.t("source_import").replace("{file}", e.name ?? "") : this.t("source_recording").replace("{start}", r ? n(r.getTime()) : e.name ?? "")}</span
      >`, o = S`<button
        type="button"
        class="live-again filled"
        ?disabled=${t}
        @click=${this.clear}
      >
        ${this.t("back_to_live")}
      </button>`;
		}
		return S`<div class="card source">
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
          ${e.source === "live" ? S`<button
                  type="button"
                  class="clear"
                  ?disabled=${t}
                  @click=${this.clear}
                >
                  ${this.t("clear")}
                </button>` : w}
        </div>
      </div>
      ${this.importing ? S`<div class="info">
              ${this.t("importing").replace("{file}", this.importing)}
            </div>` : w}
      ${this.notice ? S`<div class="info ${this.notice.kind}">
              ${this.notice.text}
            </div>` : w}`;
	}
	renderTime() {
		let e = this.store;
		if (!e) return w;
		let t = this.range, n = this.span === void 0, r = e.first ?? t.start, i = this.newLines;
		return S`<div class="card time">
      <div class="row">
        <span class="muted">${this.t("time_span")}</span>
        ${Sn.map((e) => S`<button
              type="button"
              class="span ${e === this.span ? "chosen" : ""}"
              @click=${() => this.chooseSpan(e)}
            >
              ${e === void 0 ? this.t("time_whole") : wn(e)}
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
          >${e.first === null ? "–" : `${Dn(t.start, this.language)} – ${Dn(t.end, this.language)}`}</span
        >
        <button
          type="button"
          class="next"
          ?disabled=${t.following}
          @click=${() => n ? this.follow() : this.page(1)}
        >
          ▶
        </button>
        ${t.following && this.isLive ? S`<span class="live">● ${this.t("time_live")}</span>` : w}
        ${!t.following && this.isLive ? S`<span class="held"
                  >⏸
                  ${this.t("time_held").replace("{count}", i.toLocaleString(this.language))}</span
                >
                <button
                  type="button"
                  class="newest filled"
                  @click=${this.follow}
                >
                  ${this.t("time_newest")}
                </button>` : w}
      </div>
    </div>`;
	}
	checkbox(e) {
		let t = this.buses.includes(e) || (this.store?.buses ?? []).includes(e);
		return S`<label class=${t ? "" : "absent"}>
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
		return S`<div class="row filters">
      ${this.tab === "log" ? S`${this.checkbox("can")} ${this.checkbox("uart")}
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
              />` : w}
      ${this.tab === "log" ? S`<label>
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
              </button>` : w}
    </div>`;
	}
	renderLog() {
		let e = this.shown, t = this.range, n = t.start <= (this.store?.first ?? t.start), r = this.moreOlder ? S`<div class="line more" @click=${this.loadOlder}>
          ${this.newestFirst ? "▼" : "▲"} ${this.t("older")}
        </div>` : e.length ? S`<div class="line end">
            ${n ? this.t("start_of_store") : this.t("start_of_span")}
          </div>` : w, i = this.newLines, a = !t.following && this.isLive ? S`<button
            type="button"
            class="jump ${this.newestFirst ? "top" : "bottom"} filled"
            @click=${this.follow}
          >
            ${this.newestFirst ? "▲" : "▼"} ${this.t("time_newest")}
            (${i.toLocaleString(this.language)})
          </button>` : w, o = e.length ? e.map(({ line: e, text: t }) => S`<div class=${Qn(e)}>${t}</div>`) : S`<div class="empty">
          ${this.loadingLines ? this.t("loading") : this.t("empty")}
        </div>`;
		return S`<div class="head">
        ${this.head.map((e) => S`<div class="line device">${e}</div>`)}
      </div>
      <div class="status">
        ${this.t("lines_loaded").replace("{count}", e.length.toLocaleString(this.language))}
      </div>
      <div class="listwrap">
        ${a}
        <div class="list" @scroll=${this.onScroll}>
          ${this.newestFirst ? S`${o}${r}` : S`${r}${o}`}
        </div>
      </div>`;
	}
	render() {
		let e = this.store;
		return S`
      <div class="toolbar">
        <ha-menu-button
          .hass=${this.hass}
          .narrow=${this.narrow}
        ></ha-menu-button>
        <div class="title">Daikin Debugger</div>
      </div>
      <div class="page">
        ${this.notLoaded ? S`<p class="note">${this.t("not_loaded")}</p>` : w}
        ${this.storeError ? S`<p class="note">${this.errorText(this.storeError)}</p>` : w}
        ${this.renderSource()} ${this.renderTime()}
        ${e ? S`<div class="card views">
                <div class="tabs">
                  ${["charts", "log"].map((e) => S`<button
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
                ${this.tab === "log" ? this.renderLog() : S`<daikin-debugger-charts
                        .hass=${this.hass}
                        .store=${e}
                        .range=${this.range}
                      ></daikin-debugger-charts>`}
              </div>` : w}
        <daikin-debugger-recordings
          .hass=${this.hass}
          .loaded=${e?.source === "recording" ? e.name ?? void 0 : void 0}
        ></daikin-debugger-recordings>
        ${this.dev && this.buses.includes("can") ? S`<daikin-debugger-can-send
                .hass=${this.hass}
              ></daikin-debugger-can-send>` : w}
      </div>
    `;
	}
	static {
		this.styles = o`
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
  `;
	}
};
j([O({ attribute: !1 })], X.prototype, "hass", void 0), j([O({ type: Boolean })], X.prototype, "narrow", void 0), j([k()], X.prototype, "buses", void 0), j([k()], X.prototype, "dev", void 0), j([k()], X.prototype, "notLoaded", void 0), j([k()], X.prototype, "store", void 0), j([k()], X.prototype, "storeError", void 0), j([k()], X.prototype, "show", void 0), j([k()], X.prototype, "newestFirst", void 0), j([k()], X.prototype, "calc", void 0), j([k()], X.prototype, "tab", void 0), j([k()], X.prototype, "filter", void 0), j([k()], X.prototype, "span", void 0), j([k()], X.prototype, "end", void 0), j([k()], X.prototype, "heldByScroll", void 0), j([k()], X.prototype, "heldLines", void 0), j([k()], X.prototype, "lines", void 0), j([k()], X.prototype, "moreOlder", void 0), j([k()], X.prototype, "loadingLines", void 0), j([k()], X.prototype, "importing", void 0), j([k()], X.prototype, "notice", void 0), j([k()], X.prototype, "copied", void 0), j([ze(".list")], X.prototype, "list", void 0), j([ze(".import-file")], X.prototype, "importFile", void 0);
// src/recordings.ts
var $n = [
	1,
	10,
	30,
	60,
	120,
	300,
	720,
	1440
], er = [
	"hot_water",
	"heating",
	"defrost"
];
function tr(e) {
	return e < 60 ? `${e} min` : `${e / 60} h`;
}
function nr(e) {
	let t = Math.floor(e / 60), n = e % 60;
	return t === 0 ? `${n} min` : n === 0 ? `${t} h` : `${t} h ${n} min`;
}
var rr = "daikin_heat_pump_control.recordings";
function ir(e = localStorage) {
	let t = {};
	try {
		let n = JSON.parse(e.getItem("daikin_heat_pump_control.recordings") ?? "{}");
		n && typeof n == "object" && (t = n);
	} catch {}
	let n = Array.isArray(t.goals) ? er.filter((e) => t.goals.includes(e)) : [...er];
	return {
		open: t.open === !0,
		minutes: $n.includes(t.minutes) ? t.minutes : 1440,
		goals: n
	};
}
function ar(e) {
	try {
		localStorage.setItem(rr, JSON.stringify(e));
	} catch {}
}
var or = (e) => String(e).padStart(2, "0");
function sr(e, t) {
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
function cr(e) {
	let t = Math.max(0, Math.floor(e / 1e3));
	return `${or(Math.floor(t / 3600))}:${or(Math.floor(t / 60) % 60)}:${or(t % 60)}`;
}
function lr(e) {
	return e === null ? "–" : e < 1048576 ? `${(e / 1024).toFixed(0)} kB` : e < 0x40000000 ? `${(e / 1024 / 1024).toFixed(1)} MB` : `${(e / 1024 / 1024 / 1024).toFixed(1)} GB`;
}
var Z = class extends D {
	constructor(...e) {
		super(...e), this.open = ir().open, this.minutes = ir().minutes, this.goals = ir().goals, this.now = Date.now();
	}
	get language() {
		return M(this.hass?.locale?.language ?? this.hass?.language);
	}
	t(e) {
		return N(this.language, `debugger.recording_${e}`);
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
		}, { type: `${H}/debug/recordings/subscribe` }).catch(() => void 0));
	}
	saveSection() {
		ar({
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
			type: `${H}/debug/recording/start`,
			minutes: this.minutes,
			goals: this.goals
		});
	}
	async stop() {
		await this.call({ type: `${H}/debug/recording/stop` });
	}
	master(e) {
		return e === void 0 ? "–" : N(this.language, e ? "debugger.yes" : "debugger.no");
	}
	async download(e) {
		if (this.hass) {
			this.error = void 0;
			try {
				let t = await this.hass.callWS({
					type: "auth/sign_path",
					path: `/api/${H}/recordings/${e.id}`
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
					type: `${H}/debug/store/load`,
					recording_id: e.id
				});
			} catch {
				this.error = this.t("load_error");
			}
		}
	}
	async delete(e) {
		window.confirm(this.t("delete_confirm").replace("{start}", this.time(e.started))) && await this.call({
			type: `${H}/debug/recording/delete`,
			recording_id: e.id
		});
	}
	time(e) {
		return sr(e, this.language);
	}
	get elapsed() {
		let e = this.recordings?.active;
		return e ? cr(this.now - Date.parse(e.started)) : "";
	}
	renderActive(e) {
		return S`<tr class="active">
      <td>${this.time(e.started)}</td>
      <td>${this.elapsed}</td>
      <td>${e.lines.toLocaleString(this.language)}</td>
      <td>–</td>
      <td class="state">
        ${this.t("running").replace("{end}", this.time(e.ends))}
        ${e.survey ? S`<br />${this.t("survey").replace("{progress}", String(e.survey.progress)).replace("{total}", String(e.survey.total))}` : w}
        ${e.extra?.registers.length ? S`<br />${this.t("extra").replace("{count}", String(e.extra.registers.length))}` : w}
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
		let t = (e) => e === "done" ? "✔" : e === "not_needed" ? "–" : e === "running" ? "●" : "◻", n = (e, n) => S`<li class="goal ${e}">${t(e)} ${n}</li>`, r = e.heating === "done" ? this.t("goal_heating") : this.t("goal_heating_progress").replace("{minutes}", String(e.heating_minutes ?? 0));
		return S`<ul class="goals">
      ${e.hot_water ? n(e.hot_water, this.t("goal_hot_water")) : w}
      ${e.heating ? n(e.heating, r) : w}
      ${e.defrost ? n(e.defrost, e.defrost === "not_needed" ? this.t("goal_defrost_not_needed") : this.t("goal_defrost")) : w}
      ${e.complete ? S`<li class="goal done">${this.t("goal_complete")}</li>` : w}
    </ul>`;
	}
	contents(e) {
		if (!e) return "–";
		let t = (e, t, n) => this.t(e).replace("{count}", String(t)).replace("{duration}", nr(n));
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
		return S`<div class="list-title">
        ${this.t("list").replace("{count}", String(t.length + +!!n))}
      </div>
      ${t.length === 0 && !n ? S`<p class="empty">${this.t("empty")}</p>` : S`<table>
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
                ${n ? this.renderActive(n) : w}
                ${t.map((e) => S`<tr class=${e.id === this.loaded ? "loaded" : ""}>
                      <td>${this.time(e.started)}</td>
                      <td>
                        ${e.ended ? cr(Date.parse(e.ended) - Date.parse(e.started)) : "–"}
                      </td>
                      <td>${e.lines.toLocaleString(this.language)}</td>
                      <td>${lr(e.size)}</td>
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
		return e ? S`<p class="disk">
        ${this.t("disk").replace("{free}", lr(e.free)).replace("{total}", lr(e.total)).replace("{recordings}", lr(e.recordings))}
      </p>
      ${this.diskFull ? S`<p class="warning disk-full">
              ${this.t("disk_full").replace("{min}", lr(e.min_free))}
            </p>` : w}` : w;
	}
	render() {
		let e = this.recordings?.active;
		return S`
      <button
        type="button"
        class="section ${e ? "running" : ""}"
        @click=${this.toggleOpen}
      >
        ${this.open ? "▾" : "▸"} ${this.t("title")}
        ${e ? S` · ● ${this.elapsed}` : w}
      </button>
      ${this.open ? S`<fieldset>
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
                    ${$n.map((e) => S`<option
                          value=${e}
                          ?selected=${e === this.minutes}
                        >
                          ${tr(e)}
                        </option>`)}
                  </select>
                </label>
                <span class="goal-choice">
                  ${this.t("goals")}
                  ${er.map((t) => S`<label>
                        <input
                          type="checkbox"
                          class="goal-${t}"
                          ?disabled=${!!e}
                          .checked=${this.goals.includes(t)}
                          @change=${(e) => {
			let n = e.target.checked;
			this.goals = er.filter((e) => e === t ? n : this.goals.includes(e)), this.saveSection();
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
              ${this.error ? S`<p class="warning error">${this.error}</p>` : w}
              ${this.renderDisk()} ${this.renderList()}
            </fieldset>` : w}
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
j([O({ attribute: !1 })], Z.prototype, "hass", void 0), j([O({ attribute: !1 })], Z.prototype, "loaded", void 0), j([k()], Z.prototype, "open", void 0), j([k()], Z.prototype, "minutes", void 0), j([k()], Z.prototype, "goals", void 0), j([k()], Z.prototype, "recordings", void 0), j([k()], Z.prototype, "now", void 0), j([k()], Z.prototype, "error", void 0);
// src/panel.ts
var ur = "M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z", Q = class extends D {
	constructor(...e) {
		super(...e), this.narrow = !1, this.appearance = {}, this.saveError = !1, this.loaded = !1;
	}
	get language() {
		return M(this.hass?.locale?.language ?? this.hass?.language);
	}
	willUpdate(e) {
		e.has("hass") && this.hass && !this.loaded && (this.loaded = !0, this.loadAppearance());
	}
	async loadAppearance() {
		if (this.hass) try {
			let e = await this.hass.callWS({ type: `${H}/panel_config` });
			this.appearance = e.config;
		} catch {}
	}
	render() {
		let e = (e) => N(this.language, e);
		return S`
      <div class="toolbar">
        <ha-menu-button
          .hass=${this.hass}
          .narrow=${this.narrow}
        ></ha-menu-button>
        <div class="title">${e("panel.title")}</div>
        ${this.hass?.user?.is_admin ? S`<ha-icon-button
                .path=${ur}
                .label=${e("panel.settings")}
                @click=${this.openSettings}
              ></ha-icon-button>` : ""}
      </div>
      <div class="content">
        <daikin-heat-pump-view
          fit
          .hass=${this.hass}
          .appearance=${this.draft ?? this.appearance}
        ></daikin-heat-pump-view>
      </div>
      <dialog @close=${this.closed}>
        <h2>${e("panel.settings")}</h2>
        <p class="note">${e("panel.all_users")}</p>
        ${this.draft === void 0 ? "" : S`<daikin-heat-pump-card-editor
                .hass=${this.hass}
                .config=${this.draft}
                @config-changed=${this.draftChanged}
              ></daikin-heat-pump-card-editor>`}
        ${this.saveError ? S`<p class="error">${e("panel.save_error")}</p>` : ""}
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
				type: `${H}/panel_config/set`,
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
      --daikin-view-height: calc(100dvh - var(--header-height, 56px) - 32px);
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
        --daikin-view-height: calc(100dvh - var(--header-height, 56px));
      }
      .content {
        padding: 0;
      }
    }
  `;
	}
};
j([O({ attribute: !1 })], Q.prototype, "hass", void 0), j([O({ type: Boolean })], Q.prototype, "narrow", void 0), j([k()], Q.prototype, "appearance", void 0), j([k()], Q.prototype, "draft", void 0), j([k()], Q.prototype, "saveError", void 0), j([ze("dialog")], Q.prototype, "dialog", void 0);
// src/main.ts
var $ = (e, t) => {
	customElements.get(e) || customElements.define(e, t);
};
$("daikin-heat-pump-view", U), $(Ye, Ze), $(Xe, st), $("daikin-heat-pump-panel", Q), $("daikin-debugger-panel", X), $("daikin-debugger-recordings", Z), $("daikin-debugger-can-send", W), $("daikin-debugger-charts", Y), $("daikin-register-area", K);
var dr = window;
if (dr.customCards ??= [], !dr.customCards.some((e) => e.type === "daikin-heat-pump-card")) {
	let e = M(document.documentElement.lang || navigator.language);
	dr.customCards.push({
		type: Ye,
		name: N(e, "card.name"),
		description: N(e, "card.description"),
		preview: !0,
		documentationURL: "https://github.com/wrfz/daikin-heat-pump-control"
	});
}
