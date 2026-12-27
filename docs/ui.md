# Especificación de UI

App de una sola página, mobile-first, interfaz en español, tema oscuro por
defecto con modo claro en Ajustes (persistido por dispositivo, aplicado antes
del primer pintado para evitar parpadeo). Barra de pestañas inferior y acceso
a Ajustes desde el engranaje del header.

## Esqueleto del layout

```
┌─────────────────────────────┐
│ Gastos · Dic 2026     [🎲] [⚙] │  header fijo: título + mes + prueba + ajustes
│ ⚠ banner (errores / viejos) │  oculto salvo que se necesite
├─────────────────────────────┤
│ vista (1 de 7 pestañas)     │  scrolleable, lista de tarjetas
├─────────────────────────────┤
│ Actualizado 21/12/2026 17:19 │  línea de sync (helper, 9px)
│ Mes Super Comida Viajes     │  barra inferior scrolleable (7 tabs)
│ Extras Sobres Otros         │  icono + etiqueta, activa centrada
└─────────────────────────────┘
```

La barra inferior es una fila fija con `overflow-x: auto`; cada pestaña tiene
ancho mínimo y no se encoge, y al cambiar de vista la pestaña activa se
desplaza al centro (`scrollIntoView`). Es la excepción de navegación acordada
para sostener 7 pestañas en móvil sin ocultar ninguna.

- **Datos de prueba** (dado junto a Ajustes): alterna entre los datos
  reales y un set falso generado en memoria para el mes actual. Genera
  consumibles aleatorios y recibos variables ESPH/CNFL/AYA; preserva
  IPTV/Kolbi/Telecable y todas las filas de Ahorros, y no toca los meses
  anteriores. La barra de estado muestra `Datos de prueba · Actualizado …`;
  desactivar el botón, recargar o actualizar restaura los datos reales.

## Pantallas

### 1. Mes (`#mes`)
- **Sin navegación de mes**: Mes siempre muestra el mes actual. El mes
  seleccionado se muestra en el header, junto a "Gastos" (estado compartido
  con Super, Comida, Viajes y Extras); visitar Mes no borra la selección de
  las otras pestañas. Otros y Sobres tampoco tienen navegación y también
  trabajan siempre sobre el mes actual.
- **Presupuesto** (única card de Mes): encabezado `Presupuesto` con hint
  `Total 1,250` como referencia del tope del mes. Sigue la **convención de
  Recibos/Ahorros** (`mes2-stat-card`): 7 columnas de igual ancho (1/7) en
  orden alfabético **Ahorros, Comida, Extras, Recibos, Super, Viajes y
  Restante** (Restante al final). Cada columna se centra en lo **disponible**
  (`Tope − gastado`), arriba con `mes2-stat-amount` (11 px bold) y signo:
  positivo/cero (`+19`, `0`) en color de texto normal, negativo (`-8`) en
  rojo cuando se pasó el tope. Ejemplos con datos reales: Ahorros 440 − 440
  = `0`; Comida 100 − 81 = `+19`; Recibos 125 − 133 = `-8`; sin tope = `—`.
  Los tres números de cada columna usan **redondeo al millar más cercano**
  para que cuadren entre sí (`81/100` + `+19`). Debajo va la **barra de
  7 px** llena en proporción a `gastado/tope` (track neutro; color
  `budgetTone`: verde ≤60%, amarillo ≤80%, rojo >80%; **Ahorros en gris**
  porque ahorrar no es “malo”) y al pie el **nombre en negrita (600)** +
  **`gastado/tope`** en miles a 10 px (ej. `Comida` / `81/100`), no solo el
  gasto. **Restante** = 145 de Queda + sobrantes positivos de cada categoría:
  los excedentes de una categoría no reducen el Restante (solo se ven en su
  columna en rojo). Con los datos reales: `145 + 19 + 63 + 70 + 43 = +340`;
  barra `910/1250` con el tono global y abajo `Restante` · `910/1250`.
  `title`/`aria-label` por bloque con montos exactos, disponible, % del tope
  y tono. Solo lectura.
  Reemplaza a las antiguas cards **Consumo** y **Categorías** en Mes (el
  componente `budgetHero` sigue en los tabs de categoría).
- Los cálculos de Mes viven en `docs/logic.md`; no hay tarjeta “Cómo se
  calcula” en la UI. Sin KPI separado ni tarjetas Distribución/Balance.

