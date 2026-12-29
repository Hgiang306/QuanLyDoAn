import sys
sys.path.insert(0, '/mnt/d/Workspace/repo')

import asyncio
from application.server import app
from gatco.testing import SanicTestClient

async def test():
    client = SanicTestClient(app)
    headers = {
        'Cookie': 'X-USER-ID=94ca6225-737f-4670-bea2-e58c34ad21a1; X-TENANT-ID=default'
    }
    response = await client.get('/api/v1/project?results_per_page=100', headers=headers)
    print("STATUS:", response.status)
    print("BODY:", response.text)

if __name__ == '__main__':
    loop = asyncio.get_event_loop()
    loop.run_until_complete(test())

