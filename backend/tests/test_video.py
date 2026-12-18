from types import SimpleNamespace
from unittest.mock import Mock

from app import files


def test_unique_intervals(monkeypatch):
    state = {}
    clock = Mock(return_value=100)
    monkeypatch.setattr(files, "time", SimpleNamespace(time=clock))

    def rows(db, table, *args):
        if table is files.assets:
            return [{"data": {"duration": 10}}]
        return [{"id": 1, "data": state.copy()}] if state else []

    monkeypatch.setattr(files, "rows", rows)
    monkeypatch.setattr(files, "add", lambda db, t, a, **kw: state.update(a))
    monkeypatch.setattr(files, "save", lambda db, t, i, a: state.update(a))

    def tick(seq, pos, action="tick", tab="a"):
        clock.return_value += 3
        return files.track(
            None,
            1,
            1,
            1,
            {"fid": 1, "tab": tab, "seq": seq, "action": action, "pos": pos},
        )

    tick(1, 0, "play")
    assert "0%" in tick(2, 10, "ended")
    tick(3, 0, "play")
    assert "40%" in tick(4, 4)
    tick(5, 0, "seek")
    tick(6, 0, "play")
    assert "40%" in tick(7, 4)
    assert "40%" in tick(6, 6)
    assert "40%" in tick(1, 8, tab="b")
    tick(8, 4, "play")
    assert "просмотрено" not in tick(9, 8.9)
    assert "просмотрено" in tick(10, 9)