### 2. Otros (`#otros`)
- **Sin navegación de mes**: siempre muestra el mes actual y lo refleja en el
  header; no comparte ni borra el mes seleccionado de las otras pestañas.
- **Semanal** (primera card; antes Días; compacta de solo lectura, no filtra
  ni abre transacciones): días **01–31** agrupados por semana (lun–dom) en
  filas de 7 celdas, como un calendario compacto. Cada día usa los mismos tres
  tonos absolutos del Calendario según el total consumible (Super, Comida,
  Viajes y Extras; Recibos y Ahorros no pintan): sin gasto = apagada,
  `≤ 10,000` verde, `10,001–30,000` amarillo, `> 30,000` rojo. `title` y
  `aria-label` con fecha y monto exacto (o “sin gasto”).
- **Gastos por categoría** (tabla movida desde el antiguo tab Categorías; la
  vieja card de filas con barra por consumible se eliminó): últimos 4 meses
  terminando en el mes actual (mes actual + 3 anteriores, del más nuevo al
  más viejo), **sin navegación de mes, flechas ni selector**. Filas en orden
  fijo **Ahorros, Recibos, Super, Viajes, Comida, Extras, Restante**; columnas
  **Categoría, Tope** y los 4 meses (`Dic, Nov, Oct, Sep`). La columna **Tope**
  muestra el Tope mensual de cada categoría en miles (Restante `—`). Los
  valores de los meses van en miles y se colorean según el porcentaje del
  **Tope mensual de su categoría**: ≤85% texto normal (`var(--text)`), >85% y
  ≤100% amarillo, >100% rojo; **sin negrita** en excedidos ni en Restante. El
  tooltip lleva el monto exacto, el porcentaje y si se excedió. **Restante**
  por mes = `(categorías + Ahorros) − presupuesto total`, con signo —
  negativo si sobra presupuesto, positivo si se pasó — y positivo en rojo sin
  negrita. Al pie, la nota:
  `Normal ≤85% · Amarillo 85–100% · Rojo >100%`.
- **Calendario** (última card; ya no es una pestaña independiente): siempre
  sobre el mes actual, sin `monthNav`, flechas ni selector. Filtros + grid +
  tabla, solo con Super, Comida, Viajes y Extras.
  - **Filtros compactos de ancho adaptable**: **Categorías ▾** (multi-select,
    sin iconos, solo categorías consumibles), **Personas ▾** (multi-select,
    buckets del mes según la máscara: **Andrés** [Andres/Salidas/Trabajo],
    **Mari** [Mari/Médico], **Casa** [Casa/Delivery/Express], **Otros**
    [el resto]) y
    **Monto ▾** (single-select: Pequeña 10,000 / Mediana 30,000 / Grande
    +30,000 CRC; rangos inclusivos, Grande sin tope superior). Cada opción de
    Categorías/Personas muestra el número de movimientos que matchea con el
    otro filtro activo; las opciones con 0 quedan visibles pero
    deshabilitadas y en gris. Los filtros se combinan entre sí y con el día;
    dentro de cada uno los valores seleccionados suman (OR); si una selección
    deja de existir al cambiar el otro filtro, se limpia sola. La **✕** se
    habilita cuando hay algún filtro activo y limpia categorías, personas,
    monto y día de una vez.
  - **Grid de días** (Lun–Dom × semanas, 31 celdas fijas ancladas al día real
    del 1°) como selector; tres tonos absolutos (semáforo) según el total
    consumible del día — verde `≤ 10,000`, amarillo `10,001–30,000`, rojo
    `> 30,000`, y apagada = sin gasto; sin leyenda. Recibos y Ahorros nunca
    pintan el día.
  - **Tabla**: icono de categoría (SVG inline, ancho fijo), fecha/hora
    (`12 Dic · 2:35 p. m.`), detalle `comercio — persona — descripción`
    (persona con `PERSONA_LABELS`) y monto exacto, Z-A por fecha. Sin día
    seleccionado se muestra **agrupada por quincena** en dos `<details>`
    colapsables — **Quincena 1** y **Quincena 2** — con el total filtrado en
    el encabezado. La quincena en curso va primero y se abre por defecto. Los
    filtros solo recortan las filas dentro de los grupos; abrir/cerrar se
    conserva al filtrar.
  - Tocar un día del grid **filtra** la tabla a ese día (encabezado con la
    fecha + total consumible) y la desagrupa; la ✕ vuelve a las quincenas.
    Días sin movimientos muestran "Sin movimientos ese día.".
  - Al pie: **Subtotal categorías** con lo que muestra la tabla (filtros y
    día incluidos). Se eliminó la antigua card **Sobres** de Calendario
    (duplicaba el tab Sobres).

