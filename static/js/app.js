(function () {
    'use strict';

    const App = {
        nodes: [],
        relationships: [],
        rootNodeId: null,
        selectedNodeId: null,
        selectedRelationId: null,
        scale: 1,
        panX: 0,
        panY: 0,
        nextId: 1,

        // 드래그 상태
        dragMode: null, // 'node' | 'anchor' | 'pan'
        dragNodeId: null,
        dragAnchorType: null,
        dragStartX: 0,
        dragStartY: 0,
        dragCurrentX: 0,
        dragCurrentY: 0,
        tempLine: null,

        // 터치 핀치
        pinchStartDist: 0,
        pinchStartScale: 1,

        init() {
            this.cacheDOM();
            this.bindEvents();
            this.loadSampleData();
            this.render();
            this.updateRootLabel();
        },

        loadSampleData() {
            // 예시 데이터: 나, 아빠, 엄마, 이모, 고모
            const me = this.createNode(0, 0, {
                name: '나',
                nickname: '나',
                gender: 'male',
                birthdate: '1990-01-01'
            });
            const dad = this.createNode(0, 0, {
                name: '아빠',
                nickname: '아빠',
                gender: 'male',
                birthdate: '1960-01-01'
            });
            const mom = this.createNode(0, 0, {
                name: '엄마',
                nickname: '엄마',
                gender: 'female',
                birthdate: '1962-01-01'
            });
            const emo = this.createNode(0, 0, {
                name: '이모',
                nickname: '이모',
                gender: 'female',
                birthdate: '1965-01-01'
            });
            const gomo = this.createNode(0, 0, {
                name: '고모',
                nickname: '고모',
                gender: 'female',
                birthdate: '1958-01-01'
            });

            // 기준 노드: 나
            this.rootNodeId = me.id;

            // 관계 설정 (silent: 알림/자동정렬 없이 일괄 설정)
            this.createRelationship(dad.id, me.id, 'parent-child', true);
            this.createRelationship(mom.id, me.id, 'parent-child', true);
            this.createRelationship(mom.id, emo.id, 'sibling', true);
            this.createRelationship(mom.id, gomo.id, 'sibling', true);

            // 자동 정렬로 배치
            this.autoLayout();
        },

        cacheDOM() {
            this.canvas = document.getElementById('canvas');
            this.canvasWrapper = document.getElementById('canvas-wrapper');
            this.nodeLayer = document.getElementById('node-layer');
            this.relationLayer = document.getElementById('relation-layer');
            this.rootLabel = document.getElementById('root-node-label');

            this.modal = document.getElementById('edit-modal');
            this.relationModal = document.getElementById('relation-modal');
            this.modalPhoto = '';
            this.editName = document.getElementById('edit-name');
            this.editNickname = document.getElementById('edit-nickname');
            this.editGender = document.getElementById('edit-gender');
            this.editPhone = document.getElementById('edit-phone');
            this.editBirthdate = document.getElementById('edit-birthdate');
            this.editPhoto = document.getElementById('edit-photo');
            this.editPhotoPreview = document.getElementById('edit-photo-preview');

            this.btnAddNode = document.getElementById('btn-add-node');
            this.btnSetRoot = document.getElementById('btn-set-root');
            this.btnLayout = document.getElementById('btn-layout');
            this.btnSave = document.getElementById('btn-save');
            this.btnLoad = document.getElementById('btn-load');
            this.fileLoad = document.getElementById('file-load');
            this.btnEditSave = document.getElementById('btn-edit-save');
            this.btnEditCancel = document.getElementById('btn-edit-cancel');
            this.btnEditDelete = document.getElementById('btn-edit-delete');
            this.relationButtons = document.querySelectorAll('.relation-btn');
            this.btnRelationCancel = document.getElementById('btn-relation-cancel');
        },

        bindEvents() {
            // 메뉴
            this.btnAddNode.addEventListener('click', () => this.addNodeCenter());
            this.btnSetRoot.addEventListener('click', () => this.startSetRoot());
            this.btnLayout.addEventListener('click', () => this.autoLayout());
            this.btnSave.addEventListener('click', () => this.saveCSV());
            this.btnLoad.addEventListener('click', () => this.fileLoad.click());
            this.fileLoad.addEventListener('change', (e) => this.loadCSV(e.target.files[0]));

            // 수정 모달
            this.btnEditSave.addEventListener('click', () => this.saveEdit());
            this.btnEditCancel.addEventListener('click', () => this.closeModal());
            this.btnEditDelete.addEventListener('click', () => this.deleteSelectedNode());
            this.editPhoto.addEventListener('change', (e) => this.previewPhoto(e.target.files[0]));

            // 관계 종류 선택 모달
            this.relationButtons.forEach(btn => {
                btn.addEventListener('click', () => this.confirmRelation(btn.dataset.type));
            });
            this.btnRelationCancel.addEventListener('click', () => this.cancelRelation());

            // 캔버스
            this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
            window.addEventListener('pointermove', (e) => this.onPointerMove(e));
            window.addEventListener('pointerup', (e) => this.onPointerUp(e));
            this.canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
            this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

            // 터치 핀치
            this.canvas.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: false });
            this.canvas.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
            this.canvas.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: false });
        },

        // 좌표 변환
        screenToWorld(sx, sy) {
            return {
                x: (sx - this.panX) / this.scale,
                y: (sy - this.panY) / this.scale
            };
        },

        worldToScreen(wx, wy) {
            return {
                x: wx * this.scale + this.panX,
                y: wy * this.scale + this.panY
            };
        },

        // 노드 관리
        createNode(x, y, data = {}) {
            const id = 'node-' + (this.nextId++);
            const node = {
                id,
                x: x,
                y: y,
                name: data.name || '이름',
                nickname: data.nickname || '',
                gender: data.gender || 'male',
                phone: data.phone || '',
                birthdate: data.birthdate || '',
                photo: data.photo || ''
            };
            this.nodes.push(node);
            return node;
        },

        getNode(id) {
            return this.nodes.find(n => n.id === id);
        },

        addNodeCenter() {
            const center = this.screenToWorld(this.canvasWrapper.clientWidth / 2, this.canvasWrapper.clientHeight / 2);
            const node = this.createNode(center.x, center.y);
            this.selectedNodeId = node.id;
            this.openEditModal(node.id);
            this.render();
            this.autoLayout();
        },

        deleteNode(id) {
            this.nodes = this.nodes.filter(n => n.id !== id);
            this.relationships = this.relationships.filter(r => r.source_id !== id && r.target_id !== id);
            if (this.rootNodeId === id) this.rootNodeId = null;
            if (this.selectedNodeId === id) this.selectedNodeId = null;
            this.render();
        },

        deleteSelectedNode() {
            if (this.selectedNodeId) {
                this.deleteNode(this.selectedNodeId);
                this.closeModal();
            }
        },

        // 관계 관리
        createRelationship(sourceId, targetId, type, silent = false) {
            const exists = this.relationships.some(r => {
                if (r.type !== type) return false;
                if (type === 'sibling' || type === 'spouse') {
                    return (r.source_id === sourceId && r.target_id === targetId) ||
                           (r.source_id === targetId && r.target_id === sourceId);
                }
                return r.source_id === sourceId && r.target_id === targetId;
            });
            if (exists) return null;

            const id = 'rel-' + (this.nextId++);
            this.relationships.push({
                id,
                source_id: sourceId,
                target_id: targetId,
                type
            });
            this.calculateNicknames();
            if (!silent) {
                this.autoLayout();
            }
            return id;
        },

        deleteRelationship(id) {
            this.relationships = this.relationships.filter(r => r.id !== id);
            this.selectedRelationId = null;
            this.calculateNicknames();
            this.render();
        },

        // 기준 노드
        startSetRoot() {
            this.canvas.style.cursor = 'crosshair';
            const handler = (e) => {
                const nodeEl = e.target.closest('.node');
                if (nodeEl) {
                    e.stopPropagation();
                    this.rootNodeId = nodeEl.dataset.id;
                    this.updateRootLabel();
                    this.calculateNicknames();
                    this.render();
                }
                this.canvas.style.cursor = '';
                this.canvas.removeEventListener('click', handler);
            };
            this.canvas.addEventListener('click', handler);
        },

        updateRootLabel() {
            const root = this.getNode(this.rootNodeId);
            this.rootLabel.textContent = '기준 노드: ' + (root ? root.name : '없음');
        },

        // 렌더링
        render() {
            this.updateTransform();
            this.renderNodes();
            this.renderRelations();
        },

        updateTransform() {
            this.canvas.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.scale})`;
        },

        renderNodes() {
            // 기존 노드 엘리먼트 재사용을 위해 map으로 관리
            const existing = new Map();
            this.nodeLayer.querySelectorAll('.node').forEach(el => {
                existing.set(el.dataset.id, el);
            });

            this.nodes.forEach(node => {
                let el = existing.get(node.id);
                if (!el) {
                    el = this.buildNodeElement(node);
                    this.nodeLayer.appendChild(el);
                } else {
                    existing.delete(node.id);
                    this.updateNodeElement(el, node);
                }
                el.style.left = node.x + 'px';
                el.style.top = node.y + 'px';
            });

            // 남은 것 제거
            existing.forEach(el => el.remove());
        },

        buildNodeElement(node) {
            const el = document.createElement('div');
            el.className = 'node';
            el.dataset.id = node.id;
            el.innerHTML = `
                <div class="photo-area">
                    <div class="no-photo">사진</div>
                </div>
                <div class="anchor left" data-anchor="left"></div>
                <div class="anchor right" data-anchor="right"></div>
                <div class="anchor bottom" data-anchor="bottom"></div>
                <div class="info">
                    <div class="nickname"></div>
                    <div class="name"></div>
                    <div class="phone"></div>
                    <div class="birthdate"></div>
                </div>
            `;

            // 사진 클릭
            el.querySelector('.photo-area').addEventListener('pointerdown', (e) => {
                e.stopPropagation();
                this.selectedNodeId = node.id;
                el.classList.toggle('show-anchors');
                this.render();
            });

            // 이름 클릭
            el.querySelector('.name').addEventListener('pointerdown', (e) => {
                e.stopPropagation();
                this.selectedNodeId = node.id;
                this.openEditModal(node.id);
            });

            // 연결점 드래그
            el.querySelectorAll('.anchor').forEach(anchor => {
                anchor.addEventListener('pointerdown', (e) => {
                    e.stopPropagation();
                    this.startAnchorDrag(e, node.id, anchor.dataset.anchor);
                });
            });

            // 노드 드래그
            el.addEventListener('pointerdown', (e) => {
                if (e.target.closest('.anchor')) return;
                if (e.target.closest('.photo-area')) return; // 사진 영역은 별도 처리
                e.stopPropagation();
                this.startNodeDrag(e, node.id);
            });

            return el;
        },

        updateNodeElement(el, node) {
            const isRoot = node.id === this.rootNodeId;
            const isSelected = node.id === this.selectedNodeId;
            el.classList.toggle('root-node', isRoot);
            el.classList.toggle('selected', isSelected);

            const photoArea = el.querySelector('.photo-area');
            if (node.photo) {
                photoArea.innerHTML = `<img src="${node.photo}" alt="photo">`;
            } else {
                photoArea.innerHTML = `<div class="no-photo">사진</div>`;
            }

            const displayNickname = this.getDisplayNickname(node.id);
            el.querySelector('.nickname').textContent = displayNickname || '';
            el.querySelector('.name').textContent = node.name || '이름';
            el.querySelector('.phone').textContent = node.phone || '';
            el.querySelector('.birthdate').textContent = node.birthdate || '';
        },

        renderRelations() {
            const existing = new Map();
            this.relationLayer.querySelectorAll('path').forEach(el => {
                existing.set(el.dataset.id, el);
            });

            this.relationships.forEach(rel => {
                const source = this.getNode(rel.source_id);
                const target = this.getNode(rel.target_id);
                if (!source || !target) return;

                let el = existing.get(rel.id);
                if (!el) {
                    el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                    el.dataset.id = rel.id;
                    el.addEventListener('pointerdown', (e) => {
                        e.stopPropagation();
                        this.selectedRelationId = rel.id;
                        this.render();
                        if (confirm('이 관계를 삭제하시겠습니까?')) {
                            this.deleteRelationship(rel.id);
                        }
                    });
                    this.relationLayer.appendChild(el);
                } else {
                    existing.delete(rel.id);
                }

                const d = this.getConnectionPath(source, target, rel.type);
                el.setAttribute('d', d);
                el.setAttribute('class', rel.type + (rel.id === this.selectedRelationId ? ' selected' : ''));
                el.setAttribute('fill', 'none');
                el.setAttribute('vector-effect', 'non-scaling-stroke');
                // CSS 문제 배제를 위한 인라인 스타일
                const strokeColors = {
                    'sibling': '#87CEEB',
                    'parent-child': '#000000',
                    'spouse': '#FF69B4'
                };
                el.setAttribute('stroke', strokeColors[rel.type] || '#000000');
                el.setAttribute('stroke-width', rel.id === this.selectedRelationId ? '4' : '3');
            });

            if (this.relationships.length === 0) {
                console.log('[renderRelations] relationships is empty');
            } else {
                console.log('[renderRelations] drawing', this.relationships.length, 'relations');
            }
            });

            existing.forEach(el => el.remove());
        },

        getConnectionPath(source, target, type) {
            const nodeHalfWidth = 70;  // 노드 너비의 절반
            const nodeHalfHeight = 90; // 노드 높이의 절반

            if (!source || !target || isNaN(source.x) || isNaN(source.y) || isNaN(target.x) || isNaN(target.y)) {
                console.warn('[getConnectionPath] invalid source/target', source, target);
                return '';
            }

            if (type === 'spouse' || type === 'sibling') {
                // 형제/부부: 수평 직선 (노드 옆면에서 시작/끝)
                const leftNode = source.x < target.x ? source : target;
                const rightNode = source.x < target.x ? target : source;
                const x1 = leftNode.x + nodeHalfWidth;
                const y1 = leftNode.y;
                const x2 = rightNode.x - nodeHalfWidth;
                const y2 = rightNode.y;
                return `M ${x1} ${y1} L ${x2} ${y2}`;
            }

            if (type === 'parent-child') {
                // 부모-자식: 부모 아래 → 수직 → 수평 → 자식 위 (T자형 엘보)
                const parent = source;
                const child = target;
                const startX = parent.x;
                const startY = parent.y + nodeHalfHeight;
                const endX = child.x;
                const endY = child.y - nodeHalfHeight;
                const midY = (startY + endY) / 2;
                return `M ${startX} ${startY} L ${startX} ${midY} L ${endX} ${midY} L ${endX} ${endY}`;
            }

            // 기본: 중심 연결
            return `M ${source.x} ${source.y} L ${target.x} ${target.y}`;
        },

        // 포인터 이벤트
        onPointerDown(e) {
            if (e.button !== 0 && e.pointerType === 'mouse') return;

            const target = e.target;
            if (target.closest('.node')) return; // 노드 처리는 노드에서
            if (target.tagName === 'path') return; // 관계선 처리는 관계선에서

            // 빈 캔버스 클릭: 연결점 숨김 + 패닝 시작
            this.nodeLayer.querySelectorAll('.node.show-anchors').forEach(el => {
                el.classList.remove('show-anchors');
            });
            this.selectedNodeId = null;
            this.selectedRelationId = null;
            this.render();

            this.dragMode = 'pan';
            this.dragStartX = e.clientX;
            this.dragStartY = e.clientY;
            this.canvas.classList.add('grabbing');
        },

        onPointerMove(e) {
            if (!this.dragMode) return;

            if (this.dragMode === 'pan') {
                const dx = e.clientX - this.dragStartX;
                const dy = e.clientY - this.dragStartY;
                this.panX += dx;
                this.panY += dy;
                this.dragStartX = e.clientX;
                this.dragStartY = e.clientY;
                this.updateTransform();
            } else if (this.dragMode === 'node') {
                const world = this.screenToWorld(e.clientX, e.clientY);
                const node = this.getNode(this.dragNodeId);
                if (node) {
                    node.x = world.x - this.dragOffsetX;
                    node.y = world.y - this.dragOffsetY;
                    this.render();
                }
            } else if (this.dragMode === 'anchor') {
                this.dragCurrentX = e.clientX;
                this.dragCurrentY = e.clientY;
                this.updateTempLine(e.clientX, e.clientY);
            }
        },

        onPointerUp(e) {
            if (this.dragMode === 'anchor') {
                if (this.tempLine) {
                    this.tempLine.remove();
                    this.tempLine = null;
                }
                this.finishAnchorDrag(e);
            }
            this.dragMode = null;
            this.dragNodeId = null;
            this.dragAnchorType = null;
            this.canvas.classList.remove('grabbing');
            if (this.tempLine) {
                this.tempLine.remove();
                this.tempLine = null;
            }
        },

        // 노드 드래그
        startNodeDrag(e, nodeId) {
            this.dragMode = 'node';
            this.dragNodeId = nodeId;
            const node = this.getNode(nodeId);
            const world = this.screenToWorld(e.clientX, e.clientY);
            this.dragOffsetX = world.x - node.x;
            this.dragOffsetY = world.y - node.y;
            this.selectedNodeId = nodeId;
            this.render();
        },

        // 연결점 드래그
        startAnchorDrag(e, nodeId, anchorType) {
            this.dragMode = 'anchor';
            this.dragNodeId = nodeId;
            this.dragAnchorType = anchorType;
            this.dragStartX = e.clientX;
            this.dragStartY = e.clientY;
            this.dragCurrentX = e.clientX;
            this.dragCurrentY = e.clientY;

            const node = this.getNode(nodeId);
            const screen = this.worldToScreen(node.x, node.y);

            this.tempLine = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            this.tempLine.setAttribute('d', `M ${node.x} ${node.y} L ${node.x} ${node.y}`);
            this.tempLine.setAttribute('class', 'drag-line');
            this.tempLine.setAttribute('fill', 'none');
            this.relationLayer.appendChild(this.tempLine);
        },

        updateTempLine(clientX, clientY) {
            if (!this.tempLine) return;
            const world = this.screenToWorld(clientX, clientY);
            const start = this.tempLine.getAttribute('d').split(' ').slice(1, 3).join(' ');
            this.tempLine.setAttribute('d', `M ${start} L ${world.x} ${world.y}`);
        },

        finishAnchorDrag(e) {
            const sourceId = this.dragNodeId;
            if (!sourceId) return;

            const targetEl = document.elementFromPoint(e.clientX, e.clientY);
            const nodeEl = targetEl ? targetEl.closest('.node') : null;

            let targetId = null;
            let newNode = null;

            if (nodeEl) {
                targetId = nodeEl.dataset.id;
                if (targetId === sourceId) return;
            } else {
                // 빈 바닥에 놓으면 새 노드 생성
                const world = this.screenToWorld(e.clientX, e.clientY);
                newNode = this.createNode(world.x, world.y);
                targetId = newNode.id;
            }

            // 관계 종류 선택 모달 열기
            this.pendingRelation = { sourceId, targetId, newNode };
            this.openRelationModal();
        },

        openRelationModal() {
            this.relationModal.classList.remove('hidden');
        },

        closeRelationModal() {
            this.relationModal.classList.add('hidden');
            this.pendingRelation = null;
        },

        confirmRelation(type) {
            if (!this.pendingRelation) return;
            const { sourceId, targetId, newNode } = this.pendingRelation;

            if (type === 'spouse') {
                this.createRelationship(sourceId, targetId, 'spouse');
            } else if (type === 'sibling') {
                this.createRelationship(sourceId, targetId, 'sibling');
            } else if (type === 'parent-child') {
                this.createRelationship(sourceId, targetId, 'parent-child');
            }

            if (newNode) {
                this.selectedNodeId = newNode.id;
                this.openEditModal(newNode.id);
            }

            this.closeRelationModal();
            this.calculateNicknames();
            this.render();
        },

        cancelRelation() {
            if (this.pendingRelation && this.pendingRelation.newNode) {
                this.deleteNode(this.pendingRelation.newNode.id);
            }
            this.closeRelationModal();
        },

        // 휠 줌
        onWheel(e) {
            e.preventDefault();
            const zoomIntensity = 0.001;
            const delta = -e.deltaY * zoomIntensity;
            const newScale = Math.min(Math.max(0.2, this.scale + delta), 3);

            const rect = this.canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;

            // 마우스 커서 위치를 기준으로 줌
            this.panX = mouseX - (mouseX - this.panX) * (newScale / this.scale);
            this.panY = mouseY - (mouseY - this.panY) * (newScale / this.scale);
            this.scale = newScale;
            this.updateTransform();
        },

        // 터치 핀치
        onTouchStart(e) {
            if (e.touches.length === 2) {
                this.pinchStartDist = this.getPinchDistance(e.touches);
                this.pinchStartScale = this.scale;
            }
        },

        onTouchMove(e) {
            if (e.touches.length === 2) {
                e.preventDefault();
                const dist = this.getPinchDistance(e.touches);
                const newScale = Math.min(Math.max(0.2, this.pinchStartScale * (dist / this.pinchStartDist)), 3);
                this.scale = newScale;
                this.updateTransform();
            }
        },

        onTouchEnd(e) {
            this.pinchStartDist = 0;
        },

        getPinchDistance(touches) {
            const dx = touches[0].clientX - touches[1].clientX;
            const dy = touches[0].clientY - touches[1].clientY;
            return Math.sqrt(dx * dx + dy * dy);
        },

        // 수정 모달
        openEditModal(nodeId) {
            const node = this.getNode(nodeId);
            if (!node) return;
            this.selectedNodeId = nodeId;
            this.editName.value = node.name;
            this.editNickname.value = node.nickname;
            this.editGender.value = node.gender;
            this.editPhone.value = node.phone;
            this.editBirthdate.value = node.birthdate;
            this.modalPhoto = node.photo;
            this.updatePhotoPreview(node.photo);
            this.modal.classList.remove('hidden');
        },

        closeModal() {
            this.modal.classList.add('hidden');
            this.modalPhoto = '';
        },

        previewPhoto(file) {
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (e) => {
                this.modalPhoto = e.target.result;
                this.updatePhotoPreview(this.modalPhoto);
            };
            reader.readAsDataURL(file);
        },

        updatePhotoPreview(photo) {
            if (photo) {
                this.editPhotoPreview.innerHTML = `<img src="${photo}" alt="preview">`;
            } else {
                this.editPhotoPreview.innerHTML = '<span>사진 없음</span>';
            }
        },

        saveEdit() {
            const node = this.getNode(this.selectedNodeId);
            if (!node) return;
            node.name = this.editName.value;
            node.nickname = this.editNickname.value;
            node.gender = this.editGender.value;
            node.phone = this.editPhone.value;
            node.birthdate = this.editBirthdate.value;
            node.photo = this.modalPhoto || '';
            this.calculateNicknames();
            this.updateRootLabel();
            this.render();
            this.closeModal();
        },

        // 호칭 자동 계산
        getDisplayNickname(nodeId) {
            if (!this.rootNodeId) return this.getNode(nodeId).nickname;
            if (nodeId === this.rootNodeId) return this.getNode(nodeId).nickname || '나';

            const path = this.findRelationshipPath(this.rootNodeId, nodeId);
            if (!path) return this.getNode(nodeId).nickname;

            const root = this.getNode(this.rootNodeId);
            const target = this.getNode(nodeId);
            return this.calculateNicknameFromPath(path, root, target);
        },

        calculateNicknames() {
            this.render();
        },

        findRelationshipPath(startId, endId) {
            // BFS로 경로 찾기
            const graph = new Map();
            this.nodes.forEach(n => graph.set(n.id, []));
            this.relationships.forEach(r => {
                let step, reverseStep;
                if (r.type === 'parent-child') {
                    // source가 부모, target이 자식
                    step = { node: r.target_id, dir: 'child' };
                    reverseStep = { node: r.source_id, dir: 'parent' };
                } else if (r.type === 'spouse') {
                    step = { node: r.target_id, dir: 'spouse' };
                    reverseStep = { node: r.source_id, dir: 'spouse' };
                } else {
                    step = { node: r.target_id, dir: 'sibling' };
                    reverseStep = { node: r.source_id, dir: 'sibling' };
                }
                graph.get(r.source_id).push(step);
                graph.get(r.target_id).push(reverseStep);
            });

            const visited = new Set();
            const queue = [[{ node: startId, dir: null }]];
            visited.add(startId);

            while (queue.length > 0) {
                const path = queue.shift();
                const last = path[path.length - 1];
                if (last.node === endId) {
                    return path.slice(1).map(p => p.dir);
                }

                const neighbors = graph.get(last.node) || [];
                for (const next of neighbors) {
                    if (!visited.has(next.node)) {
                        visited.add(next.node);
                        queue.push([...path, next]);
                    }
                }
            }
            return null;
        },

        calculateNicknameFromPath(path, root, target) {
            let up = 0, down = 0, siblingSteps = 0, spouseSteps = 0;
            path.forEach(step => {
                if (step === 'parent') up++;
                else if (step === 'child') down++;
                else if (step === 'sibling') siblingSteps++;
                else if (step === 'spouse') spouseSteps++;
            });
            const generation = up - down;

            // 배우자
            if (generation === 0 && spouseSteps > 0 && siblingSteps === 0 && up === 0 && down === 0) {
                return target.gender === 'male' ? '남편' : '아내';
            }

            // 자기 자신
            if (generation === 0 && siblingSteps === 0 && spouseSteps === 0) return root.nickname || '나';

            // 부모/조상
            if (generation > 0 && siblingSteps === 0) {
                if (generation === 1) return target.gender === 'male' ? '아빠' : '엄마';
                if (generation === 2) return target.gender === 'male' ? '할아버지' : '할머니';
                return target.gender === 'male' ? '조상' : '조상';
            }

            // 자식/자손
            if (generation < 0 && siblingSteps === 0) {
                if (generation === -1) return target.gender === 'male' ? '아들' : '딸';
                if (generation === -2) return target.gender === 'male' ? '손자' : '손녀';
                return target.gender === 'male' ? '후손' : '후손';
            }

            // 형제
            if (generation === 0 && siblingSteps > 0) {
                const cmp = this.compareAge(root.birthdate, target.birthdate);
                const older = cmp > 0; // target이 나이 많음
                if (older) {
                    if (target.gender === 'male') return root.gender === 'male' ? '형' : '오빠';
                    return root.gender === 'male' ? '누나' : '언니';
                } else if (cmp < 0) {
                    return target.gender === 'male' ? '남동생' : '여동생';
                } else {
                    // 나이 같거나 모름
                    if (target.gender === 'male') return root.gender === 'male' ? '형' : '오빠';
                    return root.gender === 'male' ? '누나' : '언니';
                }
            }

            // 부모의 형제
            if (generation === 1 && siblingSteps > 0) {
                return target.gender === 'male' ? '삼촌' : '고모';
            }

            // 형제의 자식
            if (generation === -1 && siblingSteps > 0) {
                return target.gender === 'male' ? '조카' : '조카';
            }

            // 사촌 (generation === 0, siblingSteps > 0, and path includes parent/child)
            if (generation === 0 && siblingSteps > 0 && (up > 0 || down > 0)) {
                const cmp = this.compareAge(root.birthdate, target.birthdate);
                if (cmp > 0) {
                    if (target.gender === 'male') return root.gender === 'male' ? '사촌 형' : '사촌 오빠';
                    return root.gender === 'male' ? '사촌 누나' : '사촌 언니';
                } else if (cmp < 0) {
                    return target.gender === 'male' ? '사촌 남동생' : '사촌 여동생';
                }
                return '사촌';
            }

            return target.nickname || '?';
        },

        compareAge(birth1, birth2) {
            if (!birth1 || !birth2) return 0;
            const d1 = new Date(birth1);
            const d2 = new Date(birth2);
            if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 0;
            if (d1.getTime() > d2.getTime()) return 1; // 1이 2보다 어림 → 2가 나이 많음
            if (d1.getTime() < d2.getTime()) return -1;
            return 0;
        },

        // 자동 정렬
        autoLayout() {
            if (!this.rootNodeId) {
                alert('기준 노드를 먼저 지정해주세요.');
                return;
            }

            // 그래프 분석
            const levels = new Map(); // nodeId -> 세대 레벨
            const visited = new Set();
            const queue = [{ id: this.rootNodeId, level: 0 }];
            levels.set(this.rootNodeId, 0);
            visited.add(this.rootNodeId);

            // 부모-자식 관계로 세대 결정
            const childMap = new Map(); // nodeId -> [자식 ids]
            const parentMap = new Map(); // nodeId -> [부모 ids]
            this.nodes.forEach(n => {
                childMap.set(n.id, []);
                parentMap.set(n.id, []);
            });
            this.relationships.forEach(r => {
                if (r.type === 'parent-child') {
                    childMap.get(r.source_id).push(r.target_id);
                    parentMap.get(r.target_id).push(r.source_id);
                }
            });

            // BFS로 세대 계산
            while (queue.length > 0) {
                const { id, level } = queue.shift();
                const children = childMap.get(id) || [];
                for (const childId of children) {
                    if (!visited.has(childId)) {
                        visited.add(childId);
                        levels.set(childId, level + 1);
                        queue.push({ id: childId, level: level + 1 });
                    }
                }
                const parents = parentMap.get(id) || [];
                for (const parentId of parents) {
                    if (!visited.has(parentId)) {
                        visited.add(parentId);
                        levels.set(parentId, level - 1);
                        queue.push({ id: parentId, level: level - 1 });
                    }
                }
            }

            // 형제/부부 관계로 같은 레벨 묶기
            this.relationships.forEach(r => {
                if (r.type === 'sibling' || r.type === 'spouse') {
                    const l1 = levels.get(r.source_id);
                    const l2 = levels.get(r.target_id);
                    if (l1 !== undefined && l2 === undefined) {
                        levels.set(r.target_id, l1);
                    } else if (l2 !== undefined && l1 === undefined) {
                        levels.set(r.source_id, l2);
                    }
                }
            });

            // 레벨별로 노드 그룹화
            const levelGroups = new Map();
            this.nodes.forEach(node => {
                const level = levels.get(node.id);
                if (level !== undefined) {
                    if (!levelGroups.has(level)) levelGroups.set(level, []);
                    levelGroups.get(level).push(node.id);
                }
            });

            // 연결되지 않은 노드
            const connectedIds = new Set(levels.keys());
            const disconnected = this.nodes.filter(n => !connectedIds.has(n.id));

            // 배치
            const levelHeight = 240;
            const nodeWidth = 200;

            // 루트 기준으로 중앙 정렬
            const sortedLevels = Array.from(levelGroups.keys()).sort((a, b) => a - b);
            sortedLevels.forEach(level => {
                const ids = levelGroups.get(level);
                const count = ids.length;
                const totalWidth = (count - 1) * nodeWidth;
                ids.forEach((id, index) => {
                    const node = this.getNode(id);
                    node.x = (index * nodeWidth) - (totalWidth / 2);
                    node.y = level * levelHeight;
                });
            });

            // 미연결 노드는 기준 노드 좌우로
            disconnected.forEach((node, index) => {
                const side = index % 2 === 0 ? 1 : -1;
                const offset = Math.ceil((index + 1) / 2) * nodeWidth;
                node.x = side * offset + (side * 300);
                node.y = 0;
            });

            // 뷰 중앙 정렬
            this.centerView();
            this.render();
        },

        centerView() {
            if (this.nodes.length === 0) return;
            const root = this.getNode(this.rootNodeId) || this.nodes[0];
            const screen = this.worldToScreen(root.x, root.y);
            const wrapperRect = this.canvasWrapper.getBoundingClientRect();
            this.panX = wrapperRect.width / 2 - root.x * this.scale;
            this.panY = wrapperRect.height / 2 - root.y * this.scale;
            this.updateTransform();
        },

        // CSV 저장/불러오기
        saveCSV() {
            const rows = [];
            rows.push('SECTION:NODES');
            rows.push('id,name,nickname,gender,phone,birthdate,photo_base64,x,y');
            this.nodes.forEach(n => {
                const photo = (n.photo || '').replace(/\n/g, '');
                rows.push([
                    n.id,
                    this.csvEscape(n.name),
                    this.csvEscape(n.nickname),
                    n.gender,
                    this.csvEscape(n.phone),
                    n.birthdate,
                    this.csvEscape(photo),
                    Math.round(n.x),
                    Math.round(n.y)
                ].join(','));
            });

            rows.push('SECTION:RELATIONSHIPS');
            rows.push('id,source_id,target_id,type');
            this.relationships.forEach(r => {
                rows.push([r.id, r.source_id, r.target_id, r.type].join(','));
            });

            const csvText = rows.join('\n');

            fetch('/api/save', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ csv: csvText })
            })
            .then(res => res.blob())
            .then(blob => {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'family_tree.csv';
                a.click();
                URL.revokeObjectURL(url);
            })
            .catch(err => {
                console.error(err);
                alert('저장 중 오류가 발생했습니다.');
            });
        },

        loadCSV(file) {
            if (!file) return;
            const formData = new FormData();
            formData.append('file', file);

            fetch('/api/load', {
                method: 'POST',
                body: formData
            })
            .then(res => res.json())
            .then(data => {
                this.parseCSV(data.csv);
                this.fileLoad.value = '';
            })
            .catch(err => {
                console.error(err);
                alert('불러오기 중 오류가 발생했습니다.');
            });
        },

        parseCSV(csvText) {
            const lines = csvText.split('\n').map(l => l.trim()).filter(l => l);
            let section = null;
            const newNodes = [];
            const newRelations = [];
            let maxId = 0;

            for (const line of lines) {
                if (line === 'SECTION:NODES') {
                    section = 'nodes';
                    continue;
                }
                if (line === 'SECTION:RELATIONSHIPS') {
                    section = 'relationships';
                    continue;
                }
                if (line.startsWith('id,')) continue;

                const cols = this.parseCSVLine(line);
                if (section === 'nodes') {
                    const id = cols[0];
                    const num = parseInt(id.replace('node-', ''));
                    if (!isNaN(num) && num > maxId) maxId = num;
                    newNodes.push({
                        id,
                        name: cols[1],
                        nickname: cols[2],
                        gender: cols[3] || 'male',
                        phone: cols[4],
                        birthdate: cols[5],
                        photo: cols[6],
                        x: parseFloat(cols[7]) || 0,
                        y: parseFloat(cols[8]) || 0
                    });
                } else if (section === 'relationships') {
                    const id = cols[0];
                    const num = parseInt(id.replace('rel-', ''));
                    if (!isNaN(num) && num > maxId) maxId = num;
                    newRelations.push({
                        id,
                        source_id: cols[1],
                        target_id: cols[2],
                        type: cols[3]
                    });
                }
            }

            this.nodes = newNodes;
            this.relationships = newRelations;
            this.nextId = maxId + 1;
            this.rootNodeId = this.nodes.length > 0 ? this.nodes[0].id : null;
            this.selectedNodeId = null;
            this.selectedRelationId = null;
            this.calculateNicknames();
            this.updateRootLabel();
            this.centerView();
            this.render();
        },

        csvEscape(str) {
            if (!str) return '';
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                return '"' + str.replace(/"/g, '""') + '"';
            }
            return str;
        },

        parseCSVLine(line) {
            const cols = [];
            let current = '';
            let inQuotes = false;
            for (let i = 0; i < line.length; i++) {
                const ch = line[i];
                if (inQuotes) {
                    if (ch === '"') {
                        if (line[i + 1] === '"') {
                            current += '"';
                            i++;
                        } else {
                            inQuotes = false;
                        }
                    } else {
                        current += ch;
                    }
                } else {
                    if (ch === '"') {
                        inQuotes = true;
                    } else if (ch === ',') {
                        cols.push(current);
                        current = '';
                    } else {
                        current += ch;
                    }
                }
            }
            cols.push(current);
            return cols;
        }
    };

    document.addEventListener('DOMContentLoaded', () => App.init());
})();
