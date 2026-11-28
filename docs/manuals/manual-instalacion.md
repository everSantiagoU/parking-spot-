# Manual de instalación y ejecución — Parking Spot

Este manual explica cómo instalar y ejecutar el MVP de Parking Spot en un equipo local. El sistema completo corre en contenedores: base de datos PostgreSQL, backend Spring Boot y frontend React. No usa servicios en la nube.

## 1. Requisitos

| Requisito | Detalle |
| --- | --- |
| Sistema operativo | Windows 10/11, macOS o Linux |
| Docker | Docker Desktop (Windows o macOS) o Docker Engine con Compose v2 (Linux) |
| Git | Para clonar el repositorio |
| Puertos libres | `5432` (PostgreSQL), `8080` (backend) y `5173` (frontend) |
| Navegador | Chrome, Edge o Firefox actualizado. La lectura de placas con cámara necesita una webcam y permiso del navegador |
| Solo para desarrollo | Java 21 (Temurin), Maven 3.9 y Node.js 22 |

## 2. Obtener el código

```sh
git clone https://github.com/everSantiagoU/parking-spot-.git
cd parking-spot-
```

## 3. Configurar las variables de entorno

Copie la plantilla y defina una contraseña propia para la base de datos:

```sh
cp .env.example .env              # Windows cmd: copy .env.example .env
```

| Variable | Valor de ejemplo | Para qué sirve |
| --- | --- | --- |
| `POSTGRES_DB` | `parkingspot` | Nombre de la base de datos |
| `POSTGRES_USER` | `parkingspot` | Usuario de PostgreSQL |
| `POSTGRES_PASSWORD` | *(definir)* | Contraseña de PostgreSQL |
| `DB_PORT` | `5432` | Puerto de PostgreSQL en el equipo |
| `SERVER_PORT` | `8080` | Puerto del backend |
| `FRONTEND_PORT` | `5173` | Puerto del frontend |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Origen que el backend acepta (CORS) |
| `VITE_API_BASE_URL` | `http://localhost:8080` | Dirección del backend que usa el navegador |
| `TZ` | `America/Bogota` | Zona horaria. El día operativo (06:00 a 05:59) depende de ella |

El archivo `.env` no se sube al repositorio. Si falta `POSTGRES_DB`, `POSTGRES_USER` o `POSTGRES_PASSWORD`, Docker Compose se detiene e indica cuál falta.

## 4. Construir y levantar el sistema

```sh
docker compose up -d --build
```

La primera vez tarda unos minutos, porque descarga las imágenes y compila el backend y el frontend. El backend espera a que PostgreSQL esté listo y, al arrancar, Flyway crea las tablas y carga los datos iniciales (sede principal, tarifas, franjas y cupos).

## 5. Verificar la instalación

```sh
docker compose ps
sh scripts/verificar-entorno.sh
```

| Servicio | Dirección |
| --- | --- |
| Aplicación web | http://localhost:5173 |
| Salud del backend | http://localhost:8080/actuator/health |
| Documentación de la API (Swagger) | http://localhost:8080/swagger-ui/index.html |
| PostgreSQL | `localhost:5432`, con el usuario y la contraseña de `.env` |

La dirección de salud debe responder `"status":"UP"`, con el componente `db` también en `UP`.

## 6. Crear las cuentas de usuario

El sistema no trae usuarios predeterminados. Cree al menos una cuenta de administrador y una de operador con el asistente de consola del backend:

```sh
mvn -f backend/pom.xml -DskipTests package
java -jar backend/target/parking-spot-0.0.1-SNAPSHOT.jar --spring.main.web-application-type=none --spring.profiles.active=create-account
```

El asistente pide el rol (`ADMIN` u `OPERADOR`), el usuario, el nombre completo y la contraseña. La contraseña no se muestra en pantalla y se guarda cifrada con BCrypt. Los operadores quedan asociados a la sede `Sede Principal`. Ejecute el comando una vez por cada cuenta. Para que el asistente llegue a la base, exporte antes `DB_URL`, `DB_USERNAME` y `DB_PASSWORD` con los valores de `.env` (por ejemplo `DB_URL=jdbc:postgresql://localhost:5432/parkingspot`).

## 7. Operación diaria de los contenedores

```sh
docker compose stop                 # Detiene los servicios
docker compose start                # Los vuelve a iniciar
docker compose logs -f backend      # Muestra los logs del backend
docker compose up -d --build        # Reconstruye tras actualizar el código
docker compose down                 # Elimina los contenedores y conserva los datos
docker compose down -v              # ⚠️ Elimina también la base de datos
```

Los datos se guardan en el volumen `parking-spot_parking-spot-data`, así que se conservan al reiniciar el equipo o los contenedores.

### Copia de seguridad y restauración de la base

```sh
docker compose exec db pg_dump -U parkingspot parkingspot > respaldo.sql
docker compose exec -T db psql -U parkingspot -d parkingspot < respaldo.sql
```

## 8. Ejecución para desarrollo

Para trabajar desde el IDE, levante solo la base de datos y ejecute el backend y el frontend por separado:

```sh
docker compose up -d db
mvn -f backend/pom.xml spring-boot:run        # Con DB_PASSWORD exportada
cd frontend && npm ci && npm run dev
```

Para correr las pruebas como lo hace la integración continua:

```sh
mvn -B -f backend/pom.xml verify              # Requiere Docker encendido (Testcontainers)
cd frontend && npm ci && npm test && npm run build
```

## 9. Problemas comunes

| Síntoma | Causa y solución |
| --- | --- |
| `port is already allocated` | Otro programa usa el puerto. Cambie `DB_PORT`, `SERVER_PORT` o `FRONTEND_PORT` en `.env`. Si cambia `SERVER_PORT`, actualice `VITE_API_BASE_URL`; si cambia `FRONTEND_PORT`, actualice `FRONTEND_ORIGIN`. |
| El backend se reinicia con `password authentication failed` | La contraseña de `.env` cambió después de crear la base. Vuelva a la contraseña anterior o borre el volumen con `docker compose down -v`. |
| La página carga pero no muestra datos | Revise `VITE_API_BASE_URL` y reconstruya el frontend con `docker compose up -d --build frontend`. |
| La cámara no se activa | El navegador no tiene permiso o no hay webcam. Permita la cámara en el candado de la barra de direcciones o digite la placa a mano. |
| `Credenciales inválidas.` al iniciar sesión | La cuenta no existe o la contraseña es incorrecta. Cree la cuenta con el paso 6. |
