#!/usr/bin/env node
/**
 * web-libre-plazas.mjs — el contador de plazas del precio de lanzamiento de Web Libre.
 *
 * La verdad está en site/data/web-libre-plazas.json (público, sin nombres de clientes).
 * Este script lo cambia y escribe el mismo número en todo el HTML de site/, para que la
 * página salga bien aunque no cargue el JavaScript. En el navegador, ui.js vuelve a leer
 * el JSON (sin caché) y corrige lo que haga falta.
 *
 *   node scripts/web-libre-plazas.mjs                       estado
 *   node scripts/web-libre-plazas.mjs ocupar --pack pro     un cliente ha aceptado (basico | pro; opcional)
 *                                    [--fecha 2026-12-20]
 *   node scripts/web-libre-plazas.mjs liberar               quita la última (un cliente se echó atrás)
 *   node scripts/web-libre-plazas.mjs aplicar               solo reescribe el HTML con el JSON actual
 *
 * Después: commit + push a main (el despliegue publica site/ solo).
 *
 * Marcas que entiende, en cualquier página:
 *   data-wl-quedan   su texto es el número de plazas libres
 *   data-wl-seats    se rellena con una <i> por plaza (class="is-taken" las ocupadas)
 *   data-wl-oferta   visible mientras quedan plazas; con 0 lleva hidden
 *   data-wl-normal   al revés: oculto mientras hay oferta (p. ej. el precio sin descuento)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { glob } from 'node:fs/promises';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, 'site');
const DATA = join(SITE, 'data', 'web-libre-plazas.json');

const args = process.argv.slice(2);
const cmd = args[0] && !args[0].startsWith('--') ? args[0] : 'estado';
const opt = (name) => { const i = args.indexOf('--' + name); return i > -1 ? args[i + 1] : undefined; };

const data = JSON.parse(readFileSync(DATA, 'utf8'));
const quedan = () => Math.max(0, data.total - data.ocupadas.length);

if (cmd === 'ocupar') {
  const pack = opt('pack');
  if (pack !== undefined && !['basico', 'pro'].includes(pack)) fail('El pack es basico o pro (o no lo pongas)');
  if (quedan() === 0) fail('No quedan plazas: las ' + data.total + ' están ocupadas.');
  const fecha = opt('fecha') || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) fail('La fecha va como AAAA-MM-DD.');
  data.ocupadas.push(pack ? { fecha, pack } : { fecha });
  save();
} else if (cmd === 'liberar') {
  if (!data.ocupadas.length) fail('No hay plazas ocupadas.');
  data.ocupadas.pop();
  save();
} else if (cmd !== 'aplicar' && cmd !== 'estado') {
  fail('Orden desconocida: ' + cmd + ' (estado | ocupar | liberar | aplicar)');
}

const changed = cmd === 'estado' ? [] : await bake();
console.log(`Web Libre · lanzamiento −${data.descuento} %: ${quedan()} de ${data.total} plazas libres` +
  (data.ocupadas.length ? `\n  ocupadas: ${data.ocupadas.map((o) => `${o.fecha}${o.pack ? ` (${o.pack})` : ''}`).join(', ')}` : ''));
if (changed.length) console.log('  HTML actualizado: ' + changed.join(', '));
if (cmd !== 'estado' && quedan() === 0) console.log('  Plazas agotadas: la oferta ya no se ve en la web.');

function save() { writeFileSync(DATA, JSON.stringify(data, null, 2) + '\n'); }
function fail(msg) { console.error(msg); process.exit(1); }

async function bake() {
  const n = quedan();
  const off = n === 0;
  const seats = Array.from({ length: data.total }, (_, i) => (i < data.ocupadas.length ? '<i class="is-taken"></i>' : '<i></i>')).join('');
  const setHidden = (tag, hide) => {
    const clean = tag.replace(/\shidden(?=[\s>])/, '');
    return hide ? clean.replace(/>$/, ' hidden>') : clean;
  };
  const changed = [];
  for await (const file of glob('**/*.html', { cwd: SITE })) {
    const path = join(SITE, file);
    const html = readFileSync(path, 'utf8');
    if (!html.includes('data-wl-')) continue;
    const out = html
      .replace(/(<[^>]*\sdata-wl-quedan[^>]*>)\d+(<)/g, `$1${n}$2`)
      .replace(/(<span[^>]*\sdata-wl-seats[^>]*>)(?:<i[^>]*><\/i>)*(<\/span>)/g, `$1${seats}$2`)
      .replace(/<[a-z]+[^>]*\sdata-wl-oferta[^>]*>/g, (t) => setHidden(t, off))
      .replace(/<[a-z]+[^>]*\sdata-wl-normal[^>]*>/g, (t) => setHidden(t, !off));
    if (out !== html) { writeFileSync(path, out); changed.push(relative(ROOT, path)); }
  }
  return changed;
}
