# Restricciones

Restricciones que moldearon el diseño y limitaciones conocidas a tener en
cuenta.

## Restricciones de dominio

- **Solo lectura.** Los Google Sheets están publicados como CSVs de solo
  lectura; la app no puede escribir de vuelta. Los sheets son la única fuente
  de verdad; la app es una ventana hacia ellos. "Datos a mano" significa
  *ingresados a mano en los sheets*.
- **Sin pagos, sin APIs bancarias.** Es una billetera de referencia, no una
  herramienta de pagos. Sin integraciones de tarjetas, bancos o billeteras —
  nunca, por diseño.
- **Sin comparación carro-vs-viajes.** Excluida explícitamente por el
  usuario.
- **Sin sincronización multiusuario.** Los ajustes (montos de sobres,
  exclusiones de fugas, tema) viven solo en el localStorage del teléfono.
  Reinstalar la app o limpiar los datos del sitio los devuelve a los
  defaults de `lib/config.js`.
- **Privacidad por construcción.** Sin analíticas, sin CDNs, sin nube. La
  única dependencia de runtime (Chart.js) está vendoreada en el repo. La app
  se sirve en la LAN y los datos nunca salen de ella.
- **URLs públicas de los sheets.** Los links de Google ya son públicos. La
  app no los empeora, pero tampoco los protege: nunca expongas el servidor a
  internet (sin port forwarding) — úsalo solo en el Wi-Fi de confianza de la
  casa.

## Restricciones técnicas

- **Solo Bun.** Sin Node.js. El runtime es el binario de Bun; el servidor usa
  `Bun.serve`, `Bun.file`, `AbortSignal.timeout`.
- **Cero build step.** El cliente son módulos ES puros servidos tal cual. No
  hay bundler; los imports se mantienen como rutas relativas/absolutas de
  módulos ES.
- **HTTP en la LAN.** Los service workers y la instalación de PWA requieren
  contexto seguro. En el teléfono se habilita una vez con el flag de Chrome
  `chrome://flags/#unsafely-treat-insecure-origin-as-secure` con el origen
  `http://<IP-de-la-PC>:8080`. Sin el flag, la app funciona en el navegador
  pero no se puede instalar ni usar sin conexión.
- **IP estática en la práctica.** La app anclada apunta a la IP LAN de la PC.
  Si DHCP le da otra dirección, el teléfono no encuentra el servidor.
  Reservá la IP en el router (o fijala manual en la PC).
- **La PC debe estar encendida para datos frescos.** El teléfono cachea la
  última sincronización exitosa (service worker), así que la app abre y
  muestra datos sin conexión / con la PC apagada — pero solo refresca cuando
  el servidor está arriba.
- **Sin conexión = última copia.** Las vistas sin conexión usan el último
  `/api/data` cacheado; el banner muestra "sin conexión" / "datos viejos".

## Quirks de los datos (conocidos, manejados a la defensiva)

- **Filas basura de raw.csv.** ~700 filas finales tipo `,,,,,,Dec` — se
  saltan.
- **Comillas mixtas.** Los montos a veces vienen entre comillas (`"6,000"`),
  a veces no (`652`) — el parser maneja ambos.
- **Bloque 4 de calculos.** Escalas mixtas (montos CRC completos) — se trata
  como solo exhibición, nunca se multiplica.
- **Grupo "Casa" en pali.csv.** Filas recientes traen `Casa` en la columna
  Grupo (copy-paste de la otra hoja). Se conservan y se muestran como un grupo
  propio en las barras por grupo, sin reclasificar.
- **Fuga de agua de AYA (ago–oct 2026).** Distorsiona el promedio de agua;
  los meses con fuga se detectan por la descripción ("fuga") y se excluyen
  de los colchones. La casa además pasó por un proceso de desahucio — no leer
  demasiado en los últimos 12 meses de agua.
- **Sin filtros Pali en la PWA.** El detalle del super se muestra tal cual
  viene del sheet: el `Grupo` no se interpreta ni se reescriben las
  descripciones. Las mayúsculas se normalizan solo al mostrarlas
  (`humanizeText`), el dato crudo queda intacto. Cualquier limpieza de grupos o
  ítems se hace en Google Sheets.
- **Iconos de grupo (SVG).** El icono que identifica cada grupo de producto es
  solo presentación: no reclasifica, no filtra y no reescribe el `Grupo`. Los
  grupos desconocidos usan un fallback (carrito) y el nombre real sigue
  disponible en `title`/`aria-label` y en la leyenda sticky de Facturas.
- **Suposición de formato de fecha.** El parser espera `MM/DD/YY hh:mm
  AM/PM`. Si cambia el export por locale del sheet, hay que actualizar
  `parseFecha`.
- **Datos faltantes.** Los viajes no tienen km/duración (mayormente en
  Gmail). La app no los usa; podrían alimentar un análisis de carro futuro.

## Riesgos / cosas a vigilar

- Google puede cambiar el formato del CSV publicado o pedir auth; el servidor
  cae a la última copia cacheada y muestra el error.
- Ediciones de layout del sheet (encabezados renombrados, bloques movidos)
  pueden romper silenciosamente el parser de `calculos` — el parser se guía
  por encabezados, pero los offsets de los bloques son fijos.
- Las listas o reglas de la PWA no deberían duplicar la limpieza del sheet:
  si un grupo o descripción está mal, se corrige en Google Sheets y la app lo
  refleja en la siguiente actualización.
- Caché del service worker: subí `VERSION` en `public/sw.js` cada vez que
  cambien los archivos del shell, o el teléfono seguirá sirviendo el shell
  viejo.
