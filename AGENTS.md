# Reglas del proyecto Slop Factory

## Privacidad del repositorio (regla general)

El repositorio de GitHub (https://github.com/sebargith/Slop-Factory) contiene solo la app base.

- Nunca subas ni incluyas en commits información de los prompts del usuario, de sus proyectos, de sus sesiones de Claude, Codex o Antigravity, ni otros datos personales.
- Quedan fuera de git: `HANDOFF.md`, `VISION.md`, `AI_PROTOCOL.md`, bases de datos (`*.db`), historiales y registros, capturas y maquetas (`outputs/*.png`, `outputs/*.zip`, subcarpetas de maquetas), `work/` salvo las pruebas sintéticas listadas en `.gitignore`, y binarios de terceros como `work/agy.exe`.
- Los datos de ejemplo del código deben ser ficticios (por ejemplo Atlas CRM). No uses rutas, nombres ni contenido reales del usuario en código, pruebas o mensajes de commit.
- Antes de cada commit revisa `git status` y el diff staged. Si dudas de que algo sea app base, déjalo fuera y pregunta.

## Git y GitHub

- Repositorio local en la raíz `D:\Slop Factory`. Remoto `origin`: https://github.com/sebargith/Slop-Factory.git. Rama principal `main`, que sigue a `origin/main`.
- `.gitignore` funciona como lista blanca: ignora todo (`*`) y permite solo los archivos de la app base. Para versionar un archivo nuevo de la app, añade su excepción `!ruta` en `.gitignore` en el mismo commit. Los archivos nuevos dentro de `outputs/SlopFactory/` ya están permitidos. En `work/` hay que añadir cada archivo de forma explícita.
- Archivos versionados: `README.md`, `CLAUDE.md`, `AGENTS.md`, `.gitignore`, `Abrir.cmd`, `outputs/SlopFactory/**` y, en `work/`, `package.json`, `package-lock.json`, `test.cjs`, `continuidad.mjs` y `console-test.mjs`.
- `CLAUDE.md` (Claude) y `AGENTS.md` (Codex) deben tener el mismo contenido. Si cambias uno, copia el cambio al otro.
- Mensajes de commit en español, breves y descriptivos. Un commit por cambio con sentido propio.
- Identidad de git: cuenta `sebargith` con su correo `noreply` de GitHub. No la cambies ni pongas otro correo en los commits.
- Haz commit y push solo cuando el usuario lo pida. No reescribas el historial publicado (`push --force`, `rebase` sobre `main`) sin autorización explícita.
- `gh` no está instalado. El push por HTTPS funciona con las credenciales guardadas en Windows.