### 3. Super (`#super`)
- Navegación de mes compartida con Comida, Viajes y Extras:
  `‹ Super · Dic 2026 ›`. El título es un selector nativo con todos los meses
  presentes en los datos (unión de `pali` y `raw`), así los meses anteriores
  siguen accesibles aunque ese mes no tenga detalle Pali.
- **Consumo**: mismo hero que Mes (`budgetHero`) con el Tope del sheet, el
  gasto del mes, el restante y el delta vs mes pasado, todo en escala de miles.
  Si el gasto supera el Tope, la barra y el restante van en rojo y aparece el
  chip `Super +N`.
- **Grupos**: sin dona, con el hint **`Grupos N`**. Los grupos se muestran
  como barras ordenadas de mayor a menor, cada una con un icono SVG de
  identidad, monto exacto en CRC y porcentaje del total. Las barras usan una
  altura estándar de **12px** con radio de píldora, igual que la barra del hero
  de Consumo. La barra es relativa al grupo más alto (el mayor llena el ancho),
  para que también se comparen los grupos pequeños. Cada grupo es un `Grupo`
  **tal cual viene del sheet** (`Carnes`, `Hogar`, `Lacteos`, `Casa`, etc.); la
  PWA no filtra, no reclasifica ni interpreta palabras clave. Los iconos de
  grupo van **coloreados por grupo** con una paleta con variante de tema:
  verduras/vegetales verde, carnes rojo, hogar naranja, harinas mostaza,
  lacteos celeste, postres rosa, bebidas turquesa, salsas tomate, granos café y
  casa violeta; los grupos desconocidos reciben un color estable de la misma
  paleta.
- **Productos**: dos divisiones apiladas, separadas por una línea horizontal:
  **Frecuentes** (top 5 por cantidad) y **Valor** (top 5 por precio promedio
  por compra). Cada fila muestra el nombre a la izquierda y, alineado a la
  derecha, `4 × 5,360 = 21,440` (cantidad × promedio = total), con números
  tabulares y el total en negrita. Ya no hay bloque **Barato y frecuente**.
- **Facturas**: dos `<details>` colapsables por **quincena** (Quincena 1:
  días 1–15; Quincena 2: 16–fin), como el Calendario. La quincena en curso va
  primero; en el mes actual se abre por defecto y en meses pasados ambas
  inician colapsadas. Dentro de cada quincena, **todas las facturas se
  muestran expandidas** (sin click por factura): fecha/hora con el mismo
  formato de la tabla del calendario (`12 Dic · 2:35 p. m.`), cantidad de
  artículos y total, seguidas de la tabla. La cabecera de la tarjeta muestra
  **`Cantidad N`** (número de facturas del mes). Se removieron los resúmenes
  **Más gastado / Más comprado**. La tabla de tres columnas
  **Grupo · Descripción · Monto** se ordena Grupo A-Z y luego Descripción A-Z;
  la columna Grupo muestra **solo un icono SVG** (el nombre queda en
  `title`/`aria-label`) y una **leyenda sticky** después del título traduce
  cada icono a su grupo. Las descripciones del sheet vienen en mayúsculas y se
  muestran normalizadas (`LECHE 1L` → `Leche 1L`) solo para lectura; el dato
  crudo no cambia. El icono es solo presentación: los grupos siguen viniendo
  tal cual del sheet, con el icono de carrito como fallback para grupos
  desconocidos.
- Ya no existen las tarjetas **Super semanal**, **No es super (histórico)** ni
  el desglose por clases (Super real / Hogar / Antojos / No es super / Sin
  clasificar).

### 4. Viajes (`#viajes`)
- Pestaña inferior con icono de carro (SVG inline, mismo trazo de 24×24 del
  resto de los íconos); queda después de Comida y antes de Extras.
- Navegación de mes compartida con Super, Comida y Extras:
  `‹ Viajes · Dic 2026 ›` con flechas y selector nativo de los meses con
  datos de `raw`. Sin badge “pasado”.
