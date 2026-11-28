# Manual del administrador — Parking Spot

Este manual describe las tareas del administrador: gestionar las cuentas, configurar tarifas, franjas y cupos, y consultar la actividad del parqueadero.

## 1. Iniciar sesión

1. Abra http://localhost:5173/login.
2. Ingrese con una cuenta de rol `ADMIN`.
3. El sistema lo lleva al **Panel de administración**, con dos opciones: **Tarifas, franjas y cupos** y **Eventos y cobros**.

Las pantallas del operador no están disponibles para el administrador: si intenta abrirlas, verá **Acceso denegado**.

## 2. Gestionar cuentas de usuario

Las cuentas se crean desde la consola del servidor; no hay pantalla de registro ni cuentas predeterminadas.

```sh
java -jar backend/target/parking-spot-0.0.1-SNAPSHOT.jar --spring.main.web-application-type=none --spring.profiles.active=create-account
```

El asistente pide el rol (`ADMIN` u `OPERADOR`), el usuario, el nombre completo y la contraseña. Los detalles de preparación están en el [manual de instalación](manual-instalacion.md#6-crear-las-cuentas-de-usuario).

Recomendaciones:
- Cree una cuenta por persona; no comparta usuarios.
- Use contraseñas largas. El sistema las guarda cifradas con BCrypt.

## 3. Configurar tarifas, franjas y cupos

1. En el panel, entre a **Tarifas, franjas y cupos**.
2. Elija la **Sede**.
3. En **Franjas**, defina la hora de **Inicio diurno** y de **Inicio nocturno**. Cada franja termina cuando comienza la siguiente.
4. Para **Carros** y para **Motos**, defina:
   - **Tarifa diurna ($)**
   - **Tarifa nocturna ($)**
   - **Capacidad** (número de cupos)
5. Pulse **Guardar configuración**. El sistema confirma con **Configuración guardada.**

Reglas que conviene tener en cuenta:
- Si la tarifa de motos es `0`, las motos no generan cobro.
- Los cambios de tarifa aplican a los cobros nuevos; los cobros ya generados conservan su valor.
- La capacidad no puede quedar por debajo de los vehículos que están adentro en ese momento.
- Si el sistema muestra **No se pudo guardar.**, revise los valores y vuelva a intentarlo.

## 4. Consultar eventos y cobros

1. En el panel, entre a **Eventos y cobros**.
2. Elija **Eventos** o **Cobros**.
3. Use los filtros:

| Filtro | Uso |
| --- | --- |
| Placa | Busca una placa concreta |
| Desde / Hasta | Limita el rango de fechas |
| Tipo (eventos) | `INGRESO`, `VALIDACION` o `SALIDA` |
| Estado (cobros) | `PENDIENTE`, `PAGADO`, `VENCIDO` o `ANULADO` |

4. Pulse **Consultar** y navegue con **Anterior** y **Siguiente**.

Las horas se muestran en hora de Colombia (`America/Bogota`) y los valores en pesos colombianos.

## 5. Documentación técnica de la API

La API REST está documentada con Swagger en http://localhost:8080/swagger-ui/index.html. Allí se pueden revisar los endpoints, sus parámetros y las respuestas.

## 6. Mantenimiento

| Tarea | Cómo hacerla |
| --- | --- |
| Revisar que el sistema esté activo | Abrir http://localhost:8080/actuator/health y comprobar `UP` |
| Ver errores del backend | `docker compose logs -f backend` |
| Respaldar la base de datos | `docker compose exec db pg_dump -U parkingspot parkingspot > respaldo.sql` |
| Actualizar a una nueva versión | `git pull` y después `docker compose up -d --build` |
| Reiniciar los servicios | `docker compose restart` |

Más detalles en el [manual de instalación](manual-instalacion.md).
