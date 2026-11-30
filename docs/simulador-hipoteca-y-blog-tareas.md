# Simulador de hipoteca + blog ampliado — tareas (30 nov 2026)

Objetivo: nueva herramienta en **Recursos** (`/simulador-hipoteca`) y un blog que
hable también de nuestras apps (SEO) con preguntas frecuentes (AEO).

Criterio de aceptación global:
- `/simulador-hipoteca` funciona sin servidor (cálculo en el navegador), con la
  estética "Flujo" del sitio, enlazado desde Recursos (menú, hoja móvil, pie) y blog.
- El blog tiene artículos nuevos sobre vivienda/hipoteca y sobre las apps del
  estudio, con FAQ visibles + `FAQPage` en JSON-LD, y sus tarjetas en `/blog`.
- `sitemap.xml` y `llms.txt` incluyen lo nuevo. `npm run build` sin errores.

Reglas comunes:
- Cada página nueva parte de una existente (cabecera, NAV, pie y scripts ya
  incluidos). No ejecutar `scripts/nav.mjs`, `footer.mjs` ni `seo-i18n.mjs`
  (se ejecutan al final, una sola vez).
- Español de España, tono directo, sin promesas falsas. Los datos de producto se
  sacan de `site/productos/<app>.html`, nunca se inventan precios ni funciones.
- Fecha de publicación: 30 nov 2026. Autor: Rami Mohamed.

## T1 · Simulador de hipoteca (Sonnet)
Página `site/simulador-hipoteca.html` + `src/css/pages/simulador-hipoteca.css`
(prefijo `p-hip`) + JS en línea al final del `<body>`.

Entradas: precio de la vivienda, ahorro aportado, plazo (5–40 años), tipo
(fijo / variable = Euríbor + diferencial / mixto: años fijos + variable),
comunidad autónoma (ITP orientativo) y vivienda nueva/usada, ingresos netos
mensuales (opcional).

Salidas: cuota mensual (sistema francés), importe financiado y % LTV (aviso si
> 80 %), intereses totales, coste total, gastos de compra estimados (ITP o IVA
10 % + AJD, notaría/registro del comprador, tasación), ahorro necesario real,
tasa de esfuerzo (verde ≤ 30 %, ámbar ≤ 35 %, rojo), gráfico SVG capital vs
intereses por año y tabla de amortización anual desplegable.

Extras: comparar dos escenarios (p. ej. 25 vs 30 años), enlace compartible
(parámetros en el hash, nunca datos personales en la query), aviso legal
"orientativo, no es una oferta vinculante". Sección FAQ (6–8) con `FAQPage`,
`WebApplication` en JSON-LD y CTA a Nido. Accesible: labels, `aria-live` en
resultados, teclado, móvil.

## T2 · Artículos vivienda + apps de escritorio (Sonnet)
1. `/como-calcular-cuota-hipoteca` — fórmula, ejemplo resuelto, fijo vs variable, enlaza al simulador.
2. `/gastos-comprar-vivienda-2026` — ITP/IVA/AJD, quién paga qué desde la Ley 5/2019, ahorro necesario.
3. `/buscar-piso-sin-dar-tus-datos-nido` — Nido.
4. `/editar-pdf-sin-subirlo-a-la-nube-lacre` — Lacre.

## T3 · Artículos apps del estudio y Windows (Haiku)
5. `/revisar-modelos-aeat-antes-de-presentar` — Corrector Fiscal.
6. `/dirigir-equipo-de-ias-orquesta` — Orquesta.
7. `/mantener-windows-limpio-purus-ordo-custos` — Purus, Ordo y Custos.

Cada artículo: plantilla de `site/ipsi-en-factura-ejemplo-completo.html`,
4–6 secciones con TOC, bloque "En pocas palabras" (respuesta directa para AEO),
sección "Preguntas frecuentes" (4–5) + JSON-LD `Article` y `FAQPage`,
"Siguiente paso" hacia el producto, "Sigue leyendo" con artículos del mismo tema.

## T4 · Integración (Opus)
`/blog`: series y filtros "Vivienda" y "Apps", tarjetas nuevas, banda del
simulador, FAQ del blog, contador. Recursos en `nav.mjs` y `footer.mjs`,
`llms.txt`, build completo, verificación en navegador, commit y push.
