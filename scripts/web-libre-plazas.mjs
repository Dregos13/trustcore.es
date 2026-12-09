#!/usr/bin/env node
/**
 * web-libre-plazas.mjs — el contador de plazas del precio de lanzamiento de Web Libre (−45 %, 10 empresas).
 *
 * La verdad está en Supabase (proyecto CorrectorFiscalLicencias, tabla weblibre_plazas):
 *   - Cada señal pagada con los enlaces de Stripe ocupa una plaza sola (stripe-webhook).
 *   - Las que se pagan por otra vía (transferencia) se apuntan a mano en el editor SQL de Supabase:
 *       insert into weblibre_plazas (origen, pack, note) values ('manual', 'pro', 'transferencia de …');
 *   - Para devolver una plaza: delete from weblibre_plazas where id = '…';
 * La web pide el número en vivo a la función pública weblibre-plazas, así que no hace falta publicar nada.
 *
 * Este script solo copia el estado actual a la web, para que el HTML (y el JSON de reserva que se usa si
 * Supabase no responde) no se queden atrás:
 *
 *   node scripts/web-libre-plazas.mjs           estado
 *   node scripts/web-libre-plazas.mjs aplicar   escribe site/data/web-libre-plazas.json y el número en el HTML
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

const LIVE = 'https://pvecudkwwrqkgyjldbxv.supabase.co/functions/v1/weblibre-plazas';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, 'site');
const DATA = join(SITE, 'data', 'web-libre-plazas.json');

const cmd = process.argv[2] || 'estado';
if (!['estado', 'aplicar'].includes(cmd)) {
  console.error(`Orden desconocida: ${cmd} (estado | aplicar).\nLas plazas se ocupan solas con cada señal pagada en Stripe; las manuales, en Supabase (ver la cabecera de este script).`);
  process.exit(1);
}

const res = await fetch(LIVE, { cache: 'no-store' });
if (!res.ok) { console.error(`Supabase no responde (${res.status}).`); process.exit(1); }
const live = await res.json();
if (!(live.total > 0) || !Array.isArray(live.ocupadas)) { console.error('Respuesta inesperada de Supabase.'); process.exit(1); }

const quedan = Math.max(0, live.total - live.ocupadas.length);
console.log(`Web Libre · lanzamiento −${live.descuento} %: ${quedan} de ${live.total} plazas libres` +
  (live.ocupadas.length ? `\n  ocupadas: ${live.ocupadas.map((o) => `${o.fecha}${o.pack ? ` (${o.pack})` : ''}`).join(', ')}` : ''));

if (cmd === 'aplicar') {
  const data = {
    _: 'Copia de reserva de las plazas de lanzamiento de Web Libre. La verdad está en Supabase (weblibre_plazas); se actualiza con node scripts/web-libre-plazas.mjs aplicar. Es público: nunca nombres de clientes.',
    total: live.total,
    descuento: live.descuento,
    ocupadas: live.ocupadas,
  };
  writeFileSync(DATA, JSON.stringify(data, null, 2) + '\n');
  const changed = await bake(live.total, live.ocupadas.length);
  console.log('  ' + relative(ROOT, DATA) + (changed.length ? ', ' + changed.join(', ') : '') + ' al día');
  if (quedan === 0) console.log('  Plazas agotadas: la oferta ya no se ve en la web.');
}

async function bake(total, taken) {
  const off = total - taken <= 0;
  const seats = Array.from({ length: total }, (_, i) => (i < taken ? '<i class="is-taken"></i>' : '<i></i>')).join('');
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
      .replace(/(<[^>]*\sdata-wl-quedan[^>]*>)\d+(<)/g, `$1${Math.max(0, total - taken)}$2`)
      .replace(/(<span[^>]*\sdata-wl-seats[^>]*>)(?:<i[^>]*><\/i>)*(<\/span>)/g, `$1${seats}$2`)
      .replace(/<[a-z]+[^>]*\sdata-wl-oferta[^>]*>/g, (t) => setHidden(t, off))
      .replace(/<[a-z]+[^>]*\sdata-wl-normal[^>]*>/g, (t) => setHidden(t, !off));
    if (out !== html) { writeFileSync(path, out); changed.push(relative(ROOT, path)); }
  }
  return changed;
}
