# Slop Factory

Entorno de trabajo local para Windows desde el que se dirigen proyectos con **Codex**, **Claude Code** y **Gemini en Antigravity**, todo desde una misma conversación.

El proyecto y sus tareas pertenecen al usuario, y el agente que los ejecuta puede cambiar en cualquier momento. Si un proveedor alcanza su límite, puedes pasar el trabajo a otro con un relevo y seguir desde el mismo punto, sin perder el hilo común.

> Estado: versión local temprana (0.2.x). Algunas funciones están en validación; consulta [Limitaciones](#limitaciones).

## Funciones

- **Chat por proyecto** con Markdown, selección de agente, modelo, esfuerzo y permisos (Lectura o Edición).
- **Relevos entre agentes**: notas editables y un extracto breve del historial para que el siguiente agente continúe la tarea.
- **Tareas, tablero y mapa de dependencias** asociados al proyecto, con responsables intercambiables.
- **Cuotas y uso**: ventanas de cuota de Codex en porcentaje, tokens por respuesta y contexto de la sesión cuando el servicio los expone.
- **Protocolos compartidos**: reglas generales y del proyecto que se incluyen en cada solicitud.
- **Anexar proyectos existentes** desde Codex, Claude Code o Antigravity sin mover las carpetas.
- **Sincronización de turnos** hechos en la aplicación nativa sobre una sesión vinculada.

## Requisitos

- Windows 10 u 11.
- [Node.js](https://nodejs.org/) 22.15 o posterior (usa `node:sqlite`).
- Microsoft Edge, que abre la interfaz en modo aplicación. Si no está, se usa el navegador predeterminado.
- Al menos uno de estos agentes, instalado y con la sesión iniciada:
  - **Codex**: la aplicación Codex Desktop o la CLI `codex` en el `PATH`.
  - **Claude Code**: la CLI `claude` en el `PATH` o en `%USERPROFILE%\.local\bin`.
  - **Antigravity**: la CLI `agy` en el `PATH` o en `%LOCALAPPDATA%\agy\bin`.

La app no tiene dependencias de npm en tiempo de ejecución.

## Uso

1. Clona el repositorio en cualquier carpeta.
2. Ejecuta `Abrir.cmd` desde la raíz.
3. Se inicia un servicio local en `http://127.0.0.1:48267` y se abre la ventana. El servicio se detiene solo tras cinco minutos sin actividad ni ventanas conectadas.
4. Pulsa **Vincular carpeta** o **Anexar proyecto**, elige agente y modelo, y escribe en el chat. Empieza en modo **Lectura** y activa **Edición** solo cuando haga falta.

El proyecto *Atlas CRM* que aparece al empezar es una demostración con datos ficticios y no ejecuta agentes.

La guía detallada está en [`outputs/SlopFactory/LEEME.md`](outputs/SlopFactory/LEEME.md).

## Datos y privacidad

- Todo se queda en tu equipo. El servicio solo escucha en `127.0.0.1` y exige una clave por sesión y el origen local.
- Los chats, las tareas, las notas y las reglas se guardan sin cifrado propio en `%LOCALAPPDATA%\SlopFactory\slop-factory.db`. Usa la variable `SF_DATA` para cambiar la carpeta y `SF_PORT` para cambiar el puerto.
- Cada agente usa su propia autenticación, facturación, configuración y permisos. Antes de enviar un mensaje o preparar un relevo, revisa qué compartirás con el proveedor de destino.
- Al vincular un proyecto, la app no copia ni mueve sus archivos.

## Estructura

```
Abrir.cmd                   Lanzador desde la raíz
outputs/SlopFactory/
  server.mjs                Servidor HTTP local, estado en SQLite, API y relevos
  agents.mjs                Ejecución de Codex (App Server) y Claude Code (CLI)
  antigravity.mjs           Ejecución de Gemini en Antigravity (ACP)
  native.mjs                Descubrimiento de proyectos y sesiones nativas
  mirror.mjs                Importación de turnos desde las sesiones nativas
  ui.js, index.html,        Interfaz
  style.css, icons.js
work/                       Pruebas
```

## Pruebas

```powershell
cd work
npm install
cd ..
node work/continuidad.mjs    # relevos y tokens con conectores simulados
node work/test.cjs           # interfaz con Playwright y Edge sin ventana
node work/console-test.mjs   # argumentos de consola y sincronización sin duplicados
```

Las pruebas usan datos ficticios, puertos propios y bases temporales en `work/test/`. No envían solicitudes a los agentes.

## Limitaciones

- Una ejecución a la vez por proyecto. Evita editar los mismos archivos desde dos aplicaciones al mismo tiempo.
- Las cuotas solo se leen de Codex. Claude y Gemini todavía no muestran cuota.
- No hay enrutamiento automático de modelos, ejecución en paralelo, cola programada ni sincronización de archivos de reglas.
- El relevo crea una sesión nueva en el destino, con un contexto breve.
- Las sesiones nativas solo se reanudan si pertenecen a la misma carpeta del proyecto.

## Licencias de terceros

Se incluyen [markdown-it](outputs/SlopFactory/LICENSE-Markdown-it.txt) (MIT) e iconos de [Lucide](outputs/SlopFactory/LICENSE-Lucide.txt) (ISC).
