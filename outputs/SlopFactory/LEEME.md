# Slop Factory · versión local 0.2.2

Abre **Abrir.cmd** en Windows. Utiliza Node.js 22.15 instalado en el equipo, SQLite y una ventana de Edge. El servicio escucha solo en 127.0.0.1, puerto 48267. Se detiene tras cinco minutos sin actividad ni ventanas conectadas. Si la ventana se queda sin conexión, vuelve a ejecutar el acceso.

## Primer proyecto

1. Atlas CRM es un ejemplo sin llamadas de chat. Sus mensajes y reglas de proyecto son ficticios. Las cuotas se consultan por cuenta incluso en la demo.
2. Pulsa **Vincular carpeta**. Elige una carpeta de confianza o «Crear dentro de otra carpeta» y escribe el nombre nuevo. No se trasladan archivos. Al abrir una sesión, las CLI pueden usar su configuración y herramientas locales.
3. Selecciona el agente, modelo y esfuerzo. Empieza con **Lectura**. Usa Enter para enviar y Mayús + Enter para otra línea. El modo Edición se activa expresamente y persiste en el chat durante la sesión de la interfaz hasta que lo desactives o cambies de agente. Revisa los cambios en tu editor.
4. En **Tareas** puedes crear subtareas y editar la dependencia que se dibuja en el mapa. Cambiar el responsable en el tablero organiza el trabajo. La ejecución empieza al enviar el mensaje en el chat.
5. En **Cambiar agente**, revisa las notas, elige el destino y pulsa **Preparar relevo**. La siguiente solicitud comparte también un extracto de hasta cinco mensajes, limitado a 3300 caracteres, además de las reglas. Evita incluir datos que no quieras comunicar al proveedor de destino. El historial completo queda en Slop Factory.

## Datos y alcance

- Se guardan chats, notas, asignaciones y reglas en el archivo local `%LOCALAPPDATA%\SlopFactory\slop-factory.db` sin cifrado propio. Los datos de la versión anterior se copiaron ahí. La base original, `%LOCALAPPDATA%\MissionControl\mission.db`, se conserva sin cambios como respaldo. Si falta la base nueva y existe la anterior, la aplicación usa la anterior en su ubicación, sin moverla ni copiarla. Desvincular desde Configuración elimina el historial local del proyecto y conserva la carpeta y las sesiones nativas. Para respaldar la base, cierra la aplicación y espera a que finalice el servicio antes de copiar el archivo.
- Codex usa App Server. Se prefiere el ejecutable de Codex Desktop y se toma el modelo del catálogo de esa versión. Ante un rechazo anterior, pulsa Recuperar mensaje para devolver el texto al editor sin enviarlo. El catálogo y los límites se consultan al abrir, cada dos minutos con la ventana visible y al actualizar. El consumo de cuenta puede incluir actividad externa. Los tokens por proyecto provienen de respuestas registradas en la aplicación. Un guion indica que no hay datos.
- Claude Code usa la CLI local con permisos no interactivos y herramientas limitadas. Si una acción no está autorizada se puede rechazar. Los modelos de Claude son alias y dependen de la cuenta. Las CLI utilizan la autenticación y facturación de sus entornos. Se requiere iniciar sesión en ellos.
- El modo lectura limita las herramientas y solicita lectura al agente. Usa solo proyectos de confianza. Los permisos, configuraciones y extensiones de terceros siguen dependiendo de cada CLI.
- Gemini utiliza Antigravity ACP. Las cuotas de Claude y Gemini y el enrutamiento automático siguen pendientes.
- La interfaz permite una ejecución por proyecto a la vez. Evita modificar los mismos archivos desde dos aplicaciones. Al detener una sesión revisa siempre si quedaron cambios parciales.



El encabezado abre el hilo del agente seleccionado en Codex o Claude Desktop. La flecha circular sincroniza el texto de los turnos completados.


## Anexar un proyecto existente

