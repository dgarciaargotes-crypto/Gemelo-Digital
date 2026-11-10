# ADR-022 — Condición por ensayo y condición global calculadas por reglas

- **Estado:** Aceptada por el usuario en su principio (2026-11-09). El diseño está pendiente de aprobación y faltan los criterios técnicos. No hay código.
- **Fecha:** 2026-11-09
- **Relacionada con:** FR-07, FR-14; CA-11, CA-36 y CA-37; ADR-014, ADR-015 y ADR-021; Hito 3D
- **Modifica:** el principio «el sistema no clasifica» de `docs/modules/PRUEBA_MOTOR.md` y la regla 40 de AGENTS en su primera redacción

## Contexto

Hasta el 2026-11-09 el proyecto seguía la instrucción de la Fase 3: no inventar una clasificación automática ni un porcentaje de salud, y no convertir los límites informativos en criterios de aprobación. La primera especificación de FR-14 guardaba los estados y la condición global solo como declaraciones del informe del contratista.

El usuario decidió que la aplicación **calcule la condición global** de acuerdo con las normas y la documentación, y entregó la lista de referencias (IEEE Std 112, 1415, 43, 286 y 519; NEMA MG-1; EPRI; DOBLE; ABB-MARCOMBO; ABECEDARIO; ISO 10816).

## Decisión

1. **La aplicación clasifica las pruebas eléctricas** en los niveles del contrato: `NORMAL`, `OBSERVACION`, `PRECAUCION` y `SEVERO`. `NO APLICA` y `NO TEST` describen ensayos que no participan.
2. **La condición por ensayo sale de una regla versionada** del catálogo de reglas técnicas (FR-07). Cada regla registra parámetro, modo, unidad, condición de medida, umbrales por nivel, referencia, edición, cláusula o tabla, aprobador y vigencia.
3. **La condición global es el peor nivel entre los ensayos aplicables** de la campaña. Es la regla que trae el contrato.
4. **Una regla sin fuente, edición, alcance y aprobador no calcula** (CA-11). Su ensayo aparece como «sin criterio aprobado», no participa en la condición global y la interfaz lo advierte.
5. **Ningún umbral se inventa ni se atribuye a una cláusula no leída.** Los criterios del informe (un umbral por parámetro) se cargan como punto de partida en estado `referencia_pendiente`. Los umbrales por nivel los entrega el usuario o el responsable técnico.
6. **Dos criterios, activables por separado (decisión del usuario):** el **criterio por normativas**, que aplica las reglas aprobadas, y el **criterio de la contratista**, que usa los estados que declara el informe. Las dos condiciones se guardan siempre; la configuración decide cuáles se muestran. Con los dos activos se ven lado a lado, sin mezclarse. Ninguna condición se muestra sin el nombre de su criterio. Detalle en `docs/modules/ELECTRICAL_REPORT_IMPORT.md` §6.5.
7. **La evaluación guarda la versión de la regla.** Cambiar una regla no recalcula en silencio las campañas ya aprobadas; recalcular es una acción explícita que deja registro.
8. **La condición se calcula sobre el borrador como dato provisional** y queda fija al aprobar la sección.
9. **Se mantiene la prohibición de porcentajes e índices numéricos de salud.** El resultado es un nivel con su explicación: qué ensayo lo determinó, con qué valor y con qué regla.
10. **Alcance:** pruebas eléctricas. Vibraciones y termografía siguen sin clasificación automática hasta que el usuario lo pida.

## Consecuencias

- El Hito 3D debe entregar el catálogo de referencias normativas y el modelo de evaluaciones de forma que admita evaluaciones **calculadas por regla**, evaluaciones **declaradas por un informe** y evaluaciones **del ingeniero**, sin mezclarlas.
- El criterio por normativas no puede activarse hasta tener la tabla de criterios (decisión abierta D-11 de `docs/modules/ELECTRICAL_REPORT_IMPORT.md`). El criterio de la contratista funciona con el informe aprobado.
- Los rangos informativos de los parámetros (ADR-014) siguen sin ser criterios: el criterio vive en la regla, con su fuente.
- La condición calculada es una ayuda para el ingeniero. No crea órdenes de trabajo ni recomendaciones automáticas (AGENTS 14).

## Riesgos

- **Criterios incompletos:** si solo algunas reglas están aprobadas, la condición global refleja solo esos ensayos. Se mitiga mostrando cuántos ensayos participaron y cuáles no.
- **Ediciones de las normas:** `docs/NORMAS_TECNICAS.md` advierte que IEEE 43-2013 figura como inactiva en el catálogo de IEEE. Cada regla debe indicar la edición realmente consultada.
- **Diferencias con el contratista:** la condición calculada puede no coincidir con la del informe. Es información útil, no un error, y debe poder explicarse desde la regla.