- Fuente: solo las filas de `raw` con `categoria === 'Viajes'`; **no usa
  `pali`**. En esas filas el campo `persona` trae el **motivo/persona**
  (`Andres`, `Mari`, `Salidas`, `Trabajo`, `Medico`). Para agrupar personas se
  reutiliza `PERSONA_MASK`: Andrés = Andres/Trabajo/Salidas, Mari =
  Mari/Medico, resto → Otros.
- **Tarjeta Consumo**: mismo `budgetHero` de Mes/Super — Tope de Viajes de
  `calculos.semaforo` (hoy 110,000; sale de `calculos`, no se hardcodea
  120,000), gasto del mes, restante, delta vs mes pasado y chip
  `Viajes +N` en rojo si se excede, todo en escala de miles.
- **Tarjeta Personas**: agrupación por persona con monto exacto en CRC,
  % del total, barra relativa al mayor (mismo patrón de barras que los
  Grupos de Super, coloreadas por persona — Andrés violeta, Mari rosa, resto
  muted) y una línea de meta `N viajes · N prom.` Debajo de cada persona, chips de motivos
  (`TRIP_MOTIVE_LABELS`: Andrés/Mari → Propios, Trabajo, Salidas, Medico →
  **Médico**) con cantidad y monto. Pie: `Total · N viajes` con el monto
  exacto. Nota de agrupación: “Andrés suma sus viajes, trabajo y salidas;
  Mari suma los suyos y el médico.”
- **Tarjeta Piso necesario**: ventana de **6 meses cerrados** (`monthWindow`)
  — si el mes seleccionado es el actual termina en el mes anterior; si es un
  mes pasado, incluye el seleccionado. Solo los motivos esenciales
  `TRIP_ESSENTIAL_MOTIVES = ['Trabajo', 'Medico']`; **no incluye salidas ni
  viajes propios**. Una fila por `persona · motivo` más la fila **Total
  necesario**: promedio mensual como valor principal (CRC exacto con monto
  exacto en el tooltip) y como meta secundaria el mínimo (`mín monto · N
  viajes · Mes`), más viajes/mes, promedio por viaje y cobertura
  `meses activos / total`. El total combinado se calcula **por mes real** (no
  es la suma de los mínimos individuales). Barra del promedio necesario sobre
  el Tope y pie: `Promedio necesario N · P% del Tope de Viajes (Tope)`.
  Sin ventana cerrada → “Sin meses cerrados en la ventana.”. **Sin lógica del
  auto ni comparación carro-vs-viajes.**
- **Tarjeta Tendencias**: misma ventana de 6 meses cerrados, en dos
  divisiones apiladas. **Por motivo**: fila por `persona · motivo` con
  gasto/mes (miles), viajes/mes, promedio por viaje (CRC) y **patrón** — si
  sáb+dom ≥ 40% de los viajes del motivo → `Fin de semana N%`; si no, el día
  dominante con su % — más barra relativa al motivo con más viajes. **Por
  mes**: tabla `Mes / Andrés / Mari (+ Otros si existe) / Total` con montos
  en miles y la cantidad de viajes entre paréntesis en cada celda (tooltip con
  CRC exacto y cantidad); al pie, el promedio del período (`N/mes · N
  viajes/mes`).
- **Tarjeta Trayectos**: top 5 de rutas del mes seleccionado por frecuencia
  (`tripRouteRankings`). Las descripciones se agrupan **case-insensitive**
  conservando la primera grafía y colapsando espacios; la **ida y la vuelta
  son rutas distintas** (cada descripción lleva su dirección). Se muestran
  como `cantidad × promedio = total` en CRC exacto, con el motivo dominante
  bajo el nombre y la ruta legibilizada (`Casa - Multi Escazu` →
  `Casa → Multi Escazu`). Sin rutas → “Sin rutas este mes.”.
- **Tarjeta Viajes**: detalle del mes seleccionado en dos quincenas
  colapsables (1–15 / 16–fin) con el subtotal en cada `<summary>`, la quincena
  en curso primero, abierta en el mes actual y ambas colapsadas en meses
  pasados — mismo comportamiento que Super y el Calendario (`groupByQuincena`,
  `sortQuincenas`, `quincenaOpenState`). Cada fila: icono de Viajes (SVG),
  fecha/hora (`12 Dic · 2:35 p. m.`), ruta con ` - ` convertido a ` → ` y
  sublínea `Persona · Motivo · Comercio`, monto exacto en CRC. Cabecera con
  el hint **`N viajes`**.
