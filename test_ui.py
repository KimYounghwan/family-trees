import asyncio
import os
import subprocess
import sys
import time
from playwright.async_api import async_playwright

BASE_URL = 'http://127.0.0.1:5000'

def reset_data():
    for f in ['data/nodes.csv', 'data/relationships.csv']:
        if os.path.exists(f):
            os.remove(f)

async def run_tests():
    reset_data()
    print('Starting Flask server...')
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
            page.on('console', lambda msg: print('CONSOLE:', msg.text, msg.type))
            page.on('pageerror', lambda err: print('PAGE ERROR:', err))

            # 1. 페이지 로드
            print('1. 페이지 로드')
            await page.goto(BASE_URL)
            await page.wait_for_selector('#nodes-layer')
            await asyncio.sleep(1)

            # 2. 초기 노드 6개 확인 (seedData)
            print('2. 초기 노드 개수 확인')
            nodes = await page.query_selector_all('.node')
            assert len(nodes) == 6, f'Expected 6 nodes, got {len(nodes)}'
            print(f'   OK: {len(nodes)} nodes found')

            # 3. 기준 노드 선택
            print('3. 기준 노드 "홍명보" 선택')
            await page.select_option('#select-base-node', label='홍명보')
            await asyncio.sleep(0.5)
            nicknames = await page.query_selector_all('.node-nickname')
            texts = [await n.inner_text() for n in nicknames]
            print(f'   Nicknames: {texts}')
            assert '나' in texts
            assert '아버지' in texts
            assert '어머니' in texts
            print('   OK: nicknames updated')

            # 4. 노드 클릭 시 컨텍스트 메뉴 표시
            print('4. 노드 클릭 시 컨텍스트 메뉴 표시')
            await page.click('.node')
            await asyncio.sleep(0.3)
            menu = await page.query_selector('#node-context-menu')
            assert await menu.is_visible(), 'Context menu should be visible'
            print('   OK: context menu visible')

            # 5. 수정 메뉴 선택 시 노드 정보 수정 폼 표시
            print('5. 수정 메뉴 선택 시 수정 폼 표시')
            await page.click('#ctx-edit')
            await page.wait_for_selector('#node-modal:not(.hidden)')
            print('   OK: edit modal opened')
            await page.click('#btn-cancel')
            await page.wait_for_selector('#node-modal.hidden', state='hidden')

            # 6. 연결 모달 열기
            print('6. 연결 모달 열기')
            await page.click('.node')
            await asyncio.sleep(0.3)
            await page.click('#ctx-connect')
            await page.wait_for_selector('#connect-modal:not(.hidden)')
            print('   OK: connect modal opened')
            await page.click('#btn-connect-cancel')
            await page.wait_for_selector('#connect-modal.hidden', state='hidden')

            # 7. 빈 화면 드래그로 캔버스 이동
            print('7. 캔버스 드래그 이동')
            container = await page.query_selector('#canvas-container')
            box = await container.bounding_box()
            await page.mouse.move(box['x'] + 100, box['y'] + 100)
            await page.mouse.down()
            await page.mouse.move(box['x'] + 200, box['y'] + 200)
            await page.mouse.up()
            await asyncio.sleep(0.3)
            print('   OK: canvas drag done')

            # 8. CSV 저장 (alert 감지)
            print('8. CSV 저장 버튼')
            page.on('dialog', lambda dialog: asyncio.create_task(dialog.accept()))
            await page.click('#btn-save')
            await asyncio.sleep(0.5)
            print('   OK: save triggered')

            # 9. CSV 파일 생성 확인
            print('9. CSV 파일 생성 확인')
            assert os.path.exists('data/nodes.csv')
            assert os.path.exists('data/relationships.csv')
            print('   OK: CSV files exist')

            # 10. CSV Export 다운로드 트리거
            print('10. CSV Export 버튼')
            async with page.expect_download() as download_info:
                await page.click('#btn-export')
            download = await download_info.value
            assert download.suggested_filename in ['nodes.csv', 'relationships.csv']
            print(f'   OK: export triggered ({download.suggested_filename})')

            await browser.close()
            print('\n모든 UI 테스트 통과')
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

if __name__ == '__main__':
    asyncio.run(run_tests())
