# app/services/availability.py
from __future__ import annotations

from datetime import datetime, date, time, timedelta
from typing import List, Tuple, Optional


# ============================================================
# Pure availability / slot logic
#
# IMPORTANT:
# - Todos os datetimes aqui são NAIVE
# - Representam SEMPRE hora LOCAL do negócio
# - Conversões UTC <-> local acontecem fora deste módulo
# ============================================================


def _overlaps(
    a_start: datetime,
    a_end: datetime,
    b_start: datetime,
    b_end: datetime,
) -> bool:
    """
    True se dois intervalos [a_start, a_end) e [b_start, b_end) se sobrepõem.
    """
    return a_start < b_end and b_start < a_end


def _subtract_blocks(
    base: List[Tuple[datetime, datetime]],
    blocks: List[Tuple[datetime, datetime]],
) -> List[Tuple[datetime, datetime]]:
    """
    Remove 'blocks' (appointments, exceções) de uma lista base de janelas livres.

    Todos os datetimes são naive e na mesma timezone lógica (local do negócio).
    """
    result = base

    for b_start, b_end in blocks:
        new_result: List[Tuple[datetime, datetime]] = []

        for a_start, a_end in result:
            if not _overlaps(a_start, a_end, b_start, b_end):
                new_result.append((a_start, a_end))
                continue

            # parte antes do bloqueio
            if a_start < b_start:
                new_result.append((a_start, min(a_end, b_start)))

            # parte depois do bloqueio
            if b_end < a_end:
                new_result.append((max(a_start, b_end), a_end))

        # remove janelas inválidas
        result = [(s, e) for (s, e) in new_result if e > s]

    return result


def generate_slots_for_day(
    business_day: date,
    working_spans: List[Tuple[time, time]],
    duration_min: int,
    buffer_min: int,
    blocks: List[Tuple[datetime, datetime]],
    step_min: Optional[int] = None,
) -> List[Tuple[datetime, datetime]]:
    """
    Gera slots livres para um dia específico.

    - business_day: date (local do negócio)
    - working_spans: [(start_time, end_time)] em time (local)
    - duration_min: duração do serviço (min)
    - buffer_min: buffer após o serviço (min)
    - blocks: [(start_dt, end_dt)] datetimes NAIVE (local) a excluir
    - step_min: passo entre slots (default = duration + buffer)

    Retorna:
    - Lista de (start_dt, end_dt) NAIVE (local do negócio)
    """

    step = step_min or (duration_min + buffer_min)

    # construir janelas livres iniciais a partir do horário de trabalho
    free_windows = [
        (
            datetime.combine(business_day, start),
            datetime.combine(business_day, end),
        )
        for (start, end) in working_spans
    ]

    # remover appointments / exceções
    free_windows = _subtract_blocks(free_windows, blocks)

    slots: List[Tuple[datetime, datetime]] = []
    duration_td = timedelta(minutes=duration_min)
    step_td = timedelta(minutes=step)

    for win_start, win_end in free_windows:
        cursor = win_start
        while cursor + duration_td <= win_end:
            slots.append((cursor, cursor + duration_td))
            cursor += step_td

    return slots


def iso(dt: datetime) -> str:
    """
    Helper simples para serializar datetime NAIVE em ISO.
    Conversão para UTC acontece fora deste módulo.
    """
    return dt.isoformat()
