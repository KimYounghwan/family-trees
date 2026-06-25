import os
import csv
import uuid
import base64
import io
from flask import Flask, render_template, request, jsonify

app = Flask(__name__)

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
NODES_CSV = os.path.join(DATA_DIR, 'nodes.csv')
RELATIONSHIPS_CSV = os.path.join(DATA_DIR, 'relationships.csv')

os.makedirs(DATA_DIR, exist_ok=True)

FIELDNODES = ['id', 'photo', 'nickname', 'name', 'gender', 'phone', 'birthdate', 'x', 'y']
FIELDRELS = ['id', 'from_node_id', 'to_node_id', 'relation_type', 'is_spouse']


def load_csv(path, fieldnames):
    rows = []
    if not os.path.exists(path):
        return rows
    with open(path, 'r', encoding='utf-8', newline='') as f:
        reader = csv.DictReader(f, fieldnames=fieldnames)
        for i, row in enumerate(reader):
            if i == 0:
                continue
            rows.append(row)
    return rows


def save_csv(path, fieldnames, rows):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/nodes', methods=['GET'])
def get_nodes():
    return jsonify(load_csv(NODES_CSV, FIELDNODES))


@app.route('/api/nodes', methods=['POST'])
def create_node():
    data = request.get_json() or {}
    node = {
        'id': str(uuid.uuid4()),
        'photo': data.get('photo', ''),
        'nickname': data.get('nickname', ''),
        'name': data.get('name', ''),
        'gender': data.get('gender', 'male'),
        'phone': data.get('phone', ''),
        'birthdate': data.get('birthdate', ''),
        'x': str(data.get('x', 0)),
        'y': str(data.get('y', 0)),
    }
    nodes = load_csv(NODES_CSV, FIELDNODES)
    nodes.append(node)
    save_csv(NODES_CSV, FIELDNODES, nodes)
    return jsonify(node), 201


@app.route('/api/nodes/<node_id>', methods=['PUT'])
def update_node(node_id):
    data = request.get_json() or {}
    nodes = load_csv(NODES_CSV, FIELDNODES)
    for node in nodes:
        if node['id'] == node_id:
            node['photo'] = data.get('photo', node['photo'])
            node['nickname'] = data.get('nickname', node['nickname'])
            node['name'] = data.get('name', node['name'])
            node['gender'] = data.get('gender', node['gender'])
            node['phone'] = data.get('phone', node['phone'])
            node['birthdate'] = data.get('birthdate', node['birthdate'])
            node['x'] = str(data.get('x', node['x']))
            node['y'] = str(data.get('y', node['y']))
            save_csv(NODES_CSV, FIELDNODES, nodes)
            return jsonify(node)
    return jsonify({'error': 'Node not found'}), 404


@app.route('/api/nodes/<node_id>', methods=['DELETE'])
def delete_node(node_id):
    nodes = load_csv(NODES_CSV, FIELDNODES)
    nodes = [n for n in nodes if n['id'] != node_id]
    save_csv(NODES_CSV, FIELDNODES, nodes)

    rels = load_csv(RELATIONSHIPS_CSV, FIELDRELS)
    rels = [r for r in rels if r['from_node_id'] != node_id and r['to_node_id'] != node_id]
    save_csv(RELATIONSHIPS_CSV, FIELDRELS, rels)
    return jsonify({'success': True})


@app.route('/api/relationships', methods=['GET'])
def get_relationships():
    return jsonify(load_csv(RELATIONSHIPS_CSV, FIELDRELS))


@app.route('/api/relationships', methods=['POST'])
def create_relationship():
    data = request.get_json() or {}
    rel = {
        'id': str(uuid.uuid4()),
        'from_node_id': data.get('from_node_id', ''),
        'to_node_id': data.get('to_node_id', ''),
        'relation_type': data.get('relation_type', ''),
        'is_spouse': 'true' if data.get('is_spouse') else 'false',
    }
    rels = load_csv(RELATIONSHIPS_CSV, FIELDRELS)
    rels.append(rel)
    save_csv(RELATIONSHIPS_CSV, FIELDRELS, rels)
    return jsonify(rel), 201


@app.route('/api/relationships/<rel_id>', methods=['DELETE'])
def delete_relationship(rel_id):
    rels = load_csv(RELATIONSHIPS_CSV, FIELDRELS)
    rels = [r for r in rels if r['id'] != rel_id]
    save_csv(RELATIONSHIPS_CSV, FIELDRELS, rels)
    return jsonify({'success': True})


@app.route('/api/save', methods=['POST'])
def save_all():
    data = request.get_json() or {}
    nodes = data.get('nodes', [])
    rels = data.get('relationships', [])
    save_csv(NODES_CSV, FIELDNODES, nodes)
    save_csv(RELATIONSHIPS_CSV, FIELDRELS, rels)
    return jsonify({'success': True})


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
