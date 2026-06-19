from flask import Flask, render_template, request, jsonify, send_file
import io

app = Flask(__name__)


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/save', methods=['POST'])
def save():
    data = request.get_json()
    csv_text = data.get('csv', '')
    output = io.BytesIO(csv_text.encode('utf-8-sig'))
    output.seek(0)
    return send_file(
        output,
        mimetype='text/csv',
        as_attachment=True,
        download_name='family_tree.csv'
    )


@app.route('/api/load', methods=['POST'])
def load():
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    content = file.read().decode('utf-8-sig')
    return jsonify({'csv': content})


if __name__ == '__main__':
    app.run(debug=True)