- **Estados vacíos**: sin datos, la vista muestra el estado vacío general;
  sin filas del mes, `Sin viajes este mes.` en Personas y en Viajes;
  `Sin rutas este mes.` en Trayectos; `Sin meses cerrados en la ventana.` en
  Piso necesario y Tendencias; `Sin viajes en esta quincena.` dentro de una
  quincena vacía.

### 5. Comida (`#comida`)
- Pestaña con icono de cubiertos (SVG inline). Navegación de mes compartida:
  `‹ Comida · Dic 2026 ›`. Fuente: `raw` con `categoria === 'Comida'`; no usa
  `pali`.
- **Consumo**: `budgetHero` con Tope Comida de `calculos.semaforo`, gasto del
  mes, restante, delta vs mes pasado y chip rojo `Comida +N` si se excede.
- **Personas**: barras agrupadas por `PERSONA_MASK` — Andrés (Salidas +
  Trabajo) violeta, Casa (Express) naranja — con monto exacto, % del total,
  `N comidas · CRC prom.`, chips de motivos raw (`Salidas`, `Trabajo`,
  `Express`) con cantidad y monto, y pie `Total · N comidas`. Nota: “Andrés
  suma salidas y trabajo; Casa suma delivery exprés.”
- **Comercios**: barras ordenadas por total (relativas al mayor), monto
  exacto, % del total y meta `N compras · CRC prom.`; hint `Comercios N`.
- **Piso necesario**: ventana de 6 meses cerrados; solo
  `FOOD_ESSENTIAL_MOTIVES = ['Trabajo']`. Promedio y mínimo, comidas/mes,
  promedio por comida, cobertura, fila `Total necesario` real por mes, barra
  contra el Tope y pie con `% del Tope de Comida`. Nota: “Solo comidas de
  trabajo; no incluye salidas ni delivery exprés; el mes en curso no cuenta.”
- **Tendencias**: misma ventana en dos divisiones — Por motivo (gasto/mes,
  comidas/mes, promedio, patrón de día y barra) y Por mes (tabla
  `Mes / personas / Total`, montos en miles y comidas entre paréntesis).
- **Lugares**: top 5 de `descripcion` (agrupadas case-insensitive) como
  `cantidad × promedio = total`, con motivo dominante bajo el nombre.
- **Comida**: detalle por quincenas colapsables; fila con icono Comida,
  fecha/hora, comercio principal y sublínea `Persona · Motivo · Descripción`,
  monto exacto; hint `N comidas`.
- Vacíos: `Sin comidas este mes.`, `Sin comercios este mes.`,
  `Sin lugares este mes.`, `Sin meses cerrados en la ventana.`,
  `Sin comidas en esta quincena.`

### 6. Extras (`#extras`)
- Pestaña con icono de regalo. Navegación de mes compartida:
  `‹ Extras · Dic 2026 ›`. Fuente: `raw` con `categoria === 'Extras'`.
- **Consumo**: `budgetHero` con Tope Extras y chip `Extras +N`.
- **Personas**: barras por `persona` raw (sin `PERSONA_MASK`, para que Marvin
  y Miriam queden separados), etiquetas con `PERSONA_LABELS`, monto, %,
  `N compras · CRC prom.` y pie `Total · N compras`.
- **Comercios**: mismas barras de Comercios, con cantidad y promedio.
- **Productos**: dos divisiones como Super — **Frecuentes** (top 5 por
  cantidad) y **Valor** (top 5 por promedio) — con `cantidad × promedio =
  total`; descripciones legibilizadas con `humanizeText`.
- **Tendencias**: Por persona (gasto/mes, compras/mes, promedio por compra,
  patrón de día y barra) y Por mes (tabla `Mes / personas raw / Total` con
  montos en miles y compras entre paréntesis).
- **Extras**: detalle por quincenas; comercio principal y sublínea
  `Persona · Descripción`; hint `N compras`.
- Sin Piso necesario (gasto discrecional). Vacíos: `Sin extras este mes.`,
  `Sin comercios este mes.`, `Sin productos este mes.`,
  `Sin meses cerrados en la ventana.`, `Sin compras en esta quincena.`

