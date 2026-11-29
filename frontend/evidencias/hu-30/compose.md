# HU-30 en Docker Compose

Chrome en localhost recibió fotogramas de placas de prueba a través de un MediaStream simulado. Tesseract procesó los fotogramas y el operador inició sesión en el backend real de Compose. La prueba usó una sede independiente, con capacidad para dos carros. El volumen de PostgreSQL se conservó.

| Paso | Ocupación de carros (PostgreSQL) | POST acumulados |
| --- | --- | --- |
| E01 · Antes de capturar ABC123 | 0/2 | 0 |
| E01 · OCR completado, pendiente de confirmar | 0/2 | 0 |
| E01 · ABC123 autorizado | 1/2 | 1 |
| X02 · Lectura de placa activa con cupo libre | 1/2 | 1 |
| X02 · INGRESO_ACTIVO | 1/2 | 2 |
| X01 · Abandono tras capturar KLM245 | 1/2 | 2 |
| E02 · DEF234 corregida a DEF239, pendiente de confirmar | 1/2 | 2 |
| E02 · DEF239 autorizada | 2/2 | 3 |
| X02 · Lectura con ocupación al máximo | 2/2 | 3 |
| X02 · LLENO | 2/2 | 4 |
| X02 · INVALID_PLATE | 2/2 | 5 |

Eventos de la sede de prueba al finalizar, con el operador obtenido por la relación `eventos.usuario_id → usuarios.id`.

| Placa | Tipo | Origen | Operador | Resultado | Motivo |
| --- | --- | --- | --- | --- | --- |
| ABC123 | INGRESO | MANUAL | hu30_90011f24 | AUTORIZADO | — |
| ABC123 | INGRESO | MANUAL | hu30_90011f24 | RECHAZADO | INGRESO_ACTIVO |
| DEF239 | INGRESO | MANUAL | hu30_90011f24 | AUTORIZADO | — |
| XYZ789 | INGRESO | MANUAL | hu30_90011f24 | RECHAZADO | LLENO |

La verificación física con celular y webcam sigue pendiente.
## Capturas

- [Candidata ABC123 en el formulario antes de confirmar](01-captura-simulada.png)
- [Ingreso autorizado de ABC123](02-ingreso-autorizado.png)
- [Historial de ABC123 antes del reintento](03-historial.png)
- [Ingreso autorizado de DEF239 tras corregir DEF234](04-placa-corregida.png)
- [Historial de DEF239](05-historial-corregido.png)
- [Mediciones de ocupación y solicitudes antes y después](06-ocupacion.png)
