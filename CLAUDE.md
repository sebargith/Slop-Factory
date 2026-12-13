# Reglas del proyecto Slop Factory

## Privacidad del repositorio (regla general)

El repositorio público (https://github.com/sebargith/Slop-Factory) contiene solo la app base.

- Nunca subas ni incluyas en commits información de los prompts del usuario, de sus proyectos, de sus sesiones de Claude, Codex o Antigravity, ni otros datos personales.
- Quedan fuera de git: `HANDOFF.md`, `VISION.md`, `AI_PROTOCOL.md`, bases de datos (`*.db`), historiales y registros, capturas y maquetas (`outputs/*.png`, `outputs/*.zip`, subcarpetas de maquetas), `work/` salvo las pruebas sintéticas listadas en `.gitignore`, y binarios de terceros como `work/agy.exe`.
- Los datos de ejemplo del código deben ser ficticios (por ejemplo Atlas CRM). No uses rutas, nombres ni contenido reales del usuario en código, pruebas o mensajes de commit.
- Antes de cada commit revisa `git status` y el diff staged. Si dudas de que algo sea app base, déjalo fuera y pregunta.