1. Pulsa **Anexar proyecto** en la barra lateral. También puedes entrar desde el botón + de Proyectos.
2. Elige Codex, Claude Code o Antigravity. Busca el nombre o la ruta y selecciona una carpeta. Si la carpeta ya está en Slop Factory se reutiliza el proyecto. Puedes repetir el proceso con otros servicios para esa misma ruta.
3. Elige un hilo existente o un chat nuevo. Pulsa **Anexar y abrir**. No se envían solicitudes de chat al vincular. Para incorporar más hilos repite la selección. Se copia el texto de los turnos disponibles del hilo seleccionado a la base local al sincronizar.
4. En Codex se usa el ID del proyecto para los hilos nuevos y el de sesión para reanudar. Claude Code detecta sesiones locales por carpeta. No se incluyen proyectos de la web de Claude, Cowork ni entornos remotos. Evita escribir desde las dos aplicaciones en el mismo hilo a la vez.
5. En Antigravity se conserva la referencia al proyecto y a la conversación. Si el origen carece de ruta puedes asociarlo a una carpeta existente de forma manual. Sin la CLI no se ejecutan turnos de Gemini. Las carpetas ausentes, proyectos de la nube y algunas sesiones sin metadatos no aparecen.

Los catálogos se leen localmente al abrir el selector. No se copian archivos de trabajo. Se guardan el nombre, la ruta y los identificadores seleccionados. El acceso a los índices locales depende de la versión instalada.


## Recuperar Claude Code

En un chat real, selecciona Claude y pulsa **Conectar Claude**. Autoriza el acceso en tu navegador y vuelve al chat. El botón de flecha circular consulta la sesión de Claude Code. Si el navegador no se abre, usa una terminal local y ejecuta claude auth login --claudeai. La sesión de la aplicación Claude Desktop puede ser distinta. Nunca pegues claves en el chat.

Tras un fallo, **Recuperar mensaje** devuelve la última pregunta al editor. Revisa el agente y pulsa Enviar. No hay reenvío automático. La renovación de la sesión no altera los chats locales.

En Windows la aplicación crea su propio proceso de Codex sin heredar la identidad interna del lanzador. Se mantienen el aislamiento y el modo de lectura o edición elegido.

En Claude Code, Lectura usa dontAsk con Read, Glob y Grep. Edición usa acceptEdits y añade Edit y Write. En ambos modos se excluye MCP global mediante --strict-mcp-config y se deja fuera la terminal. El modo se indica junto a cada respuesta nueva. Al volver a abrir la ventana se empieza en Lectura.

## Trabajo en los entornos nativos

Cada chat conserva el último identificador de sesión de cada agente. Al cambiar de agente se comparte el extracto del relevo. Al volver se recupera el hilo de ese agente. En Chat se consulta la sesión seleccionada al abrir, al regresar a la ventana, cada 20 segundos mientras esté visible y al pulsar sincronizar. Se copian turnos de texto a la base local. No se replican herramientas, razonamiento privado ni todo el contenido multimedia. Evita editar el mismo hilo simultáneamente.

- **Claude Code**. Escribe una instrucción y elige **Delegar en terminal** para trabajar con permisos interactivos. Confirma en la terminal de Claude Code las acciones que lo requieran. El texto pasa como argumento local, evita secretos. Si cancelas antes de recibir respuesta, usa **Recuperar borrador**. **Claude Desktop** pide abrir el hilo local mediante --desktop --resume. Solo se siguen sesiones de Code que mantengan el identificador y el registro local.
- **Codex**. Se busca el proyecto por carpeta o se crea al iniciar un hilo. Abrir en Codex lleva al hilo. Se recuperan turnos completados mediante thread/read.
- **Gemini**. Se usa agy ACP con los datos de Antigravity. Plan y Edición usan los modos plan y accept-edits. Las solicitudes adicionales de permisos se rechazan. Los chats nuevos quedan asociados a su carpeta bajo default-cli-project. Para trabajar en otro proyecto de Antigravity anexa un chat existente con la misma carpeta. El ejecutable oficial está en work/agy.exe relativo a la raíz del proyecto. Conserva esa carpeta al mover la aplicación.
