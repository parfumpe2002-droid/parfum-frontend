"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const catalogScript = fs.readFileSync(
    path.join(__dirname, "..", "public_html", "js", "productos.js"), "utf8"
);

async function boot(request) {
    const ids = ["catalogGrid", "catalogStatus", "pagination", "q", "category", "gender", "sort", "filterButton"];
    const elements = Object.fromEntries(ids.map(id => [id, {
        id,
        innerHTML: "",
        textContent: "",
        value: id === "sort" ? "destacado,desc" : "",
        listeners: {},
        addEventListener(type, callback) { this.listeners[type] = callback; },
        querySelectorAll() { return []; }
    }]));
    const context = {
        document: {getElementById: id => elements[id]},
        location: {search: "", pathname: "/productos.html"},
        history: {replaceState() {}},
        URLSearchParams,
        PARFUM_CONFIG: {CATALOG_RETRY_ATTEMPTS: 1, CATALOG_RETRY_MS: 15000},
        ParfumAPI: {
            request,
            normalizeList: value => value.content,
            escapeHtml: value => String(value)
        },
        ParfumStore: {favorites: async () => []},
        clearTimeout() {},
        setTimeout() {return 1;},
        console
    };
    vm.runInNewContext(catalogScript, context, {filename: "productos.js"});
    for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
    return elements;
}

test("Si PostgreSQL no responde, no se informa falsamente que no hay perfumes", async () => {
    const elements = await boot(async () => {throw new Error("Neon suspended");});
    assert.match(elements.catalogGrid.innerHTML, /Catálogo temporalmente no disponible/);
    assert.match(elements.catalogGrid.innerHTML, /no significa que hayan sido eliminados/i);
    assert.doesNotMatch(elements.catalogGrid.innerHTML, /No encontramos perfumes/);
    assert.match(elements.catalogStatus.innerHTML, /Reintentar/);
});

test("El catálogo realmente vacío conserva el mensaje de búsqueda sin resultados", async () => {
    const elements = await boot(async () => ({content: [], totalElements: 0, totalPages: 0}));
    assert.match(elements.catalogGrid.innerHTML, /No encontramos perfumes/);
    assert.doesNotMatch(elements.catalogGrid.innerHTML, /Catálogo temporalmente no disponible/);
});
