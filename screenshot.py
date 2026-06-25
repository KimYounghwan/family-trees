import asyncio
import os
import subprocess
import sys
import time
from playwright.async_api import async_playwright

BASE_URL = 'http://127.0.0.1:5000'

async def main():
    proc = subprocess.Popen(
        [sys.executable, 'app.py'],
        cwd=r'C:\Users\mbcac\OneDrive\Desktop\AI+X\4.생성형AI\my_app_01',
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding='utf-8'
    )
    time.sleep(3)

    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page(viewport={'width': 1280, 'height': 800})
            await page.goto(BASE_URL)
            await page.wait_for_selector('#nodes-layer')
            await asyncio.sleep(1)

            # 기준 노드 선택
            await page.select_option('#select-base-node', label='홍명보')
            await asyncio.sleep(0.5)

            # 기본 화면 스크린샷
            await page.screenshot(path='family_tree.png', full_page=False)
            print('Screenshot saved: family_tree.png')

            # 노드 클릭 후 컨텍스트 메뉴 스크린샷
            await page.click('.node')
            await asyncio.sleep(0.3)
            await page.screenshot(path='family_tree_context_menu.png', full_page=False)
            print('Screenshot saved: family_tree_context_menu.png')

            # 연결 모달 스크린샷
            await page.click('#ctx-connect')
            await asyncio.sleep(0.3)
            await page.screenshot(path='family_tree_connect_modal.png', full_page=False)
            print('Screenshot saved: family_tree_connect_modal.png')

            # SVG 라인 개수 확인
            lines = await page.query_selector_all('#relation-layer line')
            print(f'SVG line count: {len(lines)}')

            await browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

if __name__ == '__main__':
    asyncio.run(main())
