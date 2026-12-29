"""Atomic JSON writes and reentrant process locks for file-backed settings."""

import inspect
import json
import os
import tempfile
from contextlib import contextmanager
from functools import wraps
from threading import RLock, local

_thread_locks = {}
_registry_lock = RLock()
_state = local()


@contextmanager
def locked_file(path):
    path = os.path.abspath(path)
    with _registry_lock:
        lock = _thread_locks.setdefault(path, RLock())
    with lock:
        held = getattr(_state, 'held', set())
        if path in held:
            yield
            return
        with open(path + '.lock', 'a+b') as handle:
            if os.name == 'nt':
                import msvcrt
                handle.seek(0, os.SEEK_END)
                if handle.tell() == 0:
                    handle.write(b'0')
                    handle.flush()
                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_LOCK, 1)
            else:
                import fcntl
                fcntl.flock(handle, fcntl.LOCK_EX)
            _state.held = held | {path}
            try:
                yield
            finally:
                _state.held = held
                if os.name == 'nt':
                    handle.seek(0)
                    msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
                else:
                    fcntl.flock(handle, fcntl.LOCK_UN)


def atomic_json_write(path, data):
    with locked_file(path):
        temp_path = None
        try:
            with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=os.path.dirname(os.path.abspath(path)), delete=False) as handle:
                temp_path = handle.name
                json.dump(data, handle, ensure_ascii=False, indent=2)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(temp_path, path)
        finally:
            if temp_path and os.path.exists(temp_path):
                os.unlink(temp_path)


def serialize_file_updates(path):
    def decorate(fn):
        if inspect.iscoroutinefunction(fn):
            @wraps(fn)
            async def async_wrapper(*args, **kwargs):
                with locked_file(path):
                    return await fn(*args, **kwargs)
            return async_wrapper
        @wraps(fn)
        def wrapper(*args, **kwargs):
            with locked_file(path):
                return fn(*args, **kwargs)
        return wrapper
    return decorate
