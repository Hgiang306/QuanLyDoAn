import os

pids = [2458, 4003, 5558]
for pid in pids:
    try:
        with open(f"/proc/{pid}/environ", "rb") as f:
            data = f.read().decode("utf-8", errors="ignore").split("\0")
            print(f"=== PID {pid} ===")
            for line in data:
                if any(k in line for k in ["SQL", "DB", "URI", "CRM", "PG", "REDIS"]):
                    print("  ", line)
    except Exception as e:
        print(f"Error {pid}: {e}")

