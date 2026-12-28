"""Identidad de demostración preparada para autorización futura.

La Fase 2A no implementa autenticación. Este dependency permite que los
servicios reciban un actor y que, en una fase posterior, se sustituya por la
identidad corporativa aprobada sin reescribir la lógica de negocio.
"""

from __future__ import annotations

from dataclasses import dataclass

from fastapi import Depends


@dataclass(frozen=True)
class Actor:
    identifier: str
    display_name: str
    authenticated: bool = False


def get_actor() -> Actor:
    return Actor(
        identifier="demo-local",
        display_name="Sesión local de demostración",
        authenticated=False,
    )


ActorDep = Depends(get_actor)