### 7. Sobres (`#sobres`)
- Pestaña con icono de ahorros. Reemplaza a las antiguas pestañas **Recibos**
  y **Ahorros** (`#recibos` y `#ahorros` ya no existen).
- **Sin navegación de mes**: siempre trabaja sobre el mes actual, sin flechas
  ni selector. Sin tendencias, héroes de consumo, gauges, Piso necesario,
  quincenas ni detalle de movimientos.
- **Cards compactas de estado** (movidas de Mes; al final del tab, después
  del detalle, mismas reglas `mes2-stat-card`): **Recibos** (6 columnas con monto arriba, barra
  de estado de 7px y comercio + persona abajo; hint `N/6 pagados`; barra
  amarillo = no pagado, verde = pagado, rojo = pagado sobre la referencia;
  monto = pagado real o promedio de los últimos 3 pagos / esperado del sheet;
  orden monto desc y empate A-Z) y **Ahorros** (6 columnas con monto arriba,
  barra de 7px y nombre + persona abajo — Carro Andrés, ASEIBM Andrés,
  Marchamo Andrés, Marchamo Doris, Aguinaldo Mari, Aguinaldo Marvin; hint
  `{mensual}/mes · {acumulado} acumulado`; barra gris pendiente, verde
  pagado, amarillo atrasado; monto = pago mensual de la hoja; mismo orden).
- **Card Recibos** (enfoque en la amortización del próximo mes, sin barras de
  progreso; hint `Próximo mes`): una sola tabla con columnas **Servicio ·
  Tipo · Monto**, ordenada con los variables primero (AYA, CNFL, ESPH) y luego
  los fijos (Kolbi, Telecable, IPTV). La columna **Tipo** muestra `Variable`
  o `Fijo`; los variables usan el promedio de los últimos 3 pagos (fallback al
  monto esperado del sheet si no hay pagos) y los fijos el monto fijo de
  referencia del sheet (fallback al promedio). Al pie va **A amortizar el
  próximo mes** = suma de todos los servicios en CRC. Sin estados
  pagado/atrasado, subtotales por bloque, quincenas ni tendencias; sin
  referencia se muestra `—`.
- **Card Ahorros** (hint `Ciclo Dic YYYY – Nov YYYY`): ciclo dic→nov con
  fila **Disponible Dic {cycleYear}** que muestra el acumulado del ciclo
  contra la meta anual en miles y el restante. Barra y porcentaje con tonos de
  Ahorros: ≤50% verde, ≤75% amarillo, >75% rojo; nota con
  `{pct}% de la meta · meta mensual {CRC} · restante {CRC}`.
- **Tabla pivote detalle × mes** (12 meses dic→nov): filas por motivo/persona
  (Carro, ASEIBM, Marchamo, Aguinaldo), columnas **Detalle · Monto · Dic …
  Nov** con el acumulado de cada mes del ciclo; valores en miles redondeados
  hacia arriba con `fmtK` (8,333 → 9; 16,666 → 17; 24,999 → 25). La columna
  **Monto** es el último pago real del ciclo (fallback meta mensual del sheet).
  Los meses futuros muestran la proyección en gris usando ese monto mensual;
  la primera columna queda fija al hacer scroll horizontal.
### 8. Ajustes (`#settings`)
- Se abre con el engranaje del header (no ocupa una pestaña inferior).
- **Sincronización de datos**: última actualización y estado (en línea / sin
  conexión / datos viejos). Los datos se actualizan automáticamente al abrir
  la app o recargar el navegador.
- **Tema**: botones Oscuro / Claro (persistido en el dispositivo).
- **Montos de los sobres**: inputs numéricos para Recibos, Super, Extras,
  Comida y Viajes + campo de meses con fuga a excluir; Guardar persiste en
  localStorage.
- **Fuentes de datos**: inputs editables para pegar las tres URLs CSV
  (`raw`, `calculos`, `pali`); Guardar persiste y vuelve a traer los datos.
- **Acerca de**: notas de privacidad y de fuera de alcance.

## Componentes

- **Tarjeta**: fondo `#171a21`, borde 1px `#262b36`, radio 14px.
- **Encabezado sticky de tarjeta**: título + hint/chips (y la leyenda de
  Facturas cuando aplica) queda fijo debajo del header de la app mientras se
  scrollea el contenido de la tarjeta. Se implementa con `cardHead()` en
  `ui.js`, no con CSS ad-hoc por vista.
