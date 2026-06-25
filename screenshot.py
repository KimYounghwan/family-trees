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

            # 노드 추가 모달 열고 친구 노드 추가 (아버지 기준 정렬)
            await page.click('#btn-add-node')
            await page.wait_for_selector('#node-modal:not(.hidden)')
            await page.fill('#node-name', '김친구')
            await page.fill('#node-nickname', '친구')
            await page.select_option('#node-align', label='아버지 (홍판서)')
            await page.click('#node-form button[type="submit"]')
            await page.wait_for_selector('#node-modal.hidden', state='hidden')
            await asyncio.sleep(0.5)

            await page.screenshot(path='family_tree_with_friend.png', full_page=False)
            print('Screenshot saved: family_tree_with_friend.png')

            await browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

if __name__ == '__main__':
    asyncio.run(main())
