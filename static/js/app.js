// 가계도 앱 메인 스크립트

const API = {
    async getNodes() {
        const res = await fetch('/api/nodes');
        return res.json();
    },
    async createNode(node) {
        const res = await fetch('/api/nodes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(node)
        });
        return res.json();
    },
    async updateNode(id, node) {
        const res = await fetch(`/api/nodes/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(node)
        });
        return res.json();
    },
    async deleteNode(id) {
        const res = await fetch(`/api/nodes/${id}`, { method: 'DELETE' });
        return res.json();
    },
    async getRelationships() {
        const res = await fetch('/api/relationships');
        return res.json();
    },
    async createRelationship(rel) {
        const res = await fetch('/api/relationships', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(rel)
        });
        return res.json();
    },
    async deleteRelationship(id) {
        const res = await fetch(`/api/relationships/${id}`, { method: 'DELETE' });
        return res.json();
    },
    async saveAll(nodes, relationships) {
        const res = await fetch('/api/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nodes, relationships })
        });
        return res.json();
    }
};

const state = {
    nodes: [],
    relationships: [],
    baseNodeId: null,
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    selectedNodeId: null,
    canvasWidth: window.innerWidth,
    canvasHeight: window.innerHeight - 50
};

const canvas = document.getElementById('canvas-container');
const nodesLayer = document.getElementById('nodes-layer');
const relationLayer = document.getElementById('relation-layer');
const baseSelect = document.getElementById('select-base-node');
const modal = document.getElementById('node-modal');
const nodeForm = document.getElementById('node-form');
const contextMenu = document.getElementById('node-context-menu');
const connectModal = document.getElementById('connect-modal');
const connectForm = document.getElementById('connect-form');
const connectRelation = document.getElementById('connect-relation');
const connectTarget = document.getElementById('connect-target');

// 유틸리티
function uuidv4() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0;
        return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function getNodeById(id) {
    return state.nodes.find(n => n.id === id);
}

function getCenter() {
    return {
        x: window.innerWidth / 2,
        y: (window.innerHeight - 50) / 2 + 25
    };
}

// 화면 중앙 정렬
function centerNodes() {
    if (state.nodes.length === 0) {
        state.offsetX = 0;
        state.offsetY = 0;
        return;
    }
    const xs = state.nodes.map(n => parseFloat(n.x));
    const ys = state.nodes.map(n => parseFloat(n.y));
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const groupCx = (minX + maxX) / 2;
    const groupCy = (minY + maxY) / 2;
    const center = getCenter();
    state.offsetX = center.x - groupCx;
    state.offsetY = center.y - groupCy;
    render();
}

// 데이터 로드
async function loadData() {
    state.nodes = await API.getNodes();
    state.relationships = await API.getRelationships();
    if (state.nodes.length === 0) {
        await seedData();
    }
    updateBaseSelect();
    centerNodes();
}

// 초기 예시 데이터
async function seedData() {
    const center = getCenter();
    const makeNode = (name, nickname, gender, x, y) => ({
        id: uuidv4(), photo: '', nickname, name, gender,
        phone: '', birthdate: '', x: center.x + x, y: center.y + y
    });

    const grandfather = makeNode('홍길동', '할아버지', 'male', 0, -160);
    const grandmother = makeNode('김말자', '할머니', 'female', 140, -160);
    const father = makeNode('홍판서', '아버지', 'male', -70, -40);
    const mother = makeNode('이순자', '어머니', 'female', 70, -40);
    const me = makeNode('홍명보', '나', 'male', -70, 100);
    const brother = makeNode('홍명수', '형', 'male', 70, 100);

    state.nodes = [grandfather, grandmother, father, mother, me, brother];

    const rel = (from, to, type, spouse = false) => ({
        id: uuidv4(), from_node_id: from.id, to_node_id: to.id,
        relation_type: type, is_spouse: spouse ? 'true' : 'false'
    });

    state.relationships = [
        rel(grandfather, grandmother, 'couple', true),
        rel(grandfather, father, 'parent_child'),
        rel(father, mother, 'couple', true),
        rel(father, me, 'parent_child'),
        rel(father, brother, 'parent_child'),
        rel(me, brother, 'sibling')
    ];

    await API.saveAll(state.nodes, state.relationships);
}

// 기준 노드 선택 옵션 갱신
function updateBaseSelect() {
    const current = baseSelect.value;
    baseSelect.innerHTML = '<option value="">선택</option>';
    state.nodes.forEach(n => {
        const opt = document.createElement('option');
        opt.value = n.id;
        opt.textContent = n.name || n.nickname || '이름없음';
        baseSelect.appendChild(opt);
    });
    baseSelect.value = current;
}

// 호칭 자동 계산
function calculateNicknames() {
    if (!state.baseNodeId) return;
    const base = getNodeById(state.baseNodeId);
    if (!base) return;

    const visited = new Map(); // nodeId -> { nickname, isInLaw, generation }
    const queue = [{ id: state.baseNodeId, nickname: '나', isInLaw: false, generation: 0 }];
    visited.set(state.baseNodeId, { nickname: '나', isInLaw: false, generation: 0 });

    while (queue.length > 0) {
        const cur = queue.shift();
        const curNode = getNodeById(cur.id);
        if (!curNode) continue;

        const connected = state.relationships.filter(r =>
            r.from_node_id === cur.id || r.to_node_id === cur.id
        );

        for (const rel of connected) {
            const isFrom = rel.from_node_id === cur.id;
            const otherId = isFrom ? rel.to_node_id : rel.from_node_id;
            if (visited.has(otherId)) continue;

            const other = getNodeById(otherId);
            if (!other) continue;

            let nextNick = '';
            let nextInLaw = cur.isInLaw;
            let nextGeneration = cur.generation;

            if (rel.relation_type === 'couple' || rel.is_spouse === 'true') {
                nextNick = calcSpouse(curNode, other, cur.isInLaw, cur.generation);
                // 기준 노드가 남자이고, 연결된 상대가 여자면 처가 경로 시작
                if (cur.id === state.baseNodeId && base.gender === 'male' && other.gender === 'female') {
                    nextInLaw = true;
                }
            } else if (rel.relation_type === 'parent_child') {
                if (isFrom) {
                    nextGeneration = cur.generation + 1;
                    nextNick = calcChild(curNode, other, cur.isInLaw);
                } else {
                    nextGeneration = cur.generation - 1;
                    nextNick = calcParent(curNode, other, cur.isInLaw);
                }
            } else if (rel.relation_type === 'sibling') {
                nextNick = calcSibling(base, other, cur.isInLaw);
            } else {
                nextNick = other.nickname || other.name;
            }

            visited.set(otherId, { nickname: nextNick, isInLaw: nextInLaw, generation: nextGeneration });
            queue.push({ id: otherId, nickname: nextNick, isInLaw: nextInLaw, generation: nextGeneration });
        }
    }

    state.nodes.forEach(n => {
        if (visited.has(n.id)) {
            n.nickname = visited.get(n.id).nickname;
        }
    });
    render();
}

function calcSpouse(fromNode, toNode, isInLaw, generation) {
    if (isInLaw) {
        if (generation <= -2) return toNode.gender === 'male' ? '처가할아버지' : '처가할머니';
        if (generation === -1) return toNode.gender === 'male' ? '장인어른' : '장모님';
        if (generation === 0) return toNode.gender === 'male' ? '남편' : '아내';
        if (generation >= 1) return toNode.gender === 'male' ? '사위' : '며느리';
        return toNode.gender === 'male' ? '남편' : '아내';
    }
    if (generation <= -2) return toNode.gender === 'male' ? '할아버지' : '할머니';
    if (generation === -1) return toNode.gender === 'male' ? '아버지' : '어머니';
    if (generation === 0) return toNode.gender === 'male' ? '남편' : '아내';
    if (generation >= 1) return toNode.gender === 'male' ? '사위' : '며느리';
    return toNode.gender === 'male' ? '남편' : '아내';
}

function calcParent(curNode, parentNode, isInLaw) {
    if (isInLaw) {
        if (parentNode.gender === 'male') return '장인어른';
        return '장모님';
    }
    if (parentNode.gender === 'male') return '아버지';
    return '어머니';
}

function calcChild(curNode, childNode, isInLaw) {
    if (childNode.gender === 'male') return '아들';
    return '딸';
}

function calcSibling(baseNode, siblingNode, isInLaw) {
    if (isInLaw) {
        if (siblingNode.gender === 'male') {
            return siblingNode.birthdate && baseNode.birthdate
                ? (siblingNode.birthdate < baseNode.birthdate ? '처형' : '처남')
                : '처남';
        }
        return '처제';
    }
    if (siblingNode.gender === 'male') {
        return siblingNode.birthdate && baseNode.birthdate
            ? (siblingNode.birthdate < baseNode.birthdate ? '형' : '남동생')
            : '형';
    }
    return siblingNode.birthdate && baseNode.birthdate
        ? (siblingNode.birthdate < baseNode.birthdate ? '언니' : '여동생')
        : '언니';
}

// 화면 좌표 변환
function toScreen(x, y) {
    return { x: parseFloat(x) + state.offsetX, y: parseFloat(y) + state.offsetY };
}

function toWorld(x, y) {
    return { x: x - state.offsetX, y: y - state.offsetY };
}

// 렌더링
function render() {
    renderRelations();
    renderNodes();
}

function renderNodes() {
    nodesLayer.innerHTML = '';
    state.nodes.forEach(node => {
        const isFriend = node.nickname === '친구';
        const el = document.createElement('div');
        el.className = 'node' +
            (state.selectedNodeId === node.id ? ' active' : '') +
            (isFriend ? ' friend' : '');
        const pos = toScreen(node.x, node.y);
        el.style.left = pos.x + 'px';
        el.style.top = pos.y + 'px';
        el.dataset.id = node.id;

        const img = document.createElement('img');
        img.className = 'node-photo';
        img.src = node.photo || '/static/default-avatar.svg';
        img.alt = node.name;
        el.appendChild(img);

        const name = document.createElement('div');
        name.className = 'node-name';
        name.textContent = node.name;
        el.appendChild(name);

        const nick = document.createElement('div');
        nick.className = 'node-nickname';
        nick.textContent = node.nickname || '';
        el.appendChild(nick);

        // 클릭 시 컨텍스트 메뉴 표시
        el.addEventListener('click', e => onNodeClick(e, node.id));

        nodesLayer.appendChild(el);
    });
}

function renderRelations() {
    relationLayer.innerHTML = '';

    // 1. 부부 관계: 가로 직선
    state.relationships.forEach(rel => {
        if (rel.relation_type !== 'couple' && rel.is_spouse !== 'true') return;
        const from = getNodeById(rel.from_node_id);
        const to = getNodeById(rel.to_node_id);
        if (!from || !to) return;
        const p1 = toScreen(from.x, from.y);
        const p2 = toScreen(to.x, to.y);
        drawSvgLine(p1.x, p1.y, p2.x, p2.y, ['relation-line', 'couple']);
    });

    // 2. 부모-자식 관계: 트리 형태 선 (형제 관계는 시각화하지 않음)
    const parentMap = new Map();
    state.relationships.forEach(rel => {
        if (rel.relation_type === 'parent_child') {
            if (!parentMap.has(rel.from_node_id)) parentMap.set(rel.from_node_id, []);
            parentMap.get(rel.from_node_id).push(rel.to_node_id);
        }
    });

    const verticalLen = 25;
    parentMap.forEach((childIds, parentId) => {
        const parent = getNodeById(parentId);
        if (!parent) return;
        const children = childIds.map(getNodeById).filter(Boolean);
        if (children.length === 0) return;

        const pp = toScreen(parent.x, parent.y);
        const childPoints = children.map(c => toScreen(c.x, c.y));
        const minX = Math.min(...childPoints.map(p => p.x));
        const maxX = Math.max(...childPoints.map(p => p.x));
        const horizontalY = Math.min(...childPoints.map(p => p.y)) - verticalLen;

        // 부모에서 가로선까지 세로선
        drawSvgLine(pp.x, pp.y, pp.x, horizontalY, ['relation-line', 'parent-child']);
        // 자식들 사이 가로선
        drawSvgLine(minX, horizontalY, maxX, horizontalY, ['relation-line', 'parent-child']);
        // 각 자식에서 가로선까지 세로선
        childPoints.forEach(cp => {
            drawSvgLine(cp.x, horizontalY, cp.x, cp.y, ['relation-line', 'parent-child']);
        });
    });
}

function drawSvgLine(x1, y1, x2, y2, classes) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    classes.forEach(c => line.classList.add(c));
    relationLayer.appendChild(line);
}

// 이벤트 핸들러
function onNodeClick(e, nodeId) {
    e.stopPropagation();
    state.selectedNodeId = nodeId;
    renderNodes();
    showContextMenu(e.clientX, e.clientY);
}

function showContextMenu(x, y) {
    contextMenu.classList.remove('hidden');
    contextMenu.style.left = x + 'px';
    contextMenu.style.top = y + 'px';
}

function hideContextMenu() {
    contextMenu.classList.add('hidden');
    state.selectedNodeId = null;
    renderNodes();
}

// 컨텍스트 메뉴 버튼 이벤트
document.getElementById('ctx-edit').addEventListener('click', () => {
    const currentId = state.selectedNodeId;
    hideContextMenu();
    openModal(currentId);
});

document.getElementById('ctx-connect').addEventListener('click', () => {
    const currentId = state.selectedNodeId;
    hideContextMenu();
    openConnectModal(currentId);
});

document.getElementById('ctx-delete').addEventListener('click', async () => {
    const currentId = state.selectedNodeId;
    if (!currentId) return;
    if (!confirm('정말 삭제하시겠습니까?')) {
        hideContextMenu();
        return;
    }
    await API.deleteNode(currentId);
    state.nodes = state.nodes.filter(n => n.id !== currentId);
    state.relationships = state.relationships.filter(
        r => r.from_node_id !== currentId && r.to_node_id !== currentId
    );
    if (state.baseNodeId === currentId) {
        state.baseNodeId = null;
        baseSelect.value = '';
    }
    hideContextMenu();
    updateBaseSelect();
    centerNodes();
});

// 컨텍스트 메뉴 외부 클릭 시 닫기
window.addEventListener('click', e => {
    if (!contextMenu.contains(e.target)) {
        hideContextMenu();
    }
});

// 전역 마우스 이벤트 (빈 화면 드래그만 유지)
window.addEventListener('mousemove', e => {
    if (state.panning) {
        const dx = e.clientX - state.panStartX;
        const dy = e.clientY - state.panStartY;
        state.offsetX = state.panOffsetStartX + dx;
        state.offsetY = state.panOffsetStartY + dy;
        render();
    }
});

window.addEventListener('mouseup', async e => {
    if (state.panning) {
        state.panning = false;
        canvas.style.cursor = 'grab';
    }
});

// 캔버스 드래그 (빈 화면)
canvas.addEventListener('mousedown', e => {
    if (e.target === canvas || e.target === nodesLayer || e.target === relationLayer) {
        state.panning = true;
        state.panStartX = e.clientX;
        state.panStartY = e.clientY;
        state.panOffsetStartX = state.offsetX;
        state.panOffsetStartY = state.offsetY;
        canvas.style.cursor = 'grabbing';
    }
});

// 연결 모달
function openConnectModal(currentId) {
    if (!currentId) currentId = state.selectedNodeId;
    if (!currentId) return;
    connectForm.dataset.currentId = currentId;

    // 연결 안 된 노드 목록 구성
    const connectedIds = new Set();
    state.relationships.forEach(r => {
        if (r.from_node_id === currentId || r.to_node_id === currentId) {
            connectedIds.add(r.from_node_id);
            connectedIds.add(r.to_node_id);
        }
    });

    connectTarget.innerHTML = '<option value="">선택</option>';
    state.nodes.forEach(n => {
        if (n.id === currentId) return;
        if (connectedIds.has(n.id)) return;
        const opt = document.createElement('option');
        opt.value = n.id;
        opt.textContent = n.name || n.nickname || '이름없음';
        connectTarget.appendChild(opt);
    });

    connectModal.classList.remove('hidden');
}

function closeConnectModal() {
    connectModal.classList.add('hidden');
    connectForm.reset();
}

connectForm.addEventListener('submit', async e => {
    e.preventDefault();
    const currentId = connectForm.dataset.currentId;
    const targetId = connectTarget.value;
    const relation = connectRelation.value; // 'parent' or 'child'
    if (!currentId || !targetId) return;

    let fromId, toId;
    if (relation === 'parent') {
        fromId = currentId;
        toId = targetId;
    } else {
        fromId = targetId;
        toId = currentId;
    }

    const rel = {
        id: uuidv4(),
        from_node_id: fromId,
        to_node_id: toId,
        relation_type: 'parent_child',
        is_spouse: 'false'
    };

    await API.createRelationship(rel);
    state.relationships.push(rel);
    closeConnectModal();
    calculateNicknames();
    centerNodes();
});

document.getElementById('btn-connect-cancel').addEventListener('click', closeConnectModal);

// 모달 제어
function openModal(nodeId = null) {
    modal.classList.remove('hidden');
    const title = document.getElementById('modal-title');
    const preview = document.getElementById('photo-preview');
    const alignGroup = document.getElementById('align-group');
    const alignSelect = document.getElementById('node-align');

    if (nodeId) {
        const node = getNodeById(nodeId);
        title.textContent = '노드 편집';
        document.getElementById('node-id').value = node.id;
        document.getElementById('node-name').value = node.name;
        document.getElementById('node-nickname').value = node.nickname;
        document.getElementById('node-gender').value = node.gender;
        document.getElementById('node-phone').value = node.phone;
        document.getElementById('node-birthdate').value = node.birthdate;
        if (node.photo) {
            preview.src = node.photo;
            preview.style.display = 'block';
        } else {
            preview.style.display = 'none';
        }
        alignGroup.style.display = 'none';
    } else {
        title.textContent = '노드 추가';
        nodeForm.reset();
        document.getElementById('node-id').value = '';
        preview.style.display = 'none';
        alignGroup.style.display = 'block';
        alignSelect.innerHTML = '<option value="">없음</option>';
        state.nodes.forEach(n => {
            const opt = document.createElement('option');
            opt.value = n.id;
            opt.textContent = n.nickname ? `${n.nickname} (${n.name})` : (n.name || '이름없음');
            alignSelect.appendChild(opt);
        });
    }
}

function closeModal() {
    modal.classList.add('hidden');
}

// 노드 추가/편집
nodeForm.addEventListener('submit', async e => {
    e.preventDefault();
    const id = document.getElementById('node-id').value;
    const fileInput = document.getElementById('node-photo');
    let photo = '';
    const existing = id ? getNodeById(id) : null;

    if (fileInput.files && fileInput.files[0]) {
        photo = await fileToBase64(fileInput.files[0]);
    } else if (existing) {
        photo = existing.photo;
    }

    const nodeData = {
        photo,
        name: document.getElementById('node-name').value,
        nickname: document.getElementById('node-nickname').value,
        gender: document.getElementById('node-gender').value,
        phone: document.getElementById('node-phone').value,
        birthdate: document.getElementById('node-birthdate').value,
    };

    if (id) {
        const node = getNodeById(id);
        Object.assign(node, nodeData);
        await API.updateNode(id, node);
    } else {
        const center = getCenter();
        let x = center.x;
        let y = center.y;

        const alignId = document.getElementById('node-align').value;
        if (alignId) {
            const alignNode = getNodeById(alignId);
            if (alignNode) {
                y = parseFloat(alignNode.y);
                const sameLineNodes = state.nodes.filter(n => Math.abs(parseFloat(n.y) - y) < 10);
                const maxX = sameLineNodes.length > 0
                    ? Math.max(...sameLineNodes.map(n => parseFloat(n.x)))
                    : parseFloat(alignNode.x);
                x = maxX + 160;
            }
        }

        const newNode = {
            ...nodeData,
            x,
            y
        };
        const created = await API.createNode(newNode);
        state.nodes.push(created);
    }

    closeModal();
    updateBaseSelect();
    calculateNicknames();
    centerNodes();
});

// 툴바 이벤트
document.getElementById('btn-add-node').addEventListener('click', () => openModal());
document.getElementById('btn-cancel').addEventListener('click', closeModal);

document.getElementById('btn-delete').addEventListener('click', async () => {
    const id = document.getElementById('node-id').value;
    if (!id) return;
    if (!confirm('정말 삭제하시겠습니까?')) return;
    await API.deleteNode(id);
    state.nodes = state.nodes.filter(n => n.id !== id);
    state.relationships = state.relationships.filter(
        r => r.from_node_id !== id && r.to_node_id !== id
    );
    if (state.baseNodeId === id) {
        state.baseNodeId = null;
        baseSelect.value = '';
    }
    closeModal();
    updateBaseSelect();
    centerNodes();
});

baseSelect.addEventListener('change', () => {
    state.baseNodeId = baseSelect.value || null;
    calculateNicknames();
    render();
});

// 저장 / 내보내기 / 불러오기
document.getElementById('btn-save').addEventListener('click', async () => {
    await API.saveAll(state.nodes, state.relationships);
    alert('CSV로 저장되었습니다.');
});

document.getElementById('btn-export').addEventListener('click', () => {
    const nodesBlob = objectToCsv(state.nodes, ['id','photo','nickname','name','gender','phone','birthdate','x','y']);
    const relsBlob = objectToCsv(state.relationships, ['id','from_node_id','to_node_id','relation_type','is_spouse']);
    downloadBlob(nodesBlob, 'nodes.csv');
    downloadBlob(relsBlob, 'relationships.csv');
});

document.getElementById('btn-import').addEventListener('click', () => {
    document.getElementById('file-import').click();
});

document.getElementById('file-import').addEventListener('change', async e => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileMap = {};
    for (const file of files) {
        fileMap[file.name] = await readTextFile(file);
    }

    if (fileMap['nodes.csv']) {
        state.nodes = csvToObject(fileMap['nodes.csv'], ['id','photo','nickname','name','gender','phone','birthdate','x','y']);
    }
    if (fileMap['relationships.csv']) {
        state.relationships = csvToObject(fileMap['relationships.csv'], ['id','from_node_id','to_node_id','relation_type','is_spouse']);
    }

    await API.saveAll(state.nodes, state.relationships);
    updateBaseSelect();
    centerNodes();
    alert('CSV를 불러왔습니다.');
});

function objectToCsv(rows, headers) {
    const lines = [headers.join(',')];
    rows.forEach(row => {
        const vals = headers.map(h => {
            const v = (row[h] ?? '').toString().replace(/"/g, '""');
            return `"${v}"`;
        });
        lines.push(vals.join(','));
    });
    return new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
}

function csvToObject(text, headers) {
    const lines = text.trim().split(/\r?\n/);
    if (lines.length <= 1) return [];
    return lines.slice(1).map(line => {
        const obj = {};
        const values = parseCsvLine(line);
        headers.forEach((h, i) => obj[h] = values[i] || '');
        return obj;
    });
}

function parseCsvLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === ',' && !inQuotes) {
            result.push(current);
            current = '';
        } else {
            current += ch;
        }
    }
    result.push(current);
    return result;
}

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

function readTextFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsText(file);
    });
}

// 창 크기 변경 시 중앙 정렬 유지
window.addEventListener('resize', () => {
    state.canvasWidth = window.innerWidth;
    state.canvasHeight = window.innerHeight - 50;
    centerNodes();
});

// 초기화
(async function init() {
    await loadData();
})();
