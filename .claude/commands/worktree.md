---
description: Crea un worktree en .trees/[nombre] y ejecuta el requerimiento ahí, aislado del código principal
argument-hint: <requerimiento a implementar>
allowed-tools: Bash(git worktree:*), Bash(git branch:*), Bash(git status:*), Bash(git -C:*), Read, Edit, Write, Glob, Grep
---

# Requerimiento

$ARGUMENTS

# Instrucciones

1. **Nombre**: deriva del requerimiento un nombre corto en kebab-case, sin acentos ni espacios (máx. ~30 caracteres). Ejemplo: "añadir sonido al limpiar líneas" → `sonido-lineas`.
2. **Comprobar**: si `.trees/[nombre]` ya existe o la rama `[nombre]` ya existe, añade un sufijo numérico (`-2`, `-3`, …).
3. **Crear el worktree** desde la raíz del repositorio:
   ```bash
   git worktree add .trees/[nombre] -b [nombre]
   ```
4. **Trabajar solo dentro del worktree**: todas las lecturas, ediciones y comandos deben usar rutas absolutas bajo `.trees/[nombre]/` (o `git -C .trees/[nombre] ...`). No modifiques ningún archivo del árbol principal.
5. **Ejecutar el requerimiento** dentro del worktree, siguiendo `CLAUDE.md` (todo en español, mantener `README.md` sincronizado si cambian controles o parámetros).
6. **No hagas commit ni push** salvo que el requerimiento lo pida.
7. **Al terminar**, informa:
   - Ruta del worktree y nombre de la rama.
   - Resumen de los cambios (`git -C .trees/[nombre] status --short`).
   - Cómo probarlo: `start .trees/[nombre]/index.html`.
   - Cómo integrarlo o descartarlo: `git merge [nombre]` / `git worktree remove .trees/[nombre]`.

Si `$ARGUMENTS` está vacío, pregunta al usuario cuál es el requerimiento antes de crear nada.
