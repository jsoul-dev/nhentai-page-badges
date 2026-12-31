// ==UserScript==
// @name         nHentai Page Badges
// @namespace    https://github.com/jsoul-dev/nhentai-page-badges
// @version      5.0.1
// @author       jsoul-dev
// @description  Clean page-count badges for nHentai gallery cards — passive, hydration-safe, and rate-limit aware.
// @license      MIT
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTYgMjU2IiB3aWR0aD0iMjU2IiBoZWlnaHQ9IjI1NiI+PHRpdGxlPm5IZW50YWkgUGFnZSBCYWRnZXMgaWNvbjwvdGl0bGU+PHJlY3Qgd2lkdGg9IjI1NiIgaGVpZ2h0PSIyNTYiIHJ4PSI1Ny42IiBmaWxsPSIjMTgxNjFGIi8+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMjQuNTggMjUuMzgpIHNjYWxlKDAuODA4KSI+PHRpdGxlIGlkPSJ0aXRsZSI+bkhlbnRhaSBQYWdlIEJhZGdlcyBzbWFsbC1zaXplIGxvZ28gKGRhcmsgYmFja2dyb3VuZCk8L3RpdGxlPjxnIGlkPSJzeW1ib2wiPjxwYXRoIGZpbGw9IiNGNEY0RjYiIGQ9Ik0gMjAgMTAwIEggNDAgQSA2IDYgMCAwIDEgNDYgMTA2IFYgMTE2IEMgNTMgMTAzIDY1IDk4IDgwIDk4IEMgMTExIDk4IDEzNiAxMjMgMTM2IDE1NiBWIDIzMCBBIDYgNiAwIDAgMSAxMzAgMjM2IEggMTEwIEEgNiA2IDAgMCAxIDEwNCAyMzAgViAxNTYgQSAyOSAyOSAwIDAgMCA0NiAxNTYgViAyMzAgQSA2IDYgMCAwIDEgNDAgMjM2IEggMjAgQSA2IDYgMCAwIDEgMTQgMjMwIFYgMTA2IEEgNiA2IDAgMCAxIDIwIDEwMCBaIi8+PHBhdGggZmlsbD0iI0VEMjU1MyIgZmlsbC1ydWxlPSJldmVub2RkIiBkPSJNIDE0MiAxOCBIIDIxOCBBIDI0IDI0IDAgMCAxIDI0MiA0MiBWIDk2IEEgMjQgMjQgMCAwIDEgMjE4IDEyMCBIIDE0MiBBIDI0IDI0IDAgMCAxIDExOCA5NiBWIDQyIEEgMjQgMjQgMCAwIDEgMTQyIDE4IFogTSAxNDkgMzIgSCAxODggQSAyNiAyNiAwIDAgMSAxODggODQgSCAxNjggViAxMDYgSCAxNDkgWiBNIDE2OCA0OCBIIDE4NiBBIDEwIDEwIDAgMCAxIDE4NiA2OCBIIDE2OCBaIi8+PC9nPjwvZz48L3N2Zz4=
// @homepage     https://github.com/jsoul-dev/nhentai-page-badges#readme
// @homepageURL  https://github.com/jsoul-dev/nhentai-page-badges
// @source       https://github.com/jsoul-dev/nhentai-page-badges.git
// @supportURL   https://github.com/jsoul-dev/nhentai-page-badges/issues
// @match        https://nhentai.net/*
// @grant        none
// @run-at       document-start
// @noframes
// @updateURL    https://jsoul-dev.github.io/nhentai-page-badges/install.meta.js
// @downloadURL  https://jsoul-dev.github.io/nhentai-page-badges/install.user.js
// ==/UserScript==