- **Tile KPI**: etiqueta (mayúsculas, muted) + valor (bold 18px).
- **Presupuesto (convención Recibos/Ahorros en Mes)**: 7 columnas de igual
  ancho (1/7) en orden alfabético Ahorros, Comida, Extras, Recibos, Super,
  Viajes y Restante (Restante al final): **disponible (`Tope − gastado`)**
  arriba con `mes2-stat-amount` (11 px bold) y signo (`+19`, `0`, `-8`;
  negativo en rojo), barra de 7 px llena en proporción a `gastado / tope`
  (track neutro) con `budgetTone` (verde ≤60%, amarillo ≤80%, rojo >80% del
  tope) excepto **Ahorros en gris (neutro)**, y debajo nombre en negrita
  (600) + `gastado/tope` en miles a 10 px (ej. `81/100`). Redondeo al millar
  más cercano para que tope, gastado y disponible cuadren. **Restante** =
  Queda 145 + sobrantes positivos de cada categoría (un excedente no resta);
  barra sobre el gasto dentro de los topes (`910/1250`) con tono global y
  `usado/total` abajo; no usa `∞`.
- **Tabla Gastos por categoría**: 4 meses terminando en el mes actual, filas
  Ahorros → Restante, columnas Categoría / Tope / meses. Valores en miles con
  ≤85% texto normal, >85% y ≤100% amarillo, >100% rojo, sin negrita; Restante
  positivo en rojo sin negrita, calculado con el gasto de cada categoría
  limitado a su Tope (los excedentes no cuentan).
- **Grupo colapsable**: `<details class="collapse-group">` con un `<summary>`
  (label + total) y el mismo comportamiento en el Calendario
  (quincenas), Facturas de Super, Viajes, Comida y Extras.
- **Barra (gauge, estilo PowerBI)**: una sola línea — etiqueta (mayúsculas)
  · porcentaje · barra con el valor del gastado como marcador dentro · total.
  La rayita de promedio diario es gruesa y centrada; en el mes actual la
  barra se tiñe de gris oscuro hasta el gasto del mes anterior, con su leyenda
  al pie.
  En períodos activos incluye una **rayita de ritmo ideal** en
  `día ÷ días del mes` (misma posición en todas las barras: es el reloj del
  período) — el componente unificado de Consumo.
- **Chip**: etiqueta pequeña con borde (fechas, filtros activos).
- **Navegación de mes**: `‹ Pestaña · Dic 2026 ›` con estados deshabilitados
  en los límites de datos; el título es un selector con todos los meses
  disponibles. Sin badge “pasado”.
- **Badge de delta**: `+12% vs mes pasado` (rojo sube / verde baja).
- **Banner**: franja amarilla de aviso para errores y datos viejos.

## Patrones compartidos y regla de consistencia

Estos patrones son obligatorios en todas las pestañas. Si un pedido nuevo no
encaja, en Plan mode hay que señalarlo antes de implementar y proponer una de
tres salidas: alinearlo al patrón, aplicarlo igual en todas las pestañas
afectadas, o documentar una excepción explícita con su justificación.

### Navegación

- Las pestañas con mes (Super, Comida, Viajes y Extras) usan
  siempre `monthNav` / `monthNavigator` / `bindMonthNav`. No se agregan
  flechas, selectores ni badges propios. Mes, Otros y Sobres no tienen
  navegación de mes y siempre muestran el mes actual.
- La barra inferior es horizontalmente scrolleable con las 7 pestañas en
  orden fijo (`Mes, Sobres, Comida, Extras, Super, Viajes, Otros`) y
  centra la activa al cambiar de vista. Es la excepción explícita a la barra
  fija de 5 pestañas.
- Mes siempre muestra el mes actual; no comparte ni borra el mes seleccionado
  de las otras pestañas (el mes compartido solo aplica a Super, Comida, Viajes
  y Extras; Mes, Otros y Sobres siempre trabajan sobre el mes actual).
- El mes seleccionado se expresa en el título. No se usa “pasado” ni textos
  de estado redundantes.

### Color

- **Semánticos** (solo estado): verde/amarillo/rojo de los umbrales 60/80
  (`budgetTone`), 85/100 de la tabla Gastos por categoría, 50/75 de Ahorros,
  el ritmo de gasto y el semáforo del grid del Calendario. Siempre
  acompañados de texto o porcentaje.
