import requests

r = requests.post("http://127.0.0.1:9999/login", json={"username": "hgiang3625@gmail.com", "password": "123456"})
print("Status:", r.status_code)
print("Response:", r.text[:200])