(function() {
	"use strict";
	var SELECTORS = {
		gallery: ".gallery",
		cover: "a.cover",
		sveltekitFetchedScript: "script[data-sveltekit-fetched]"
	};
	var UI_IDS = {
		badgeClass: "nhpc-page-count",
		styleId: "nhpc-page-count-style"
	};
	var API_MATCHERS = {
		pathPrefixes: [
			"/api/v2/",
			"/api/gallery/",
			"/api/galleries/"
		],
		ignoredPrefixes: [
			"/api/v2/config",
			"/api/v2/zones",
			"/api/v2/notifications"
		],
		dataJsonSuffix: "/__data.json"
	};
	var STORAGE_KEYS = {
		pageCache: "nhpc_page_count_cache_v40",
		routeCache: "nhpc_page_count_route_cache_v40",
		rateLimit: "nhpc_rate_limit_v1"
	};
	var CACHE_LIMITS = {
		pageTtlMs: 12096e5,
		pageMaxEntries: 2e3,
		pageTouchSkipMs: 6e4,
		pageSaveDebounceMs: 300,
		routeTtlMs: 6e5,
		routeMaxEntries: 100,
		maxReasonablePages: 1e5
	};
	var NETWORK_LIMITS = {
		requestWindowMs: 6e4,
		maxRequestsPerWindow: 6,
		minHtmlRequestIntervalMs: 5e3,
		navigationDelayMs: 900,
		recentApiActivityGraceMs: 1200,
		requestTimeoutMs: 15e3,
		maxAttemptsPerRoute: 2,
		rateLimitPauseBaseMs: 6e4,
		rateLimitPauseMaxMs: 6e5,
		errorPauseBaseMs: 15e3
	};
	var GALLERY_HREF_RE = /\/g\/(\d+)/;
	var GALLERY_DETAIL_PATH_RE = /^\/g\/(\d+)\/?$/;
	var DIGITS_RE = /^[1-9]\d*$/;
	function isValidPages(pages) {
		return Number.isInteger(pages) && pages > 0 && pages <= CACHE_LIMITS.maxReasonablePages;
	}
	function parsePageCache(raw, now) {
		if (!raw) return {};
		try {
			const parsed = JSON.parse(raw);
			if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
			const clean = {};
			for (const [id, entry] of Object.entries(parsed)) {
				if (!DIGITS_RE.test(id) || !entry || typeof entry !== "object") continue;
				const record = entry;
				const pages = Number(record.pages);
				const ts = Number(record.ts);
				if (isValidPages(pages) && Number.isFinite(ts) && now - ts < CACHE_LIMITS.pageTtlMs) clean[id] = {
					pages,
					ts
				};
			}
			return clean;
		} catch {
			return {};
		}
	}
	function trimEntries(record, now) {
		const fresh = Object.entries(record).filter(([, entry]) => now - entry.ts < CACHE_LIMITS.pageTtlMs).sort((a, b) => b[1].ts - a[1].ts).slice(0, CACHE_LIMITS.pageMaxEntries);
		return Object.fromEntries(fresh);
	}
	var pageCache = new class PageCache {
		storage;
		now;
		listeners = new Set();
		dirtyIds = new Set();
		entries;
		saveTimer = null;
		constructor(storage, now = Date.now) {
			this.storage = storage === void 0 ? PageCache.resolveDefaultStorage() : storage;
			this.now = now;
			this.entries = this.readFromStorage();
		}
		static resolveDefaultStorage() {
			try {
				return typeof localStorage !== "undefined" ? localStorage : null;
			} catch {
				return null;
			}
		}
		readFromStorage() {
			if (!this.storage) return {};
			try {
				return parsePageCache(this.storage.getItem(STORAGE_KEYS.pageCache), this.now());
			} catch {
				return {};
			}
		}
		subscribe(listener) {
			this.listeners.add(listener);
			return () => {
				this.listeners.delete(listener);
			};
		}
		emit(updatedIds) {
			if (updatedIds.length === 0) return;
			for (const listener of this.listeners) try {
				listener(updatedIds);
			} catch {}
		}
		get(id) {
			const entry = this.entries[id];
			if (!entry) return null;
			if (!isValidPages(entry.pages) || !Number.isFinite(entry.ts) || this.now() - entry.ts >= CACHE_LIMITS.pageTtlMs) {
				delete this.entries[id];
				return null;
			}
			return entry.pages;
		}
		set(id, pages) {
			const gid = String(id);
			const count = Number(pages);
			if (!DIGITS_RE.test(gid) || !isValidPages(count)) return false;
			const now = this.now();
			const existing = this.entries[gid];
			if (existing && existing.pages === count && Number.isFinite(existing.ts) && now - existing.ts < CACHE_LIMITS.pageTouchSkipMs) return false;
			const changedValue = !existing || existing.pages !== count;
			this.entries[gid] = {
				pages: count,
				ts: now
			};
			this.dirtyIds.add(gid);
			this.scheduleFlush();
			if (changedValue) this.emit([gid]);
			return changedValue;
		}
		setMany(pairs) {
			const now = this.now();
			const changedIds = [];
			let touched = false;
			for (const [rawId, rawPages] of pairs) {
				const gid = String(rawId);
				const count = Number(rawPages);
				if (!DIGITS_RE.test(gid) || !isValidPages(count)) continue;
				const existing = this.entries[gid];
				if (existing && existing.pages === count && Number.isFinite(existing.ts) && now - existing.ts < CACHE_LIMITS.pageTouchSkipMs) continue;
				if (!existing || existing.pages !== count) changedIds.push(gid);
				this.entries[gid] = {
					pages: count,
					ts: now
				};
				this.dirtyIds.add(gid);
				touched = true;
			}
			if (touched) this.scheduleFlush();
			if (changedIds.length > 0) this.emit(changedIds);
			return changedIds.length;
		}
		syncFromRawStorageValue(raw) {
			const incoming = parsePageCache(raw, this.now());
			const changedIds = [];
			for (const [id, entry] of Object.entries(incoming)) {
				const current = this.entries[id];
				if (!current || entry.ts > current.ts) {
					const valueChanged = !current || current.pages !== entry.pages;
					this.entries[id] = entry;
					if (valueChanged) changedIds.push(id);
				}
			}
			if (changedIds.length > 0) this.emit(changedIds);
			return changedIds.length;
		}
		flush() {
			if (this.saveTimer !== null) {
				clearTimeout(this.saveTimer);
				this.saveTimer = null;
			}
			if (!this.storage || this.dirtyIds.size === 0) return;
			const now = this.now();
			const merged = { ...this.readFromStorage() };
			for (const [id, entry] of Object.entries(this.entries)) {
				const existing = merged[id];
				if (!existing || entry.ts >= existing.ts) merged[id] = entry;
			}
			const trimmed = trimEntries(merged, now);
			this.entries = trimmed;
			this.dirtyIds.clear();
			try {
				this.storage.setItem(STORAGE_KEYS.pageCache, JSON.stringify(trimmed));
			} catch {}
		}
		scheduleFlush() {
			if (this.saveTimer !== null) return;
			this.saveTimer = setTimeout(() => {
				this.saveTimer = null;
				this.flush();
			}, CACHE_LIMITS.pageSaveDebounceMs);
		}
	}();
	function initPageCacheCrossTabSync() {
		if (typeof window === "undefined") return;
		window.addEventListener("storage", (event) => {
			if (event.key === STORAGE_KEYS.pageCache) pageCache.syncFromRawStorageValue(event.newValue);
		});
	}
	function harvestDetailPageCount(doc = document, pathname = location.pathname) {
		const match = pathname.match(GALLERY_DETAIL_PATH_RE);
		if (!match) return false;
		const gid = match[1];
		if (pageCache.get(gid) !== null) return false;
		const containers = doc.querySelectorAll(".tag-container");
		for (const container of containers) {
			if (!(container.firstChild?.textContent?.trim().toLowerCase() ?? "").startsWith("pages")) continue;
			const rawCount = container.querySelector(".tag .name, .tag")?.textContent?.trim() ?? "";
			if (DIGITS_RE.test(rawCount)) return pageCache.set(gid, Number(rawCount));
		}
		return false;
	}
	var GALLERY_HINT_KEYS = new Set([
		"media_id",
		"title",
		"english_title",
		"japanese_title",
		"pretty_title",
		"thumbnail",
		"cover",
		"images",
		"upload_date",
		"tags",
		"tag_ids",
		"num_favorites",
		"blacklisted",
		"scanlator",
		"language",
		"lang"
	]);
	function parseGalleryId(value) {
		if (typeof value === "number") return Number.isInteger(value) && value > 0 ? String(value) : null;
		if (typeof value === "string" && DIGITS_RE.test(value)) return value;
		return null;
	}
	function parsePageCount(value) {
		if (typeof value === "number") return Number.isInteger(value) && value > 0 && value <= CACHE_LIMITS.maxReasonablePages ? value : null;
		if (typeof value === "string" && DIGITS_RE.test(value)) {
			const parsed = Number(value);
			return Number.isInteger(parsed) && parsed > 0 && parsed <= CACHE_LIMITS.maxReasonablePages ? parsed : null;
		}
		return null;
	}
	function isPaginationWrapper(obj) {
		return "per_page" in obj || Array.isArray(obj.results) || Array.isArray(obj.result);
	}
	function isLikelyGalleryObject(obj) {
		if (isPaginationWrapper(obj)) return false;
		const keys = Object.keys(obj);
		if (keys.length === 2) return true;
		for (const key of keys) if (GALLERY_HINT_KEYS.has(key)) return true;
		return false;
	}
	function isValidPoolIndex(value, length) {
		return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < length;
	}
	function extractFromDevaluePool(pool, out) {
		const len = pool.length;
		for (let i = 0; i < len; i++) {
			const entry = pool[i];
			if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
			const record = entry;
			if (!("id" in record) || !("num_pages" in record)) continue;
			if ("per_page" in record || "results" in record || "result" in record) continue;
			const idIdx = record.id;
			const pagesIdx = record.num_pages;
			if (!isValidPoolIndex(idIdx, len) || !isValidPoolIndex(pagesIdx, len)) continue;
			if (!isLikelyGalleryObject(record)) continue;
			const gid = parseGalleryId(pool[idIdx]);
			const pages = parsePageCount(pool[pagesIdx]);
			if (gid && pages !== null) out.set(gid, pages);
		}
	}
	function isSvelteKitDataPayload(value) {
		if (!value || typeof value !== "object" || Array.isArray(value)) return false;
		const record = value;
		return record.type === "data" && Array.isArray(record.nodes);
	}
	function extractGalleryCounts(payload) {
		if (!payload || typeof payload !== "object") return [];
		const found = new Map();
		if (isSvelteKitDataPayload(payload)) {
			for (const node of payload.nodes) {
				if (!node || typeof node !== "object" || Array.isArray(node)) continue;
				const nodeRecord = node;
				if (nodeRecord.type !== "data") continue;
				if (Array.isArray(nodeRecord.data)) extractFromDevaluePool(nodeRecord.data, found);
				else if (typeof nodeRecord.data === "string") try {
					const parsed = JSON.parse(nodeRecord.data);
					if (Array.isArray(parsed)) extractFromDevaluePool(parsed, found);
					else for (const [id, pages] of extractGalleryCounts(parsed)) found.set(id, pages);
				} catch {}
			}
			if (found.size > 0) return Array.from(found.entries());
		}
		const seen = new Set();
		const stack = [payload];
		while (stack.length > 0) {
			const current = stack.pop();
			if (!current || typeof current !== "object") continue;
			if (seen.has(current)) continue;
			seen.add(current);
			if (Array.isArray(current)) {
				for (let i = current.length - 1; i >= 0; i--) {
					const item = current[i];
					if (item && typeof item === "object") stack.push(item);
				}
				continue;
			}
			const record = current;
			if ("id" in record && "num_pages" in record && isLikelyGalleryObject(record)) {
				const gid = parseGalleryId(record.id);
				const pages = parsePageCount(record.num_pages);
				if (gid && pages !== null) found.set(gid, pages);
			}
			for (const child of Object.values(record)) if (child && typeof child === "object") stack.push(child);
		}
		return Array.from(found.entries());
	}
	var parsedScripts = new WeakSet();
	function parseFetchedScript(node) {
		if (!(node instanceof HTMLScriptElement)) return false;
		if (!node.hasAttribute("data-sveltekit-fetched")) return false;
		if (parsedScripts.has(node)) return false;
		const raw = node.textContent || "";
		if (!raw.trim()) return false;
		try {
			const outer = JSON.parse(raw);
			if (!outer || typeof outer !== "object") return false;
			let body = outer.body;
			if (typeof body === "string") body = JSON.parse(body);
			if (!body || typeof body !== "object") return false;
			const pairs = extractGalleryCounts(body);
			pageCache.setMany(pairs);
			parsedScripts.add(node);
			return true;
		} catch {
			return false;
		}
	}
	function parseFetchedScriptsFromDocument(root) {
		let count = 0;
		root.querySelectorAll(SELECTORS.sveltekitFetchedScript).forEach((script) => {
			if (parseFetchedScript(script)) count++;
		});
		return count;
	}
	var EMPTY_STATE = {
		requestTimes: [],
		lastRequestAt: 0,
		pausedUntil: 0,
		rateLimitStreak: 0
	};
	function parseRetryAfterMs(headerValue, now = Date.now()) {
		if (!headerValue) return 0;
		const trimmed = headerValue.trim();
		if (!trimmed) return 0;
		if (/^\d+(\.\d+)?$/.test(trimmed)) {
			const seconds = Number(trimmed);
			return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds * 1e3) : 0;
		}
		const targetMs = Date.parse(trimmed);
		if (Number.isFinite(targetMs)) return Math.max(0, targetMs - now);
		return 0;
	}
	function sanitizeState(raw, now) {
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {
			...EMPTY_STATE,
			requestTimes: []
		};
		const record = raw;
		return {
			requestTimes: Array.isArray(record.requestTimes) ? record.requestTimes.map(Number).filter((ts) => Number.isFinite(ts) && ts > 0 && now - ts < NETWORK_LIMITS.requestWindowMs).sort((a, b) => a - b) : [],
			lastRequestAt: typeof record.lastRequestAt === "number" && Number.isFinite(record.lastRequestAt) ? record.lastRequestAt : 0,
			pausedUntil: typeof record.pausedUntil === "number" && Number.isFinite(record.pausedUntil) ? record.pausedUntil : 0,
			rateLimitStreak: typeof record.rateLimitStreak === "number" && Number.isInteger(record.rateLimitStreak) && record.rateLimitStreak > 0 ? record.rateLimitStreak : 0
		};
	}
	var rateLimiter = new class CrossTabRateLimiter {
		storage;
		now;
		fallbackState = {
			...EMPTY_STATE,
			requestTimes: []
		};
		constructor(storage, now = Date.now) {
			this.storage = storage === void 0 ? CrossTabRateLimiter.resolveDefaultStorage() : storage;
			this.now = now;
		}
		static resolveDefaultStorage() {
			try {
				return typeof localStorage !== "undefined" ? localStorage : null;
			} catch {
				return null;
			}
		}
		readState() {
			const now = this.now();
			if (!this.storage) {
				this.fallbackState = sanitizeState(this.fallbackState, now);
				return this.fallbackState;
			}
			try {
				const raw = this.storage.getItem(STORAGE_KEYS.rateLimit);
				const state = raw ? sanitizeState(JSON.parse(raw), now) : {
					...EMPTY_STATE,
					requestTimes: []
				};
				this.fallbackState = state;
				return state;
			} catch {
				this.fallbackState = sanitizeState(this.fallbackState, now);
				return this.fallbackState;
			}
		}
		writeState(state) {
			this.fallbackState = state;
			if (!this.storage) return;
			try {
				this.storage.setItem(STORAGE_KEYS.rateLimit, JSON.stringify(state));
			} catch {}
		}
		getDelayMs() {
			const now = this.now();
			const state = this.readState();
			let wait = Math.max(state.lastRequestAt + NETWORK_LIMITS.minHtmlRequestIntervalMs - now, state.pausedUntil - now, 0);
			if (state.requestTimes.length >= NETWORK_LIMITS.maxRequestsPerWindow) wait = Math.max(wait, state.requestTimes[0] + NETWORK_LIMITS.requestWindowMs - now);
			return wait;
		}
		recordRequest() {
			const now = this.now();
			const state = this.readState();
			state.lastRequestAt = now;
			state.requestTimes.push(now);
			this.writeState(state);
		}
		recordSuccess() {
			const state = this.readState();
			if (state.rateLimitStreak === 0) return;
			state.rateLimitStreak = 0;
			this.writeState(state);
		}
		recordFailure(status, attempt, retryAfterHeader) {
			const now = this.now();
			const state = this.readState();
			if (status === 429 || status === 403) {
				const nextStreak = state.rateLimitStreak + 1;
				const exponentialPause = Math.min(NETWORK_LIMITS.rateLimitPauseBaseMs * 2 ** (nextStreak - 1), NETWORK_LIMITS.rateLimitPauseMaxMs);
				const requested = parseRetryAfterMs(retryAfterHeader, now);
				const pauseDuration = Math.min(Math.max(requested, exponentialPause), NETWORK_LIMITS.rateLimitPauseMaxMs);
				state.rateLimitStreak = nextStreak;
				state.pausedUntil = Math.max(state.pausedUntil, now + pauseDuration);
				this.writeState(state);
				return Math.max(0, state.pausedUntil - now);
			}
			const pauseDuration = NETWORK_LIMITS.errorPauseBaseMs * Math.max(1, attempt);
			state.pausedUntil = Math.max(state.pausedUntil, now + pauseDuration);
			this.writeState(state);
			return Math.max(0, state.pausedUntil - now);
		}
		observeExternalRateLimit(status, retryAfterHeader) {
			if (status !== 429 && status !== 403) return;
			this.recordFailure(status, 1, retryAfterHeader);
		}
	}();
	var HOOKED_FLAG = "__nhpcHooked";
	var lastApiActivityAt = 0;
	var onDataIngestedCallback = null;
	function getLastApiActivityAt() {
		return lastApiActivityAt;
	}
	function setOnDataIngested(cb) {
		onDataIngestedCallback = cb;
	}
	function isTrackedResponseUrl(rawUrl, origin = location.origin) {
		if (!rawUrl) return false;
		try {
			const parsed = new URL(rawUrl, origin);
			if (parsed.origin !== origin) return false;
			const { pathname } = parsed;
			if (pathname.endsWith(API_MATCHERS.dataJsonSuffix)) return true;
			for (const ignored of API_MATCHERS.ignoredPrefixes) if (pathname === ignored || pathname.startsWith(`${ignored}/`)) return false;
			for (const prefix of API_MATCHERS.pathPrefixes) if (pathname.startsWith(prefix)) return true;
			return false;
		} catch {
			return false;
		}
	}
	function ingestPayload(body) {
		if (!body || typeof body !== "object") return;
		lastApiActivityAt = Date.now();
		const pairs = extractGalleryCounts(body);
		if (pairs.length > 0) {
			pageCache.setMany(pairs);
			onDataIngestedCallback?.();
		}
	}
	function observeResponseMeta(response) {
		lastApiActivityAt = Date.now();
		if (response.status === 429 || response.status === 403) rateLimiter.observeExternalRateLimit(response.status, response.headers?.get("Retry-After"));
	}
	function installResponseHooks() {
		if (typeof Response === "undefined") return;
		const proto = Response.prototype;
		const nativeJson = proto.json;
		const nativeText = proto.text;
		if (typeof nativeJson !== "function" || typeof nativeText !== "function" || nativeJson[HOOKED_FLAG]) return;
		const ignore = () => {};
		const hookedJson = function json(...args) {
			const result = nativeJson.apply(this, args);
			try {
				if (isTrackedResponseUrl(this.url)) {
					observeResponseMeta(this);
					result.then(ingestPayload, ignore);
				}
			} catch {}
			return result;
		};
		const hookedText = function text(...args) {
			const result = nativeText.apply(this, args);
			try {
				if (isTrackedResponseUrl(this.url)) {
					observeResponseMeta(this);
					result.then((raw) => {
						if (!raw) return;
						try {
							ingestPayload(JSON.parse(raw));
						} catch {}
					}, ignore);
				}
			} catch {}
			return result;
		};
		hookedJson[HOOKED_FLAG] = true;
		hookedText[HOOKED_FLAG] = true;
		proto.json = hookedJson;
		proto.text = hookedText;
	}
	function normalizeRouteUrl(url) {
		try {
			const parsed = new URL(url);
			return `${parsed.origin}${parsed.pathname}${parsed.search}`;
		} catch {
			const hashIdx = url.indexOf("#");
			return hashIdx >= 0 ? url.slice(0, hashIdx) : url;
		}
	}
	function loadRouteRecord(storage) {
		if (!storage) return {};
		try {
			const raw = storage.getItem(STORAGE_KEYS.routeCache);
			if (!raw) return {};
			const parsed = JSON.parse(raw);
			if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
			const clean = {};
			for (const [key, value] of Object.entries(parsed)) {
				const ts = Number(value);
				if (Number.isFinite(ts) && ts > 0) clean[normalizeRouteUrl(key)] = Math.max(clean[normalizeRouteUrl(key)] || 0, ts);
			}
			return clean;
		} catch {
			return {};
		}
	}
	var routeCache = new class RouteCache {
		storage;
		now;
		routes;
		constructor(storage, now = Date.now) {
			this.storage = storage === void 0 ? RouteCache.resolveDefaultStorage() : storage;
			this.now = now;
			this.routes = loadRouteRecord(this.storage);
		}
		static resolveDefaultStorage() {
			try {
				return typeof sessionStorage !== "undefined" ? sessionStorage : null;
			} catch {
				return null;
			}
		}
		wasRecentlyFetched(url) {
			const key = normalizeRouteUrl(url);
			const ts = this.routes[key] || 0;
			return ts > 0 && this.now() - ts < CACHE_LIMITS.routeTtlMs;
		}
		markFetched(url) {
			const key = normalizeRouteUrl(url);
			this.routes[key] = this.now();
			const trimmed = Object.entries(this.routes).sort((a, b) => b[1] - a[1]).slice(0, CACHE_LIMITS.routeMaxEntries);
			this.routes = Object.fromEntries(trimmed);
			if (!this.storage) return;
			try {
				this.storage.setItem(STORAGE_KEYS.routeCache, JSON.stringify(this.routes));
			} catch {}
		}
	}();
	var routeAttempts = new Map();
	var inFlightPromise = null;
	var fallbackTimer = null;
	var deps = null;
	function configureRouteFallback(nextDeps) {
		deps = nextDeps;
	}
	function handleFailure(normalizedUrl, attempt, response) {
		const status = response?.status ?? 0;
		const retryAfter = response?.headers?.get("Retry-After");
		const waitMs = rateLimiter.recordFailure(status, attempt, retryAfter);
		if (attempt >= NETWORK_LIMITS.maxAttemptsPerRoute) {
			routeCache.markFetched(normalizedUrl);
			routeAttempts.delete(normalizedUrl);
			return;
		}
		scheduleRouteFallback(waitMs + 100);
	}
	async function requestRouteHtml(rawUrl, normalizedUrl, attempt) {
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), NETWORK_LIMITS.requestTimeoutMs);
		let response = null;
		try {
			response = await fetch(rawUrl, {
				method: "GET",
				credentials: "same-origin",
				cache: "force-cache",
				redirect: "follow",
				signal: controller.signal,
				headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" }
			});
			if (response.ok) {
				const html = await response.text();
				parseFetchedScriptsFromDocument(new DOMParser().parseFromString(html, "text/html"));
				routeCache.markFetched(normalizedUrl);
				routeAttempts.delete(normalizedUrl);
				rateLimiter.recordSuccess();
				deps?.scheduleApply();
				return;
			}
		} catch {
			response = null;
		} finally {
			clearTimeout(timeout);
		}
		handleFailure(normalizedUrl, attempt, response);
	}
	async function attemptFallbackFetch() {
		if (!deps) return;
		if (document.hidden) return;
		const rawUrl = location.href;
		const normalizedUrl = normalizeRouteUrl(rawUrl);
		if (routeCache.wasRecentlyFetched(normalizedUrl) || !deps.hasMissingCounts()) return;
		if (document.readyState === "loading") {
			scheduleRouteFallback();
			return;
		}
		const sinceLastApi = Date.now() - getLastApiActivityAt();
		if (sinceLastApi >= 0 && sinceLastApi < NETWORK_LIMITS.recentApiActivityGraceMs) {
			scheduleRouteFallback(NETWORK_LIMITS.recentApiActivityGraceMs - sinceLastApi + 100);
			return;
		}
		if (inFlightPromise) {
			scheduleRouteFallback(NETWORK_LIMITS.minHtmlRequestIntervalMs);
			return;
		}
		const delayMs = rateLimiter.getDelayMs();
		if (delayMs > 0) {
			scheduleRouteFallback(delayMs + 50);
			return;
		}
		const attempt = (routeAttempts.get(normalizedUrl) ?? 0) + 1;
		routeAttempts.set(normalizedUrl, attempt);
		rateLimiter.recordRequest();
		inFlightPromise = requestRouteHtml(rawUrl, normalizedUrl, attempt).finally(() => {
			inFlightPromise = null;
		});
		await inFlightPromise;
	}
	function scheduleRouteFallback(delayMs = NETWORK_LIMITS.navigationDelayMs) {
		if (fallbackTimer !== null) clearTimeout(fallbackTimer);
		fallbackTimer = setTimeout(() => {
			fallbackTimer = null;
			parseFetchedScriptsFromDocument(document);
			harvestDetailPageCount(document);
			deps?.scheduleApply();
			attemptFallbackFetch();
		}, delayMs);
	}
	var badge_default = ".gallery{position:relative!important}.nhpc-page-count{z-index:auto!important;box-sizing:border-box!important;color:#fff!important;letter-spacing:0!important;text-align:center!important;white-space:nowrap!important;text-shadow:0 1px 2px #000000a6!important;pointer-events:none!important;-webkit-user-select:none!important;user-select:none!important;background:#2d2d2dd6!important;border:1px solid #ffffffc7!important;border-radius:3px!important;justify-content:center!important;align-items:center!important;min-width:29px!important;height:23px!important;padding:0 5px!important;font-family:Arial,Helvetica,sans-serif!important;font-size:11px!important;font-weight:600!important;line-height:1!important;display:flex!important;position:absolute!important;top:4px!important;right:4px!important}@media (width<=644px){.nhpc-page-count{min-width:27px!important;height:22px!important;font-size:10px!important;top:3px!important;right:3px!important}}";
	function injectStyles() {
		if (document.getElementById(UI_IDS.styleId)) return;
		const head = document.head;
		if (!head) return;
		const style = document.createElement("style");
		style.id = UI_IDS.styleId;
		style.textContent = badge_default;
		head.appendChild(style);
	}
	var BADGE_DIRECT_CHILD_SELECTOR = `:scope > .${UI_IDS.badgeClass}`;
	var dirtyGalleries = new Set();
	var fullScanPending = false;
	var applyFrame = 0;
	function extractGalleryId(gallery) {
		return (gallery.querySelector(SELECTORS.cover)?.getAttribute("href") ?? "").match(GALLERY_HREF_RE)?.[1] ?? null;
	}
	function hasMissingGalleryCounts() {
		const galleries = document.querySelectorAll(SELECTORS.gallery);
		for (const gallery of galleries) {
			const gid = extractGalleryId(gallery);
			if (gid && pageCache.get(gid) === null) return true;
		}
		return false;
	}
	function createBadge(pages) {
		const badge = document.createElement("span");
		badge.className = UI_IDS.badgeClass;
		badge.textContent = `${pages}P`;
		badge.title = `${pages} pages`;
		badge.setAttribute("aria-label", `${pages} pages`);
		return badge;
	}
	function applyToGallery(gallery) {
		if (!(gallery instanceof HTMLElement)) return;
		if (!gallery.isConnected || !gallery.matches(SELECTORS.gallery)) return;
		const gid = extractGalleryId(gallery);
		const badge = gallery.querySelector(BADGE_DIRECT_CHILD_SELECTOR);
		const pages = gid ? pageCache.get(gid) : null;
		if (pages === null) {
			badge?.remove();
			return;
		}
		const label = `${pages}P`;
		if (badge) {
			if (badge.textContent !== label) {
				badge.textContent = label;
				badge.setAttribute("title", `${pages} pages`);
				badge.setAttribute("aria-label", `${pages} pages`);
			}
			return;
		}
		gallery.appendChild(createBadge(pages));
	}
	function flushApply() {
		applyFrame = 0;
		if (fullScanPending) {
			fullScanPending = false;
			dirtyGalleries.clear();
			document.querySelectorAll(SELECTORS.gallery).forEach(applyToGallery);
			return;
		}
		for (const gallery of dirtyGalleries) applyToGallery(gallery);
		dirtyGalleries.clear();
	}
	function scheduleFullApply() {
		fullScanPending = true;
		if (applyFrame) return;
		applyFrame = requestAnimationFrame(flushApply);
	}
	function scheduleGalleryApply(galleries) {
		let added = false;
		for (const gallery of galleries) {
			dirtyGalleries.add(gallery);
			added = true;
		}
		if (!added || applyFrame) return;
		applyFrame = requestAnimationFrame(flushApply);
	}
	var SVELTE_ANNOUNCER_ID = "svelte-announcer";
	var SVELTE5_EVENT_PROPS = [
		"__click",
		"__submit",
		"__input",
		"__change",
		"__keydown",
		"__pointerdown"
	];
	var POLL_INTERVAL_MS = 50;
	var POST_LOAD_SETTLE_MS = 250;
	var MAX_WAIT_AFTER_DCL_MS = 1800;
	function isSvelteKitPage(doc = document, win = window) {
		for (const key of Object.keys(win)) if (key.startsWith("__sveltekit_")) return true;
		return doc.querySelector("[class*=\"svelte-\"]") !== null;
	}
	function isSvelteHydrationComplete(doc = document) {
		if (doc.getElementById(SVELTE_ANNOUNCER_ID) !== null) return true;
		const candidates = doc.querySelectorAll("button, a, form, input, nav, header");
		const limit = Math.min(candidates.length, 40);
		for (let i = 0; i < limit; i++) {
			const el = candidates[i];
			for (const prop of SVELTE5_EVENT_PROPS) if (prop in el) return true;
		}
		return false;
	}
	function createHydrationGate(onReady) {
		let ready = false;
		let started = false;
		let pollTimer = null;
		let fallbackTimer = null;
		const markReady = () => {
			if (ready) return;
			ready = true;
			if (pollTimer !== null) {
				clearTimeout(pollTimer);
				pollTimer = null;
			}
			if (fallbackTimer !== null) {
				clearTimeout(fallbackTimer);
				fallbackTimer = null;
			}
			requestAnimationFrame(() => {
				onReady();
			});
		};
		const checkNow = () => {
			if (ready || document.readyState === "loading") return;
			if (!isSvelteKitPage() || isSvelteHydrationComplete()) markReady();
		};
		const poll = () => {
			if (ready) return;
			checkNow();
			if (!ready) pollTimer = setTimeout(poll, POLL_INTERVAL_MS);
		};
		const armFallback = () => {
			if (ready) return;
			fallbackTimer = setTimeout(markReady, MAX_WAIT_AFTER_DCL_MS);
			if (document.readyState === "complete") setTimeout(markReady, POST_LOAD_SETTLE_MS);
			else window.addEventListener("load", () => {
				if (!ready) setTimeout(markReady, POST_LOAD_SETTLE_MS);
			}, { once: true });
		};
		const start = () => {
			if (started) return;
			started = true;
			if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => {
				armFallback();
				poll();
			}, { once: true });
			else {
				armFallback();
				poll();
			}
		};
		return {
			isReady: () => ready,
			checkNow,
			start
		};
	}
	var lastRouteUrl = normalizeRouteUrl(location.href);
	var missingCheckScheduled = false;
	var hydrationGate = createHydrationGate(() => {
		injectStyles();
		parseFetchedScriptsFromDocument(document);
		harvestDetailPageCount(document);
		scheduleFullApply();
		scheduleMissingCountCheck();
	});
	function scheduleMissingCountCheck() {
		if (!hydrationGate.isReady() || missingCheckScheduled) return;
		missingCheckScheduled = true;
		requestAnimationFrame(() => {
			missingCheckScheduled = false;
			if (hydrationGate.isReady() && hasMissingGalleryCounts()) scheduleRouteFallback();
		});
	}
	function handleRouteChange() {
		const current = normalizeRouteUrl(location.href);
		if (current === lastRouteUrl) return;
		lastRouteUrl = current;
		harvestDetailPageCount(document);
		if (!hydrationGate.isReady()) return;
		scheduleFullApply();
		scheduleRouteFallback();
	}
	function collectGalleriesFromElement(node, out) {
		if (node instanceof HTMLElement && node.matches(SELECTORS.gallery)) out.add(node);
		const descendants = node.querySelectorAll(SELECTORS.gallery);
		for (const el of descendants) if (el instanceof HTMLElement) out.add(el);
	}
	var observer = new MutationObserver((mutations) => {
		injectStyles();
		handleRouteChange();
		if (!hydrationGate.isReady()) hydrationGate.checkNow();
		const canRender = hydrationGate.isReady();
		const touchedGalleries = new Set();
		let parsedNewScripts = false;
		for (const mutation of mutations) {
			if (mutation.type === "attributes") {
				if (!canRender) continue;
				const target = mutation.target;
				if (mutation.attributeName === "href" && target instanceof HTMLAnchorElement && target.matches(SELECTORS.cover)) {
					const gallery = target.closest(SELECTORS.gallery);
					if (gallery instanceof HTMLElement) touchedGalleries.add(gallery);
				}
				continue;
			}
			if (canRender && mutation.target instanceof HTMLElement) {
				const parentGallery = mutation.target.closest(SELECTORS.gallery);
				if (parentGallery instanceof HTMLElement) touchedGalleries.add(parentGallery);
			}
			for (const node of mutation.addedNodes) {
				if (!(node instanceof Element)) continue;
				if (node.tagName === "SCRIPT") {
					if (parseFetchedScript(node)) parsedNewScripts = true;
					continue;
				}
				if (node.querySelector(SELECTORS.sveltekitFetchedScript)) {
					if (parseFetchedScriptsFromDocument(node) > 0) parsedNewScripts = true;
				}
				if (canRender) collectGalleriesFromElement(node, touchedGalleries);
			}
		}
		if (!canRender) return;
		if (parsedNewScripts) scheduleFullApply();
		else if (touchedGalleries.size > 0) scheduleGalleryApply(touchedGalleries);
		if (parsedNewScripts || touchedGalleries.size > 0) scheduleMissingCountCheck();
	});
	function startObserver() {
		if (!document.documentElement) {
			requestAnimationFrame(startObserver);
			return;
		}
		observer.observe(document.documentElement, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ["href"]
		});
	}
	function attachNavigationListeners() {
		window.addEventListener("popstate", handleRouteChange);
		window.navigation?.addEventListener("navigatesuccess", handleRouteChange);
		document.addEventListener("visibilitychange", () => {
			if (document.hidden || !hydrationGate.isReady()) return;
			parseFetchedScriptsFromDocument(document);
			harvestDetailPageCount(document);
			scheduleFullApply();
			if (hasMissingGalleryCounts()) scheduleRouteFallback(250);
		});
	}
	setOnDataIngested(() => {
		if (hydrationGate.isReady()) scheduleFullApply();
	});
	installResponseHooks();
	configureRouteFallback({
		hasMissingCounts: hasMissingGalleryCounts,
		scheduleApply: () => {
			if (hydrationGate.isReady()) scheduleFullApply();
		}
	});
	pageCache.subscribe(() => {
		if (hydrationGate.isReady()) scheduleFullApply();
	});
	initPageCacheCrossTabSync();
	injectStyles();
	startObserver();
	attachNavigationListeners();
	hydrationGate.start();
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => {
		injectStyles();
		parseFetchedScriptsFromDocument(document);
		harvestDetailPageCount(document);
	}, { once: true });
	else {
		parseFetchedScriptsFromDocument(document);
		harvestDetailPageCount(document);
	}
})();