- **Identidad** (solo categoría/grupo): los colores de `CATEGORIES` y los
  iconos SVG de grupos de producto, coloreados con la paleta de grupos
  (variante clara/oscura; desconocidos con color estable por hash). No cambian
  al llegar al tope ni al excederse. Restante/pendiente usa el gris
  `--prev`/muted. Las barras de **Presupuesto** en Mes ya no usan
  colores de identidad: usan el semáforo de estado.
- Los iconos de categorías y grupos son **SVG inline**, nunca emoji. Usan el
  mismo trazo (24×24, `currentColor`, `stroke-width 1.8`, linecaps redondos).
- Las barras de Presupuesto y del grid diario usan colores de estado; los
  colores de identidad quedan para iconos y marcas de categoría/grupo.

### Estilo, tipografía y montos

- Fuente del sistema; escala existente (9–20px); etiquetas de sección en
  mayúsculas y muted. Sin fuentes nuevas.
- Montos a la derecha, con `font-variant-numeric: tabular-nums`; los cálculos
  de producto se muestran como `cantidad × promedio = total`.
- Las tarjetas usan `cardHead()`; los grupos colapsables usan
  `collapse-group`; las divisiones de Productos se apilan con un divisor
  horizontal.
- Los encabezados de tarjeta son sticky en todas las pestañas.

### Lógica

- Los cálculos viven en `lib/calc.js` (puro, portable); las vistas solo
  formatean y presentan. No se duplican reglas en los views.
- La agrupación por quincena sale de `groupByQuincena` y el estado
  abierto/cerrado de `quincenaOpenState`; el Calendario y Super
  comparten el mismo patrón.
- Los datos del sheet se conservan: grupos, comercios, descripciones y
  personas no se reclasifican ni se reescriben en el dato crudo. La única
  transformación de presentación es `humanizeText` y los iconos SVG de grupo.
- Los meses, topes y agregados usan las mismas fuentes (`budgetDistribution`,
  `monthDistributionBreakdown`, `monthSpend`) en todos los tabs.

## Colores de la barra (por ritmo)

- Verde `#2ecc71` — vas >10 pts atrás del ritmo.
- Amarillo `#f1c40f` — al día (±10 pts).
- Rojo `#e74c3c` — >10 pts adelantado, o ya te pasaste del Tope.

## Estados

- **Cargando**: la línea de sync muestra "Cargando…".
- **Vacío**: tarjeta con mensaje muted (`Aún no hay datos…`); Viajes usa
  además `Sin viajes este mes.`, `Sin rutas este mes.` y `Sin meses cerrados
  en la ventana.`; Comida y Extras tienen sus mensajes propios por tarjeta y
  quincena (ver sus secciones).
- **Viejos/error**: banner con el mensaje; los datos se siguen mostrando
  desde caché.
- **Sin conexión**: la línea de sync agrega "sin conexión"; la app sigue
  funcionando con la caché del service worker.

## Interacciones

- Las vistas cambian por hash de URL. Mes usa `#mes` (`#today2` queda alias)
  y las categorías siguen disponibles por hash (`#super`, `#comida`,
  `#viajes`, `#extras`); no hay tabs inferiores ni hashes `#sobres`,
  `#otros`, `#calendar`, `#categories`, `#recibos` ni `#ahorros`.
- El header tiene Mes, tema y Ajustes (`#settings`); “Gastos Dic 2026” navega
  a Mes.
- Al abrir la URL o recargar el navegador se re-traen los sheets
  automáticamente.
- Guardar en Ajustes re-renderiza las vistas afectadas al instante; guardar
  fuentes vuelve a traer los datos con las URLs ingresadas.
- En Super, las facturas se agrupan en quincenas colapsables; dentro de cada
  quincena todas las facturas quedan expandidas. La leyenda de grupos viaja
  sticky con el encabezado de la tarjeta.

## Accesibilidad y ergonomía

- Stack de fuentes del sistema; targets de toque grandes (botones de 40px,
  filas de ancho completo).
- `aria-label` en botones de ícono; `<table>`, `<details>`, `<nav>`
  semánticos. Los iconos SVG de grupo son decorativos: el nombre real va en
  `title`/`aria-label` y en la leyenda sticky de Facturas.
- Safe-areas respetadas (notch / barra de gestos) vía
  `env(safe-area-inset-*)`.
- Numerales tabulares en todos los montos.
