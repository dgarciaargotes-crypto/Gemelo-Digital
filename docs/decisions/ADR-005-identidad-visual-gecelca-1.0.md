# ADR-005 — Adoptar GECELCA Brand Spec 1.0 como sistema visual

- **Estado:** Aceptada por el usuario
- **Fecha:** 2026-10-30
- **Contexto:** El diseño anterior minimalista y la paleta parcial fueron reemplazados por una especificación JSON derivada de la presentación corporativa GECELCA 2026.

## Decisión

Adoptar la especificación `docs/UI_DESIGN_SYSTEM.md` y su representación estructurada `docs/brand/gecelca-brand-spec-v1.0.json` como fuente de verdad visual. Urbanist será la única fuente de interfaz; Arial se reserva para gráficas. La paleta incluye `#002F6D` y `#91D9EA`, resolviendo el HEX incompleto anterior. El tema por defecto sigue el sistema, con opciones Claro y Oscuro. El layout, logotipos, grafismos, componentes, responsive y accesibilidad siguen las reglas del sistema visual.

## Decisiones de separación

1. El JSON aporta identidad visual, no cambia el producto funcional: se mantiene el Gemelo Digital de motores.
2. No se importan módulos de la aplicación distinta “Medidas de Generación” ni sus datos de transformadores.
3. La instrucción de entregar un HTML único autocontenido no sustituye el stack modular React + TypeScript + Vite + FastAPI ya establecido para el producto. Puede usarse en una maqueta separada si se solicita.
4. Los grafismos y logotipos se usarán solo cuando se reciban los recursos originales autorizados.

## Consecuencias

- Actualizar `AGENTS.md`, `spec.md`, README, arquitectura, modelo de preferencias, roadmap, validación y tokens CSS.
- Eliminar de los requisitos cualquier selector Aptos y cualquier prohibición general de degradados; el degradado institucional del menú lateral sí está permitido.
- Validar contraste AA, legibilidad y experiencia responsive en ambas apariencias.
